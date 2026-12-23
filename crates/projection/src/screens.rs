//! Output windows: one per output of the show, borderless and fullscreen on its screen, black until something is
//! projected. They never take the keyboard, hide the pointer, and never land on the screen of the operator: when a
//! projector is unplugged its window is hidden, and it comes back by itself when the projector does.
//!
//! The last state of every output is kept here, so a window that reloads draws the right thing on its own.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

use crate::Options;

const PREFIX: &str = "output-";
/// A window that never says it is ready is shown (black) anyway after this long.
const READY_TIMEOUT: Duration = Duration::from_secs(3);

/// To the main window: the list of the outputs changed (`Vec<OutputInfo>`).
pub const EV_OUTPUTS: &str = "projection:outputs";
/// To the main window: screens plugged or unplugged (`Vec<MonitorInfo>`).
pub const EV_MONITORS: &str = "projection:monitors";
/// To an output window: what to draw.
pub const EV_STATE: &str = "projection:state";
/// To the main window: something an output window says (`{ output, report }`).
pub const EV_REPORT: &str = "projection:report";

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub scale: f64,
    pub primary: bool,
    /// The one the main window is on.
    pub current: bool,
}

/// The screen an output was assigned to, as written in the show. Every field is a hint.
#[derive(Debug, Clone, Default, Deserialize, PartialEq)]
#[serde(default)]
pub struct Want {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OutputInfo {
    pub id: String,
    pub windowed: bool,
    /// Where it is; `None` = no screen for it now (hidden, waiting).
    pub monitor: Option<MonitorInfo>,
}

struct Output {
    want: Option<Want>,
    windowed: bool,
    opened: Instant,
    ready: bool,
    order: u64,
    monitor: Option<MonitorInfo>,
    state: Value,
}

#[derive(Default)]
pub struct Screens {
    /// One window at a time is opened: two calls close together must not build the same window twice.
    opening: Mutex<()>,
    outputs: Mutex<HashMap<String, Output>>,
    seen: Mutex<Vec<MonitorInfo>>,
}

/// Which screen every output goes to. The screen of the main window is never used; a screen is used once. First the
/// outputs that find their own screen (same name and size, then same name, then same place and size), then the others
/// take what is free, in order: a show prepared at home still projects in the theatre.
pub fn assign(monitors: &[MonitorInfo], wants: &[Option<Want>]) -> Vec<Option<usize>> {
    let mut out = vec![None; wants.len()];
    let mut used: Vec<bool> = monitors.iter().map(|m| m.current).collect();
    let rules: [fn(&MonitorInfo, &Want) -> bool; 3] = [
        |m, w| m.name == w.name && (m.width, m.height) == (w.width, w.height),
        |m, w| m.name == w.name,
        |m, w| (m.x, m.y, m.width, m.height) == (w.x, w.y, w.width, w.height),
    ];
    for rule in rules {
        for (i, w) in wants.iter().enumerate() {
            let Some(w) = w else { continue };
            if out[i].is_none()
                && let Some(k) = (0..monitors.len()).find(|k| !used[*k] && rule(&monitors[*k], w))
            {
                out[i] = Some(k);
                used[k] = true;
            }
        }
    }
    for o in out.iter_mut().filter(|o| o.is_none()) {
        if let Some(k) = used.iter().position(|u| !u) {
            *o = Some(k);
            used[k] = true;
        }
    }
    out
}

/// Letters, digits and `-`: safe in a window label and in an address.
fn check_id(id: &str) -> Result<(), String> {
    let ok = !id.is_empty()
        && id.len() <= 64
        && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    if ok { Ok(()) } else { Err("bad-output".into()) }
}

fn label(id: &str) -> String {
    format!("{PREFIX}{id}")
}

pub fn monitors(app: &AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let list = app.available_monitors().map_err(|e| e.to_string())?;
    let at = |m: &tauri::Monitor| (m.position().x, m.position().y);
    let primary = app.primary_monitor().ok().flatten().map(|m| at(&m));
    let main = app.get_webview_window(crate::MAIN);
    let current = main
        .and_then(|w| w.current_monitor().ok().flatten())
        .map(|m| at(&m))
        .or(primary);
    Ok(list
        .iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            name: m
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Screen {}", i + 1)),
            width: m.size().width,
            height: m.size().height,
            x: at(m).0,
            y: at(m).1,
            scale: m.scale_factor(),
            primary: primary == Some(at(m)),
            current: current == Some(at(m)),
        })
        .collect())
}

