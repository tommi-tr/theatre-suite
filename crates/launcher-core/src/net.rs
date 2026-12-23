//! The launcher's only contact with the internet: reading a list of versions and downloading an installer.
//! Always https; a redirect is followed only to GitHub's own hosts (that is where the site sends a download).

use crate::Result;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;
use url::Url;

/// Reasons the interface turns into a sentence (`explain` in `apps/launcher/src/lib/text.ts`).
pub mod codes {
    /// No connection, or the server did not answer in time.
    pub const OFFLINE: &str = "OFFLINE";
    pub const NOT_FOUND: &str = "NOT_FOUND";
    /// The server answered with an error.
    pub const SERVER: &str = "SERVER";
    /// The answer is not a list of versions we can read.
    pub const BAD_LIST: &str = "BAD_LIST";
}

const MAX_REDIRECTS: usize = 5;

fn is_github_host(host: &str) -> bool {
    host == "github.com" || host == "api.github.com" || host.ends_with(".githubusercontent.com")
}

/// https, on the usual port, without a user name in front of the host.
fn plain_https(u: &Url) -> bool {
    u.scheme() == "https" && u.port().is_none() && u.username().is_empty() && u.password().is_none() && u.domain().is_some()
}

/// Where a redirect from `from` leads, if it may be followed.
fn next_hop(from: &Url, location: &str) -> Result<Url> {
    from.join(location)
        .ok()
        .filter(|u| plain_https(u) && u.host_str().is_some_and(is_github_host))
        .ok_or_else(|| "The download was sent to an address that is not allowed".to_string())
}

enum Answer<T> {
    Body(T),
    Redirect(String),
}

/// Asks for `url` and follows the allowed redirects. `get` does one request.
fn follow<T>(url: &str, mut get: impl FnMut(&Url) -> Result<Answer<T>>) -> Result<T> {
    let mut at = Url::parse(url).ok().filter(plain_https).ok_or("Only https addresses are allowed")?;
    for _ in 0..=MAX_REDIRECTS {
        match get(&at)? {
            Answer::Body(b) => return Ok(b),
            Answer::Redirect(to) => at = next_hop(&at, &to)?,
        }
    }
    Err(codes::SERVER.into())
}

fn request(agent: &ureq::Agent, url: &Url, accept: &str) -> Result<Answer<ureq::http::Response<ureq::Body>>> {
    let resp = agent.get(url.as_str()).header("User-Agent", "TheatreSuite-Launcher").header("Accept", accept).call().map_err(|e| match e {
        ureq::Error::StatusCode(404) => codes::NOT_FOUND.to_string(),
        ureq::Error::StatusCode(_) => codes::SERVER.to_string(),
        _ => codes::OFFLINE.to_string(),
    })?;
    if resp.status().is_redirection() {
        let to = resp.headers().get("location").and_then(|l| l.to_str().ok()).ok_or(codes::SERVER)?;
        return Ok(Answer::Redirect(to.to_string()));
    }
    Ok(Answer::Body(resp))
}

/// Downloads a small text (a list of versions). The times are short: with two sources to try, a silent one must not
/// keep the person waiting.
pub fn fetch_text(url: &str, max_bytes: u64) -> Result<String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(4)))
        .timeout_global(Some(Duration::from_secs(10)))
        .https_only(true)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .build()
        .into();
    let mut resp = follow(url, |u| request(&agent, u, "application/json"))?;
    resp.body_mut().with_config().limit(max_bytes).read_to_string().map_err(|_| codes::BAD_LIST.to_string())
}

/// Downloads a file of at most `max_bytes` to `dest`. It is written next to `dest` first and renamed only when it is
/// complete and matches `sha256`. `progress(received, total)` is called while it arrives.
pub fn download(url: &str, dest: &Path, max_bytes: u64, sha256: &str, progress: impl FnMut(u64, u64)) -> Result<()> {
    // The body timeout is a budget for the whole file, not a pause between reads: 15 minutes cover a slow theatre Wi-Fi.
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_recv_response(Some(Duration::from_secs(30)))
        .timeout_recv_body(Some(Duration::from_secs(15 * 60)))
        .https_only(true)
        .max_redirects(0)
        .max_redirects_will_error(false)
        .build()
        .into();
    let mut resp = follow(url, |u| request(&agent, u, "application/octet-stream"))?;
    let total = resp.body().content_length().unwrap_or(0);
    save_checked(&mut resp.body_mut().as_reader(), total, dest, max_bytes, sha256, progress)
}

