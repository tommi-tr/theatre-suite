//! Phone remote: a small web page on the local Wi-Fi, OFF until the user turns it on (like Diaframma's).
//!
//! The technicians on stage open it on their phones (QR code + access code) to move the lights of the desk, call GO /
//! Back / Pause, read the DMX address map and the light plot. The page only shows what the app pushes here
//! (`phone_update`, `phone_plot`) and hands every command back to the app as the `phone-cmd` event: the phone goes
//! through the same code as the buttons on screen (Lock, Blind and the emergency are respected there). Nothing leaves
//! the local network.

use std::io::Read;
use std::net::UdpSocket;
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use parking_lot::Mutex;
use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tiny_http::{Header, Method, Response, Server};

pub const PORT: u16 = 47813;
const PAGE: &str = include_str!("phone.html");

#[derive(Default)]
struct State {
    enabled: bool,
    code: String,
    /// What the phone shows, as the app sent it (JSON), and its revision (the phone asks only for news).
    view: String,
    rev: u64,
    /// The plan of the lights (SVG markup made by the app).
    plot: String,
    error: Option<String>,
}

#[derive(Clone, Default)]
pub struct Phone {
    st: Arc<Mutex<State>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PhoneInfo {
    pub enabled: bool,
    pub url: String,
    pub code: String,
    pub qr_svg: String,
    pub error: Option<String>,
}

/// Random code of `n` easy-to-read characters (no 0/O, 1/I), from the system's secure random source.
pub fn random_code(n: usize) -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut bytes = vec![0u8; n];
    getrandom::fill(&mut bytes).expect("system random source");
    // 32 letters: `b % 32` picks each one with the same chance.
    bytes.iter().map(|b| ALPHABET[*b as usize % ALPHABET.len()] as char).collect()
}

fn local_ip() -> String {
    // No packet is sent: this only asks the system which interface would be used.
    UdpSocket::bind("0.0.0.0:0")
        .and_then(|s| {
            s.connect("192.168.255.255:9")?;
            s.local_addr()
        })
        .map(|a| a.ip().to_string())
        .unwrap_or_else(|_| "127.0.0.1".into())
}

/// Does the query carry `k=<code>`?
pub fn code_ok(query: &str, code: &str) -> bool {
    !code.is_empty() && query.split('&').any(|kv| kv == format!("k={code}"))
}

/// The value of `name` in a query string.
fn query_value<'a>(query: &'a str, name: &str) -> Option<&'a str> {
    query.split('&').find_map(|kv| kv.strip_prefix(name).and_then(|r| r.strip_prefix('=')))
}

impl Phone {
    pub fn start(app: AppHandle) -> Self {
        let p = Phone::default();
        p.st.lock().code = random_code(8);
        let st = p.st.clone();
        thread::Builder::new().name("granvelo-phone".into()).spawn(move || run(st, app)).expect("phone thread");
        p
    }
    pub fn info(&self) -> PhoneInfo {
        let s = self.st.lock();
        let url = format!("http://{}:{}/?k={}", local_ip(), PORT, s.code);
        let qr_svg = qrcode::QrCode::new(url.as_bytes())
            .map(|q| {
                q.render::<qrcode::render::svg::Color>()
                    .min_dimensions(220, 220)
                    .quiet_zone(true)
                    .dark_color(qrcode::render::svg::Color("#000000"))
                    .light_color(qrcode::render::svg::Color("#ffffff"))
                    .build()
            })
            .unwrap_or_default();
        PhoneInfo { enabled: s.enabled, url, code: s.code.clone(), qr_svg, error: s.error.clone() }
    }
}

type Resp = Response<std::io::Cursor<Vec<u8>>>;

fn with_type(r: Resp, ty: &str) -> Resp {
    r.with_header(Header::from_bytes(&b"Content-Type"[..], ty.as_bytes()).unwrap())
        .with_header(Header::from_bytes(&b"Cache-Control"[..], &b"no-store"[..]).unwrap())
}