/// Opens the window of an output (nothing to do if it is open with the same settings). `windowed`: a normal window,
/// to try things with one screen only.
pub fn open(app: &AppHandle, id: &str, want: Option<Want>, windowed: bool) -> Result<(), String> {
    check_id(id)?;
    let screens = app.state::<Screens>();
    let _one = screens.opening.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window(&label(id)) {
        let mut g = screens.outputs.lock().map_err(|_| "busy")?;
        match g.get_mut(id) {
            Some(o) if o.windowed == windowed => {
                o.want = want;
                drop(g);
                place_all(app);
                return Ok(());
            }
            _ => {
                g.remove(id);
                drop(g);
                w.destroy().map_err(|e| e.to_string())?;
                // The label is free only when the window is really gone.
                for _ in 0..100 {
                    if app.get_webview_window(&label(id)).is_none() {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(20));
                }
            }
        }
    }
    {
        let mut g = screens.outputs.lock().map_err(|_| "busy")?;
        let order = g.values().map(|o| o.order + 1).max().unwrap_or(0);
        g.insert(
            id.to_string(),
            Output {
                want,
                windowed,
                opened: Instant::now(),
                ready: false,
                order,
                monitor: None,
                state: Value::Null,
            },
        );
    }
    let built = build_window(app, id, windowed);
    if let Err(e) = built {
        if let Ok(mut g) = screens.outputs.lock() {
            g.remove(id);
        }
        return Err(e);
    }
    publish(app);
    Ok(())
}

fn build_window(app: &AppHandle, id: &str, windowed: bool) -> Result<WebviewWindow, String> {
    let options = app.state::<Options>();
    #[allow(unused_mut)]
    let mut b = WebviewWindowBuilder::new(
        app,
        label(id),
        WebviewUrl::App(format!("index.html?output={id}").into()),
    )
    .title(options.title.as_str())
    .visible(false)
    .focused(false)
    // Never the keyboard: Space must always reach the app, whatever is clicked.
    .focusable(windowed)
    .skip_taskbar(!windowed)
    .decorations(windowed)
    .resizable(windowed)
    .shadow(windowed)
    .background_color(tauri::window::Color(0, 0, 0, 255))
    .inner_size(960.0, 540.0)
    .on_permission_request(|_, kind| match kind {
        // A camera of the show: the operator chose it in the app, nobody can answer a question on the projector.
        PermissionKind::Camera | PermissionKind::Autoplay => PermissionResponse::Allow,
        _ => PermissionResponse::Deny,
    })
    .disable_drag_drop_handler();
    #[cfg(windows)]
    if let Some(args) = &options.browser_args {
        b = b.additional_browser_args(args);
    }
    if let Some(dir) = &options.data_directory {
        b = b.data_directory(dir.clone());
    }
    let win = b.build().map_err(|e| e.to_string())?;
    if !windowed {
        let _ = win.set_cursor_visible(false);
    }
    let (handle, id) = (app.clone(), id.to_string());
    win.on_window_event(move |ev| match ev {
        WindowEvent::Destroyed => {
            let gone = handle
                .state::<Screens>()
                .outputs
                .lock()
                .map(|mut g| g.remove(&id).is_some())
                .unwrap_or(false);
            if gone {
                publish(&handle);
            }
        }
        WindowEvent::Focused(true) if !windowed => focus_main(&handle),
        _ => {}
    });
    Ok(win)
}

pub fn focus_main(app: &AppHandle) {
    if let Some(m) = app.get_webview_window(crate::MAIN) {
        let _ = m.set_focus();
    }
}

