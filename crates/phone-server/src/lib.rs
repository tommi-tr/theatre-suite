//! The small web server behind the phone remotes (Diaframma, Granvelo). Only the standard library, and limits
//! everywhere, because it listens on a Wi-Fi that may be shared with the public:
//! - at most [`MAX_CONNECTIONS`] requests at a time (one thread each); more connections are closed at once;
//! - every request must arrive within [`REQUEST_DEADLINE`], head and body together (a slow client cannot hold a thread);
//! - only private, link-local or loopback source addresses (a phone on the same Wi-Fi);
//! - small requests only: head up to [`MAX_HEAD`] bytes, body up to [`MAX_BODY`] bytes, no chunked bodies;
//! - one request per connection (`Connection: close`).
//!
//! It is bound only while the remote is on: [`run`] closes the port as soon as `enabled()` turns false.

use std::io::{ErrorKind, Read, Write};
use std::net::{IpAddr, SocketAddr, TcpListener, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::{Duration, Instant};

pub const MAX_CONNECTIONS: usize = 16;
pub const REQUEST_DEADLINE: Duration = Duration::from_secs(5);
pub const MAX_HEAD: usize = 8 * 1024;
pub const MAX_BODY: usize = 4 * 1024;
const IO_TIMEOUT: Duration = Duration::from_secs(2);

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Request {
    /// `GET`, `POST`…
    pub method: String,
    /// The path without the query, e.g. `/api/state`.
    pub path: String,
    /// What follows `?`, without it (empty if none).
    pub query: String,
    pub body: Vec<u8>,
}

impl Request {
    pub fn is(&self, method: &str, path: &str) -> bool {
        self.method == method && self.path == path
    }
    /// The value of `name` in the query (`k=ABC&rev=3`), as written.
    pub fn query_value(&self, name: &str) -> Option<&str> {
        self.query
            .split('&')
            .find_map(|kv| kv.strip_prefix(name).and_then(|r| r.strip_prefix('=')))
    }
    pub fn body_text(&self) -> String {
        String::from_utf8_lossy(&self.body).into_owned()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Response {
    pub status: u16,
    pub content_type: String,
    pub body: Vec<u8>,
}

impl Response {
    pub fn new(status: u16, content_type: &str, body: impl Into<Vec<u8>>) -> Self {
        Self {
            status,
            content_type: content_type.into(),
            body: body.into(),
        }
    }
    pub fn html(body: impl Into<Vec<u8>>) -> Self {
        Self::new(200, "text/html; charset=utf-8", body)
    }
    pub fn json(body: impl Into<Vec<u8>>) -> Self {
        Self::new(200, "application/json; charset=utf-8", body)
    }
    pub fn text(status: u16, body: impl Into<Vec<u8>>) -> Self {
        Self::new(status, "text/plain; charset=utf-8", body)
    }
    pub fn not_found() -> Self {
        Self::text(404, "Not found")
    }
    pub fn with_status(mut self, status: u16) -> Self {
        self.status = status;
        self
    }

    fn write_to(&self, w: &mut impl Write) -> std::io::Result<()> {
        let head = format!(
            "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n",
            self.status,
            reason(self.status),
            self.content_type,
            self.body.len()
        );
        w.write_all(head.as_bytes())?;
        w.write_all(&self.body)?;
        w.flush()
    }
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        408 => "Request Timeout",
        411 => "Length Required",
        413 => "Payload Too Large",
        431 => "Request Header Fields Too Large",
        _ => "Error",
    }
}

/// A phone on the same network: private (10/8, 172.16/12, 192.168/16), link-local, loopback or IPv6 unique-local.
pub fn local_address(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_link_local() || v4.is_loopback(),
        IpAddr::V6(v6) => {
            if let Some(v4) = v6.to_ipv4_mapped() {
                return local_address(IpAddr::V4(v4));
            }
            let s = v6.segments()[0];
            v6.is_loopback() || (s & 0xfe00) == 0xfc00 || (s & 0xffc0) == 0xfe80
        }
    }
}

/// Does the query carry `k=<code>`? (`code` empty: never.) Compared without stopping at the first difference.
pub fn code_ok(query: &str, code: &str) -> bool {
    !code.is_empty()
        && query.split('&').any(|kv| {
            kv.strip_prefix("k=").is_some_and(|v| {
                v.len() == code.len()
                    && v.bytes()
                        .zip(code.bytes())
                        .fold(0u8, |acc, (a, b)| acc | (a ^ b))
                        == 0
            })
        })
}

/// Why a request could not be read: answered with this status (or nothing, if the client went away).
#[derive(Debug, PartialEq, Eq)]
pub enum ReadError {
    Closed,
    Status(u16),
}

/// Reads one request from `r`, giving up at `deadline`.
pub fn read_request(r: &mut impl Read, deadline: Instant) -> Result<Request, ReadError> {
    let mut buf: Vec<u8> = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    let head_end = loop {
        if let Some(i) = find(&buf, b"\r\n\r\n") {
            break i;
        }
        if buf.len() > MAX_HEAD {
            return Err(ReadError::Status(431));
        }
        if Instant::now() >= deadline {
            return Err(ReadError::Status(408));
        }
        match r.read(&mut chunk) {
            Ok(0) => return Err(ReadError::Closed),
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
            Err(e)
                if matches!(
                    e.kind(),
                    ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted
                ) =>
            {
                continue;
            }
            Err(_) => return Err(ReadError::Closed),
        }
    };
    if head_end > MAX_HEAD {
        return Err(ReadError::Status(431));
    }
    let head = std::str::from_utf8(&buf[..head_end]).map_err(|_| ReadError::Status(400))?;
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or("").split(' ');
    let (Some(method), Some(target), Some(version)) = (first.next(), first.next(), first.next())
    else {
        return Err(ReadError::Status(400));
    };
    if !version.starts_with("HTTP/1.") || method.is_empty() || !target.starts_with('/') {
        return Err(ReadError::Status(400));
    }
    let mut length = 0usize;
    for line in lines {
        let Some((name, value)) = line.split_once(':') else {
            return Err(ReadError::Status(400));
        };
        let (name, value) = (name.trim(), value.trim());
        if name.eq_ignore_ascii_case("content-length") {
            length = value.parse().map_err(|_| ReadError::Status(400))?;
        } else if name.eq_ignore_ascii_case("transfer-encoding") {
            return Err(ReadError::Status(411));
        }
    }
    if length > MAX_BODY {
        return Err(ReadError::Status(413));
    }
    let mut body = buf[head_end + 4..].to_vec();
    while body.len() < length {
        if Instant::now() >= deadline {
            return Err(ReadError::Status(408));
        }
        match r.read(&mut chunk) {
            Ok(0) => return Err(ReadError::Closed),
            Ok(n) => body.extend_from_slice(&chunk[..n]),
            Err(e)
                if matches!(
                    e.kind(),
                    ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted
                ) =>
            {
                continue;
            }
            Err(_) => return Err(ReadError::Closed),
        }
    }
    body.truncate(length);
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    Ok(Request {
        method: method.to_string(),
        path: path.to_string(),
        query: query.to_string(),
        body,
    })
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    hay.windows(needle.len()).position(|w| w == needle)
}

fn handle(mut stream: TcpStream, handler: &(dyn Fn(&Request) -> Response + Send + Sync)) {
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_read_timeout(Some(IO_TIMEOUT));
    let _ = stream.set_write_timeout(Some(IO_TIMEOUT));
    let deadline = Instant::now() + REQUEST_DEADLINE;
    let resp = match read_request(&mut stream, deadline) {
        Ok(req) => handler(&req),
        Err(ReadError::Status(s)) => Response::text(s, reason(s)),
        Err(ReadError::Closed) => return,
    };
    let _ = resp.write_to(&mut stream);
}

/// Serves `port` on every interface while `enabled()` is true; closes it while false. Never returns: run it on its own
/// thread. `on_error` gets `Some(message)` when the port cannot be opened and `None` once it is open.
pub fn run(
    port: u16,
    enabled: impl Fn() -> bool,
    on_error: impl Fn(Option<String>),
    handler: Arc<dyn Fn(&Request) -> Response + Send + Sync>,
) -> ! {
    let active = Arc::new(AtomicUsize::new(0));
    let mut listener: Option<TcpListener> = None;
    loop {
        if !enabled() {
            listener = None;
            thread::sleep(Duration::from_millis(300));
            continue;
        }
        if listener.is_none() {
            match TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port)))
                .and_then(|l| l.set_nonblocking(true).map(|_| l))
            {
                Ok(l) => {
                    on_error(None);
                    listener = Some(l);
                }
                Err(e) => {
                    on_error(Some(format!("Port {port} is busy: {e}")));
                    thread::sleep(Duration::from_secs(2));
                    continue;
                }
            }
        }
        let Some(l) = listener.as_ref() else { continue };
        match l.accept() {
            Ok((stream, from)) => {
                if !local_address(from.ip()) || active.load(Ordering::Acquire) >= MAX_CONNECTIONS {
                    continue; // dropped: closed at once
                }
                active.fetch_add(1, Ordering::AcqRel);
                let (active, handler) = (active.clone(), handler.clone());
                let spawned = thread::Builder::new().name("phone-request".into()).spawn({
                    let active = active.clone();
                    move || {
                        handle(stream, &*handler);
                        active.fetch_sub(1, Ordering::AcqRel);
                    }
                });
                if spawned.is_err() {
                    active.fetch_sub(1, Ordering::AcqRel);
                }
            }
            Err(e) if e.kind() == ErrorKind::WouldBlock => thread::sleep(Duration::from_millis(20)),
            Err(_) => thread::sleep(Duration::from_millis(100)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn far() -> Instant {
        Instant::now() + Duration::from_secs(5)
    }

    #[test]
    fn reads_a_get_and_a_post() {
        let r = read_request(
            &mut Cursor::new(b"GET /api/state?k=AB&rev=3 HTTP/1.1\r\nHost: x\r\n\r\n".to_vec()),
            far(),
        )
        .unwrap();
        assert!(r.is("GET", "/api/state"));
        assert_eq!(r.query_value("k"), Some("AB"));
        assert_eq!(r.query_value("rev"), Some("3"));
        let r = read_request(
            &mut Cursor::new(
                b"POST /api/cmd?k=AB HTTP/1.1\r\nContent-Length: 13\r\n\r\n{\"action\":1}xEXTRA"
                    .to_vec(),
            ),
            far(),
        )
        .unwrap();
        assert_eq!(r.body_text(), "{\"action\":1}x");
    }

    #[test]
    fn refuses_what_is_too_big_or_odd() {
        let big = format!("GET / HTTP/1.1\r\nX: {}\r\n\r\n", "a".repeat(MAX_HEAD + 10));
        assert_eq!(
            read_request(&mut Cursor::new(big.into_bytes()), far()),
            Err(ReadError::Status(431))
        );
        let body = format!(
            "POST / HTTP/1.1\r\nContent-Length: {}\r\n\r\n",
            MAX_BODY + 1
        );
        assert_eq!(
            read_request(&mut Cursor::new(body.into_bytes()), far()),
            Err(ReadError::Status(413))
        );
        let chunked = b"POST / HTTP/1.1\r\nTransfer-Encoding: chunked\r\n\r\n".to_vec();
        assert_eq!(
            read_request(&mut Cursor::new(chunked), far()),
            Err(ReadError::Status(411))
        );
        assert_eq!(
            read_request(&mut Cursor::new(b"HELLO\r\n\r\n".to_vec()), far()),
            Err(ReadError::Status(400))
        );
        assert_eq!(
            read_request(&mut Cursor::new(b"GET / HTTP/1.1\r\n".to_vec()), far()),
            Err(ReadError::Closed)
        );
        let past = Instant::now() - Duration::from_secs(1);
        assert_eq!(
            read_request(&mut Cursor::new(b"GET / HTTP/1.1\r\n".to_vec()), past),
            Err(ReadError::Status(408))
        );
    }

    #[test]
    fn access_code() {
        assert!(code_ok("k=ABCD2345", "ABCD2345"));
        assert!(code_ok("rev=3&k=ABCD2345", "ABCD2345"));
        assert!(!code_ok("k=ABCD234", "ABCD2345"));
        assert!(!code_ok("k=ABCD23456", "ABCD2345"));
        assert!(!code_ok("", ""));
        assert!(!code_ok("k=", ""));
    }

    #[test]
    fn only_local_addresses() {
        for ok in [
            "192.168.1.20",
            "10.0.0.3",
            "172.20.1.1",
            "169.254.3.4",
            "127.0.0.1",
            "::1",
            "fe80::1",
            "fd00::5",
            "::ffff:192.168.0.2",
        ] {
            assert!(local_address(ok.parse().unwrap()), "{ok}");
        }
        for bad in ["8.8.8.8", "172.32.0.1", "2001:db8::1", "::ffff:1.1.1.1"] {
            assert!(!local_address(bad.parse().unwrap()), "{bad}");
        }
    }

    #[test]
    fn answers_over_a_real_socket() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = l.local_addr().unwrap();
        let t = thread::spawn(move || {
            let (s, _) = l.accept().unwrap();
            handle(s, &|r: &Request| {
                Response::json(format!("{{\"path\":\"{}\"}}", r.path))
            });
        });
        let mut c = TcpStream::connect(addr).unwrap();
        c.write_all(b"GET /x?k=1 HTTP/1.1\r\n\r\n").unwrap();
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        t.join().unwrap();
        assert!(out.starts_with("HTTP/1.1 200 OK\r\n"));
        assert!(out.contains("Connection: close"));
        assert!(out.ends_with("{\"path\":\"/x\"}"));
    }

    #[test]
    fn limits_hold_on_the_real_server() {
        const PORT: u16 = 47899;
        let on = Arc::new(std::sync::atomic::AtomicBool::new(true));
        let flag = on.clone();
        thread::spawn(move || {
            run(
                PORT,
                move || flag.load(Ordering::Relaxed),
                |_| {},
                Arc::new(|_: &Request| Response::json("{}")),
            )
        });
        let addr = SocketAddr::from(([127, 0, 0, 1], PORT));
        let mut connect = || {
            for _ in 0..50 {
                if let Ok(c) = TcpStream::connect(addr) {
                    return c;
                }
                thread::sleep(Duration::from_millis(50));
            }
            panic!("server not up");
        };
        // A normal request is answered.
        let mut c = connect();
        c.write_all(b"GET / HTTP/1.1\r\n\r\n").unwrap();
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        assert!(out.starts_with("HTTP/1.1 200"));
        // Idle clients fill the slots; one more is closed at once.
        let idle: Vec<TcpStream> = (0..MAX_CONNECTIONS).map(|_| connect()).collect();
        thread::sleep(Duration::from_millis(300));
        let mut extra = connect();
        extra
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        let mut b = [0u8; 16];
        assert!(
            matches!(extra.read(&mut b), Ok(0) | Err(_)),
            "the 17th connection must be dropped"
        );
        // A slow client is answered 408 at the deadline, and its slot comes back.
        let mut first = idle.into_iter().next().unwrap();
        first
            .set_read_timeout(Some(REQUEST_DEADLINE + Duration::from_secs(3)))
            .unwrap();
        let mut out = String::new();
        let _ = first.read_to_string(&mut out);
        assert!(out.starts_with("HTTP/1.1 408"), "{out}");
        thread::sleep(Duration::from_millis(300));
        let mut c = connect();
        c.write_all(b"GET / HTTP/1.1\r\n\r\n").unwrap();
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        assert!(out.starts_with("HTTP/1.1 200"));
        // Turned off: the port closes.
        on.store(false, Ordering::Relaxed);
        thread::sleep(Duration::from_millis(800));
        assert!(TcpStream::connect(addr).is_err());
    }
}