fn run(st: Arc<Mutex<State>>, app: AppHandle) {
    let mut server: Option<Server> = None;
    loop {
        if !st.lock().enabled {
            server = None;
            thread::sleep(Duration::from_millis(300));
            continue;
        }
        if server.is_none() {
            match Server::http(("0.0.0.0", PORT)) {
                Ok(s) => {
                    st.lock().error = None;
                    server = Some(s);
                }
                Err(e) => {
                    st.lock().error = Some(format!("Port {PORT} is busy: {e}"));
                    thread::sleep(Duration::from_secs(2));
                    continue;
                }
            }
        }
        let Ok(Some(mut req)) = server.as_ref().unwrap().recv_timeout(Duration::from_millis(250)) else { continue };
        let url = req.url().to_string();
        let (path, query) = url.split_once('?').unwrap_or((&url, ""));
        let code = st.lock().code.clone();
        if !code_ok(query, &code) {
            let _ = req.respond(Response::from_string("Granvelo: wrong or missing access code. Scan the QR code again.").with_status_code(403));
            continue;
        }
        let resp = match (req.method(), path) {
            (Method::Get, "/") => with_type(Response::from_string(PAGE), "text/html; charset=utf-8"),
            (Method::Get, "/api/state") => {
                let s = st.lock();
                let since = query_value(query, "rev").and_then(|v| v.parse::<u64>().ok());
                if since == Some(s.rev) {
                    with_type(Response::from_string(format!("{{\"rev\":{}}}", s.rev)), "application/json; charset=utf-8")
                } else {
                    let view = if s.view.is_empty() { "null" } else { s.view.as_str() };
                    with_type(Response::from_string(format!("{{\"rev\":{},\"view\":{}}}", s.rev, view)), "application/json; charset=utf-8")
                }
            }
            (Method::Get, "/api/plot") => with_type(Response::from_string(st.lock().plot.clone()), "text/html; charset=utf-8"),
            (Method::Post, "/api/cmd") => {
                let mut body = String::new();
                let _ = req.as_reader().take(4096).read_to_string(&mut body);
                match serde_json::from_str::<serde_json::Value>(&body) {
                    Ok(v) if v.get("action").and_then(|a| a.as_str()).is_some() => {
                        let _ = app.emit("phone-cmd", v);
                        with_type(Response::from_string("{\"ok\":true}"), "application/json")
                    }
                    _ => with_type(Response::from_string("{\"ok\":false}"), "application/json").with_status_code(400),
                }
            }
            _ => Response::from_string("Not found").with_status_code(404),
        };
        let _ = req.respond(resp);
    }
}

// ---------------- Tauri commands ----------------

#[tauri::command]
pub fn phone_enable(p: tauri::State<'_, Phone>, on: bool) -> PhoneInfo {
    {
        let mut st = p.st.lock();
        // A new code each time the remote is turned on: an old one (seen, or sniffed on the Wi-Fi) stops working.
        if on && !st.enabled {
            st.code = random_code(8);
        }
        st.enabled = on;
    }
    std::thread::sleep(Duration::from_millis(150));
    p.info()
}

#[tauri::command]
pub fn phone_info(p: tauri::State<'_, Phone>) -> PhoneInfo {
    p.info()
}

#[tauri::command]
pub fn phone_new_code(p: tauri::State<'_, Phone>) -> PhoneInfo {
    p.st.lock().code = random_code(8);
    p.info()
}

/// What the phone shows now (JSON text made by the app).
#[tauri::command]
pub fn phone_update(p: tauri::State<'_, Phone>, view: String) {
    let mut s = p.st.lock();
    if s.view != view {
        s.view = view;
        s.rev += 1;
    }
}

/// The plan of the lights for the phone (markup made by the app).
#[tauri::command]
pub fn phone_plot(p: tauri::State<'_, Phone>, html: String) {
    p.st.lock().plot = html;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn access_code() {
        assert!(code_ok("k=ABCD2345", "ABCD2345"));
        assert!(code_ok("rev=3&k=ABCD2345", "ABCD2345"));
        assert!(!code_ok("k=ABCD234", "ABCD2345"));
        assert!(!code_ok("", ""));
        assert_eq!(query_value("k=A&rev=12", "rev"), Some("12"));
        assert_eq!(random_code(8).len(), 8);
    }
}