/// Copies `reader` to `dest`, refusing anything longer than `max_bytes` or with another checksum.
fn save_checked(reader: &mut impl Read, total: u64, dest: &Path, max_bytes: u64, sha256: &str, mut progress: impl FnMut(u64, u64)) -> Result<()> {
    let damaged = || "The downloaded file is damaged (check failed): try again".to_string();
    if total > max_bytes {
        return Err(damaged());
    }
    let disk = |_: std::io::Error| "The download cannot be saved: check the free space on the disk".to_string();
    if let Some(dir) = dest.parent() {
        std::fs::create_dir_all(dir).map_err(disk)?;
    }
    let part = dest.with_extension("part");
    let result = (|| {
        let mut out = std::fs::File::create(&part).map_err(disk)?;
        let mut hasher = Sha256::new();
        let mut buf = vec![0u8; 64 * 1024];
        let mut received = 0u64;
        loop {
            let n = reader.read(&mut buf).map_err(|_| "The download stopped halfway: try again".to_string())?;
            if n == 0 {
                break;
            }
            received += n as u64;
            if received > max_bytes {
                return Err(damaged());
            }
            out.write_all(&buf[..n]).map_err(disk)?;
            hasher.update(&buf[..n]);
            progress(received, total);
        }
        out.sync_all().map_err(disk)?;
        drop(out);
        if !hex(&hasher.finalize()).eq_ignore_ascii_case(sha256) {
            return Err(damaged());
        }
        std::fs::rename(&part, dest).map_err(disk)
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    result
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// SHA-256 of a file already on disk.
pub fn sha256_of(file: &Path) -> Option<String> {
    let mut f = std::fs::File::open(file).ok()?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 64 * 1024];
    loop {
        match f.read(&mut buf).ok()? {
            0 => break,
            n => h.update(&buf[..n]),
        }
    }
    Some(hex(&h.finalize()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const ABC: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    /// Follows a made-up chain of redirects and returns the addresses asked.
    fn chain(start: &str, hops: &[&str]) -> (Result<()>, Vec<String>) {
        let mut asked = vec![];
        let r = follow(start, |u| {
            asked.push(u.to_string());
            Ok(match hops.get(asked.len() - 1) {
                Some(h) => Answer::Redirect(h.to_string()),
                None => Answer::Body(()),
            })
        });
        (r, asked)
    }

    #[test]
    fn a_download_from_the_site_goes_on_to_github() {
        let (r, asked) = chain("https://suite.tomru.it/api/download/a/b.exe", &["https://github.com/o/r/b.exe", "https://release-assets.githubusercontent.com/x?sig=1"]);
        assert!(r.is_ok());
        assert_eq!(asked.len(), 3);
    }

    #[test]
    fn redirects_elsewhere_are_not_followed() {
        for to in [
            "https://evil.example/b.exe",
            "http://github.com/b.exe",
            "https://github.com.evil.example/b.exe",
            "https://githubusercontent.com.evil.example/b.exe",
            "https://evilgithubusercontent.com/b.exe",
            "https://github.com@evil.example/b.exe",
            "https://user@github.com/b.exe",
            "https://github.com:8443/b.exe",
            "https:\\\\evil.example\\b.exe",
            "//evil.example/b.exe",
            "/other/place/on/the/site.exe",
            "file:///etc/passwd",
            "https://140.82.121.3/b.exe",
        ] {
            let (r, asked) = chain("https://suite.tomru.it/x", &[to]);
            assert!(r.is_err(), "{to}");
            assert_eq!(asked.len(), 1, "{to}");
        }
    }

    #[test]
    fn a_loop_of_redirects_ends() {
        let (r, asked) = chain("https://suite.tomru.it/x", &["https://github.com/a"; 50]);
        assert!(r.is_err());
        assert_eq!(asked.len(), MAX_REDIRECTS + 1);
    }

    #[test]
    fn only_https_is_asked() {
        for url in ["http://suite.tomru.it/x", "file:///x", "nonsense", ""] {
            let (r, asked) = chain(url, &[]);
            assert!(r.is_err() && asked.is_empty(), "{url}");
        }
    }

    #[test]
    fn only_the_right_bytes_reach_the_disk() {
        let d = tempfile::tempdir().unwrap();
        let dest = d.path().join("in/x.exe");
        let save = |bytes: &[u8], total: u64, max: u64, sha: &str| save_checked(&mut &bytes[..], total, &dest, max, sha, |_, _| {});
        assert!(save(b"abd", 3, 10, ABC).is_err(), "wrong checksum");
        assert!(save(b"abc", 3, 10, "").is_err(), "no checksum");
        assert!(save(b"abc", 3, 2, ABC).is_err(), "announced as too long");
        assert!(save(b"abc", 0, 2, ABC).is_err(), "longer than announced");
        assert!(!dest.exists() && !dest.with_extension("part").exists());
        assert!(save(b"abc", 3, 3, ABC).is_ok());
        assert_eq!(sha256_of(&dest).unwrap(), ABC);
        assert!(!dest.with_extension("part").exists());
    }
}
