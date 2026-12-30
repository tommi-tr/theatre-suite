//! The windows next to the main one: the instructions of the controller and the live stage. Real windows of the system,
//! so that they can go on a second screen. They draw what the main window tells them (events between the windows, see
//! `src/side/link.ts`); here they are opened, closed, and put back where they were the last time.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window, WindowEvent};

use crate::storage;

/// Name, first size, smallest size.
const SIDES: [(&str, (f64, f64), (f64, f64)); 2] = [("guide", (900.0, 720.0), (420.0, 300.0)), ("stage", (1100.0, 640.0), (360.0, 240.0))];
const FILE: &str = "windows.json";

/// Where a window was (pixels of the screen).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
struct Place {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    #[serde(default)]
    maximized: bool,
}

fn label(side: &str) -> String {
    format!("side-{side}")
}

fn places(app: &AppHandle) -> HashMap<String, Place> {
    storage::data_dir(app).ok().and_then(|d| std::fs::read_to_string(d.join(FILE)).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

/// Is enough of the title bar on one of the screens (`x, y, width, height`) to be grabbed?
fn reachable(p: &Place, screens: &[(i32, i32, u32, u32)]) -> bool {
    screens.iter().any(|&(x, y, w, h)| {
        let across = (p.x + p.width as i32).min(x + w as i32) - p.x.max(x);
        across >= 120 && p.y >= y - 10 && p.y < y + h as i32 - 60
    })
}

fn remember(win: &WebviewWindow) {
    let app = win.app_handle();
    let Some(side) = win.label().strip_prefix("side-") else { return };
    if win.is_minimized().unwrap_or(false) || win.is_fullscreen().unwrap_or(false) {
        return;
    }
    let (Ok(pos), Ok(size)) = (win.outer_position(), win.inner_size()) else { return };
    let maximized = win.is_maximized().unwrap_or(false);
    let mut all = places(app);
    let place = match (maximized, all.get(side)) {
        // Back on the same screen, as large as it was before being maximized.
        (true, Some(old)) => Place { x: pos.x + 40, y: pos.y + 40, maximized, ..*old },
        (true, None) => Place { x: pos.x + 40, y: pos.y + 40, width: size.width * 2 / 3, height: size.height * 2 / 3, maximized },
        _ => Place { x: pos.x, y: pos.y, width: size.width, height: size.height, maximized },
    };
    all.insert(side.to_string(), place);
    // A lost position is not worth a message.
    if let (Ok(dir), Ok(text)) = (storage::data_dir(app), serde_json::to_string_pretty(&all)) {
        let _ = storage::atomic_write(&dir.join(FILE), text.as_bytes());
    }
}

/// Opens a side window, or brings it to the front. Not on the main thread: on Windows that would block.
#[tauri::command(async)]
pub fn side_open(app: AppHandle, side: String, title: String) -> Result<(), String> {
    let Some((name, size, min)) = SIDES.iter().find(|s| s.0 == side) else { return Err(format!("Unknown window: {side}")) };
    if let Some(w) = app.get_webview_window(&label(name)) {
        let _ = w.unminimize();
        return w.set_focus().map_err(|e| e.to_string());
    }
    let win = WebviewWindowBuilder::new(&app, label(name), WebviewUrl::App(format!("index.html?side={name}").into()))
        .title(title)
        .inner_size(size.0, size.1)
        .min_inner_size(min.0, min.1)
        .visible(false)
        .background_color(tauri::window::Color(14, 15, 18, 255))
        // The live stage goes on also behind other windows.
        .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| e.to_string())?;
    let screens: Vec<_> = win.available_monitors().unwrap_or_default().iter().map(|m| (m.position().x, m.position().y, m.size().width, m.size().height)).collect();
    if let Some(p) = places(&app).get(*name).filter(|p| reachable(p, &screens)) {
        let _ = win.set_position(PhysicalPosition::new(p.x, p.y));
        let _ = win.set_size(PhysicalSize::new(p.width.max(200), p.height.max(150)));
        if p.maximized {
            let _ = win.maximize();
        }
    }
    win.show().map_err(|e| e.to_string())?;
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command(async)]
pub fn side_close(app: AppHandle, side: String) {
    if let Some(w) = app.get_webview_window(&label(&side)) {
        let _ = w.close();
    }
}

/// Every window of the app: a side one says where it was and that it is gone; with the main one they all go.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    let name = window.label();
    if let Some(side) = name.strip_prefix("side-") {
        match event {
            WindowEvent::CloseRequested { .. } => {
                if let Some(w) = app.get_webview_window(name) {
                    remember(&w);
                }
            }
            WindowEvent::Destroyed => {
                let _ = app.emit_to("main", "granvelo-side", serde_json::json!({ "to": "main", "from": side, "m": { "k": "bye" } }));
            }
            _ => {}
        }
    } else if name == "main" && matches!(event, WindowEvent::Destroyed) {
        for (side, ..) in SIDES {
            if let Some(w) = app.get_webview_window(&label(side)) {
                remember(&w);
                let _ = w.destroy();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREENS: [(i32, i32, u32, u32); 2] = [(0, 0, 1920, 1080), (-1280, 100, 1280, 1024)];
    fn at(x: i32, y: i32) -> Place {
        Place { x, y, width: 900, height: 600, maximized: false }
    }

    #[test]
    fn a_window_comes_back_only_where_it_can_be_grabbed() {
        assert!(reachable(&at(100, 100), &SCREENS));
        assert!(reachable(&at(-1200, 300), &SCREENS)); // the second screen, on the left
        assert!(!reachable(&at(-1200, 300), &SCREENS[..1])); // which is not there any more
        assert!(!reachable(&at(100, 1060), &SCREENS)); // the title bar under the bottom edge
        assert!(!reachable(&at(100, -400), &SCREENS));
    }

    #[test]
    fn an_old_file_without_maximized_is_read() {
        let p: HashMap<String, Place> = serde_json::from_str(r#"{"stage":{"x":1,"y":2,"width":3,"height":4}}"#).unwrap();
        assert!(!p["stage"].maximized);
    }
}
