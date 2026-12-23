//! Writes three PDF files from a real web view and ends: used by the CI on macOS to measure what printing produces.
//! `cargo run -p suite-shell --example print_probe -- <folder>`

use suite_shell::print::{Paper, save_pdf};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const PAGES: &str = r#"<!doctype html><meta charset=utf-8><title>pages</title><style>
@page{size:210mm 297mm;margin:0}*{box-sizing:border-box}body{margin:0;background:#ddd}
#screen{height:100vh}@media print{#screen{display:none}#print{display:block}}@media screen{#print{display:none}}
.p{width:210mm;height:297mm;position:relative;overflow:hidden;break-after:page;font:12pt/1.4 serif;background:#fff}
.p:last-child{break-after:auto}.m{position:absolute;width:50mm;height:50mm;border:.2mm solid #000}
.a{left:20mm;top:20mm}.b{right:20mm;bottom:20mm;background:#8cf}</style>
<div id=screen>screen only</div><div id=print>
<div class=p><div class="m a">TOPLEFT1</div><div class="m b">BOTTOMRIGHT1</div></div>
<div class=p><div class="m a">TOPLEFT2</div><div class="m b">BOTTOMRIGHT2</div></div>
<div class=p><div class="m a">TOPLEFT3</div><div class="m b">BOTTOMRIGHT3</div></div></div>"#;

const FLOW: &str = r#"<!doctype html><meta charset=utf-8><title>flow</title><style>
@page{size:A4 landscape;margin:12mm}body{margin:0;font:11pt/1.5 sans-serif}td{border:.2mm solid #999;padding:2mm}table{width:100%}</style>
<h1>FLOWTITLE</h1><table id=t></table><script>t.innerHTML=Array.from({length:60},(_,i)=>`<tr><td>ROW${i}</td><td>some text</td></tr>`).join('')</script>"#;

fn main() {
    let out = std::env::args().nth(1).unwrap_or_else(|| ".".into());
    let app = tauri::Builder::<tauri::Wry>::default()
        .register_uri_scheme_protocol("probe", |_, req| {
            let body = if req.uri().path().contains("flow") { FLOW } else { PAGES };
            tauri::http::Response::builder().header("content-type", "text/html").body(body.as_bytes().to_vec()).unwrap()
        })
        .setup(move |app| {
            for name in ["pages", "flow"] {
                let url = format!("probe://localhost/{name}").parse()?;
                WebviewWindowBuilder::new(app, name, WebviewUrl::CustomProtocol(url)).inner_size(900.0, 600.0).build()?;
            }
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(4));
                let get = |n: &str| handle.get_webview_window(n).unwrap();
                let land = Paper { width_mm: 297.0, height_mm: 210.0, margin_mm: 12.0 };
                let a5 = Paper { width_mm: 148.0, height_mm: 210.0, margin_mm: 0.0 };
                for (win, paper, file) in [("pages", Paper::A4, "pages-a4"), ("flow", land, "flow-landscape"), ("pages", a5, "pages-on-a5")] {
                    println!("{file}: {:?}", save_pdf(&get(win), paper, &format!("{out}/{file}.pdf")));
                }
                handle.exit(0);
            });
            Ok(())
        })
        .build(tauri::test::mock_context(tauri::test::noop_assets()))
        .expect("the probe app starts");
    app.run(|_, _| {});
}