pub fn close(app: &AppHandle, id: &str) -> Result<(), String> {
    match app.get_webview_window(&label(id)) {
        Some(w) => w.destroy().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// Closes every output (the app is closing).
pub fn close_all(app: &AppHandle) {
    for (name, w) in app.webview_windows() {
        if name.starts_with(PREFIX) {
            let _ = w.destroy();
        }
    }
}

pub fn list(app: &AppHandle) -> Vec<OutputInfo> {
    let screens = app.state::<Screens>();
    let Ok(g) = screens.outputs.lock() else {
        return Vec::new();
    };
    let mut v: Vec<(u64, OutputInfo)> = g
        .iter()
        .map(|(id, o)| {
            (
                o.order,
                OutputInfo {
                    id: id.clone(),
                    windowed: o.windowed,
                    monitor: o.monitor.clone(),
                },
            )
        })
        .collect();
    v.sort_by_key(|(n, _)| *n);
    v.into_iter().map(|(_, i)| i).collect()
}

fn publish(app: &AppHandle) {
    let _ = app.emit_to(crate::MAIN, EV_OUTPUTS, list(app));
}

/// The output of a window, from its label.
pub fn output_of(window: &WebviewWindow) -> Option<String> {
    window.label().strip_prefix(PREFIX).map(String::from)
}

/// The page of the window has drawn its first black frame: now it can be shown.
pub fn ready(app: &AppHandle, window: &WebviewWindow) -> Value {
    let mut state = Value::Null;
    if let Some(id) = output_of(window)
        && let Ok(mut g) = app.state::<Screens>().outputs.lock()
        && let Some(o) = g.get_mut(&id)
    {
        o.ready = true;
        state = o.state.clone();
    }
    place_all(app);
    state
}

/// Keeps the state of an output and sends it to its window, if it is open.
pub fn set_state(app: &AppHandle, id: &str, state: Value) -> Result<(), String> {
    let screens = app.state::<Screens>();
    let mut g = screens.outputs.lock().map_err(|_| "busy")?;
    let Some(o) = g.get_mut(id) else {
        return Ok(());
    };
    o.state = state.clone();
    drop(g);
    app.emit_to(label(id), EV_STATE, state)
        .map_err(|e| e.to_string())
}

/// Puts every output on its screen, hides the ones without a screen, tells the main window if something changed.
pub fn place_all(app: &AppHandle) {
    let Ok(monitors) = monitors(app) else { return };
    let screens = app.state::<Screens>();
    let mut todo: Vec<(String, Option<MonitorInfo>, bool)> = Vec::new();
    let mut changed = false;
    {
        let Ok(mut g) = screens.outputs.lock() else {
            return;
        };
        let mut full: Vec<(&String, &mut Output)> = g.iter_mut().collect();
        full.sort_by_key(|(_, o)| o.order);
        let (windowed, mut full): (Vec<_>, Vec<_>) =
            full.into_iter().partition(|(_, o)| o.windowed);
        for (id, o) in windowed {
            if (o.ready || o.opened.elapsed() > READY_TIMEOUT) && o.monitor.is_none() {
                o.monitor = monitors
                    .iter()
                    .find(|m| m.current)
                    .or(monitors.first())
                    .cloned();
                todo.push((id.clone(), None, true));
                changed = true;
            }
        }
        let wants: Vec<Option<Want>> = full.iter().map(|(_, o)| o.want.clone()).collect();
        for ((id, o), k) in full.iter_mut().zip(assign(&monitors, &wants)) {
            let target = k.map(|k| monitors[k].clone());
            if target.is_some() && !(o.ready || o.opened.elapsed() > READY_TIMEOUT) {
                continue;
            }
            if o.monitor != target {
                o.monitor = target.clone();
                todo.push((id.to_string(), target, false));
                changed = true;
            }
        }
    }
    for (id, target, windowed) in todo {
        let Some(w) = app.get_webview_window(&label(&id)) else {
            continue;
        };
        match target {
            Some(m) => {
                let _ = w.set_fullscreen(false);
                let _ = w.set_position(PhysicalPosition::new(m.x, m.y));
                let _ = w.set_size(PhysicalSize::new(m.width, m.height));
                #[cfg(not(target_os = "macos"))]
                let _ = w.set_fullscreen(true);
                // Not a Space of its own: the two screens stay together.
                #[cfg(target_os = "macos")]
                let _ = w.set_simple_fullscreen(true);
                let _ = w.show();
            }
            None if windowed => {
                let _ = w.show();
            }
            None => {
                let _ = w.hide();
            }
        }
    }
    let new_monitors = screens
        .seen
        .lock()
        .map(|mut s| std::mem::replace(&mut *s, monitors.clone()) != monitors)
        .unwrap_or(false);
    if new_monitors {
        let _ = app.emit_to(crate::MAIN, EV_MONITORS, monitors);
    }
    if changed {
        publish(app);
    }
}

/// Looks at the screens once a second (there is no portable event for a projector plugged in).
pub fn watch(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(1));
            if app.get_webview_window(crate::MAIN).is_some() {
                place_all(&app);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mon(name: &str, x: i32, w: u32, current: bool) -> MonitorInfo {
        MonitorInfo {
            name: name.into(),
            width: w,
            height: 1080,
            x,
            y: 0,
            scale: 1.0,
            primary: current,
            current,
        }
    }
    fn want(name: &str, x: i32, w: u32) -> Option<Want> {
        Some(Want {
            name: name.into(),
            width: w,
            height: 1080,
            x,
            y: 0,
        })
    }

    #[test]
    fn the_operator_screen_is_never_used() {
        let m = [mon("A", 0, 1920, true)];
        assert_eq!(assign(&m, &[None]), [None]);
        assert_eq!(assign(&m, &[want("A", 0, 1920)]), [None]);
    }

    #[test]
    fn automatic_outputs_take_the_free_screens_in_order() {
        let m = [
            mon("A", 0, 1920, true),
            mon("B", 1920, 1280, false),
            mon("C", 3200, 1920, false),
        ];
        assert_eq!(assign(&m, &[None, None, None]), [Some(1), Some(2), None]);
        // The one that knows its screen comes first, whatever the order.
        assert_eq!(assign(&m, &[None, want("B", 0, 1280)]), [Some(2), Some(1)]);
    }

    #[test]
    fn a_screen_is_recognised_by_name_then_by_place() {
        let m = [
            mon("A", 0, 1920, true),
            mon("B", 1920, 1280, false),
            mon("C", 3200, 1920, false),
        ];
        assert_eq!(assign(&m, &[want("C", 9, 800)]), [Some(2)]);
        assert_eq!(assign(&m, &[want("Z", 3200, 1920)]), [Some(2)]);
        // Another theatre, another projector: the first free screen.
        assert_eq!(assign(&m, &[want("Z", 7, 7)]), [Some(1)]);
        // Two outputs that ask for the same screen do not overlap.
        assert_eq!(
            assign(&m, &[want("C", 3200, 1920), want("C", 3200, 1920)]),
            [Some(2), Some(1)]
        );
    }

    #[test]
    fn output_ids() {
        for ok in ["main", "a1-b2"] {
            assert!(check_id(ok).is_ok());
        }
        for bad in ["", "a b", "../x", "è", "a&b=c"] {
            assert!(check_id(bad).is_err());
        }
    }
}
