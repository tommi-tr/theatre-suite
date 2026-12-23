//! Does a video play in the web view of this system, through the `projection` protocol? Used by the CI on Windows and
//! macOS: `cargo run -p projection --example video_probe`. Ends with 0 only if every video plays and can be moved.
//!
//! The clip is a normal H.264 + AAC file as a phone makes it (index at the end), made longer than one answer of the
//! protocol, so that the player has to ask for ranges. On Linux it fails: WebKitGTK does not play from such protocols
//! (Linux is only for development).

use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

use projection::media::Media;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const CLIP: &[u8] = include_bytes!("clip.mp4");

/// The clip with `gap` empty bytes between the pictures and the index.
fn longer(gap: usize) -> Vec<u8> {
    let (mut at, mut out) = (0, Vec::new());
    while at < CLIP.len() {
        let size = u32::from_be_bytes(CLIP[at..at + 4].try_into().unwrap()) as usize;
        if &CLIP[at + 4..at + 8] == b"moov" {
            out.extend(((gap + 8) as u32).to_be_bytes());
            out.extend(b"free");
            out.resize(out.len() + gap, 0);
        }
        out.extend(&CLIP[at..at + size]);
        at += size;
    }
    out
}

/// The same rules of the real app about what a page may load.
fn csp() -> String {
    let conf: serde_json::Value = serde_json::from_str(include_str!(
        "../../../apps/video/src-tauri/tauri.conf.json"
    ))
    .unwrap();
    match &conf["app"]["security"]["csp"] {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Object(o) => o
            .iter()
            .map(|(k, v)| match v {
                serde_json::Value::Array(a) => format!(
                    "{k} {}",
                    a.iter()
                        .filter_map(|x| x.as_str())
                        .collect::<Vec<_>>()
                        .join(" ")
                ),
                v => format!("{k} {}", v.as_str().unwrap_or_default()),
            })
            .collect::<Vec<_>>()
            .join("; "),
        _ => panic!("no csp in tauri.conf.json"),
    }
}

const PAGE: &str = r#"<!doctype html><meta charset=utf-8><title>loading</title><body style="margin:0;background:#000"><script src="/run.js"></script>"#;

const RUN: &str = r#"
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function one(name, url) {
  const v = document.createElement("video");
  v.playsInline = true; v.preload = "auto"; v.width = 640; v.src = url;
  document.body.append(v);
  const said = () => `ready=${v.readyState} size=${v.videoWidth}x${v.videoHeight} at=${v.currentTime.toFixed(2)}/${v.duration} error=${v.error ? v.error.code + " " + v.error.message : "none"}`;
  const until = async (f, ms) => { for (let t = 0; t < ms; t += 50) { if (f()) return true; if (v.error) return false; await wait(50); } return false; };
  if (!(await until(() => v.readyState >= 3, 15000))) return `${name}: FAILED to load, ${said()}`;
  try { await v.play(); } catch (e) { return `${name}: FAILED to start, ${e}, ${said()}`; }
  if (!(await until(() => v.currentTime > 0.6 && v.videoWidth === 640, 10000))) return `${name}: FAILED to play, ${said()}`;
  v.pause(); v.currentTime = 2.2;
  if (!(await until(() => !v.seeking && Math.abs(v.currentTime - 2.2) < 0.15, 10000))) return `${name}: FAILED to move, ${said()}`;
  const good = `${name}: ok, ${said()}`;
  v.remove();
  return good;
}
(async () => {
  const lines = [];
  for (const [name, url] of LIST) lines.push(await one(name, url));
  document.title = "done|" + lines.join("|");
})();
"#;

fn main() {
    let dir = std::env::temp_dir().join(format!("projection-probe-{}", std::process::id()));
    std::fs::create_dir_all(dir.join("video")).unwrap();
    let show = dir.join("Prova.tvideo");
    std::fs::write(&show, b"").unwrap();
    for (name, gap) in [("short.mp4", 0), ("long.mp4", 9_000_000)] {
        std::fs::write(dir.join("video").join(name), longer(gap)).unwrap();
    }
    let list: Mutex<String> = Mutex::default();
    let result = std::sync::Arc::new(Mutex::new(None::<i32>));

    let end = result.clone();
    let app = tauri::Builder::<tauri::Wry>::default()
        .plugin(projection::init(projection::Options::default()))
        .manage(list)
        .register_uri_scheme_protocol("probe", |ctx, req| {
            let list = ctx.app_handle().state::<Mutex<String>>().lock().unwrap().clone();
            let (kind, body) = if req.uri().path().contains("run.js") { ("text/javascript", format!("const LIST = {list};{RUN}")) } else { ("text/html", PAGE.into()) };
            tauri::http::Response::builder().header("content-type", kind).header("content-security-policy", csp()).body(body.into_bytes()).unwrap()
        })
        .setup(move |app| {
            let media = app.state::<Media>();
            let url = |name: &str| media.file_url(&show.to_string_lossy(), &format!("video/{name}")).unwrap();
            *app.state::<Mutex<String>>().lock().unwrap() = serde_json::json!([["short", url("short.mp4")], ["long", url("long.mp4")]]).to_string();
            let handle = app.handle().clone();
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::CustomProtocol("probe://localhost/".parse()?)).inner_size(700.0, 420.0);
            // As in the apps: the projector starts its videos without a click.
            #[cfg(windows)]
            let window = window.additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required");
            window
                .on_document_title_changed(move |_, title| {
                    let Some(text) = title.strip_prefix("done|") else { return };
                    println!("{}", text.replace('|', "\n"));
                    *end.lock().unwrap() = Some(i32::from(text.contains("FAILED")));
                    handle.exit(0);
                })
                .build()?;
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(80));
                println!("FAILED: no answer from the page");
                handle.exit(0);
            });
            Ok(())
        })
        .build(tauri::test::mock_context(tauri::test::noop_assets()))
        .expect("the probe starts");
    let code = app.run_return(|_, _| {});
    let _ = std::fs::remove_dir_all(Path::new(&dir));
    std::process::exit(result.lock().unwrap().unwrap_or(1).max(code));
}
