//! Video — native side.
//!
//! Keeps the show file safe (`.tvideo` zip: atomic saves, autosave, crash recovery, versions next to the file) and
//! talks to the launcher. Output windows, media protocol and PowerPoint live in `crates/projection`, shared with Cue.
//! Nothing leaves the computer.

mod storage;

use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{Emitter, Manager};

/// WebView2 options, the same for every window of the app (they share one browser process): Tauri's defaults plus
/// the videos that start without a click.
#[cfg(windows)]
const BROWSER_ARGS: Option<&str> = Some("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required");
#[cfg(not(windows))]
const BROWSER_ARGS: Option<&str> = None;

#[tauri::command]
fn app_info(app: tauri::AppHandle) -> serde_json::Value {
    serde_json::json!({
        "name": "Video",
        "version": app.package_info().version.to_string(),
        "os": std::env::consts::OS,
    })
}

/// Is the Theatre Suite launcher installed? ("Torna al launcher" appears only if it is.)
#[tauri::command]
fn launcher_available() -> bool {
    suite_link::find_launcher().is_some()
}

/// Brings the launcher to the front on `show_dir`. This app stays open and untouched.
#[tauri::command(async)]
fn open_launcher(show_dir: String) -> Result<(), String> {
    suite_link::open_launcher(&show_dir)
}

/// The language of the interface, for the macOS menu bar.
#[tauri::command]
fn set_language(app: tauri::AppHandle, lang: String) -> Result<(), String> {
    suite_shell::set_language(&app, &lang)
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // A second launch (for example a double click on a .tvideo file) focuses the running window and hands
            // it the file.
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            if let Some(file) = args.iter().skip(1).find(|a| suite_shell::has_extension(a, &["tvideo"])) {
                let _ = app.emit_to("main", suite_shell::OPEN_FILE_EVENT, file.clone());
            }
        }))
        .plugin(suite_shell::init(&["tvideo"]))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(projection::init(projection::Options { title: "Video".into(), browser_args: BROWSER_ARGS.map(String::from), data_directory: None }))
        // The outputs have no taskbar button: they must never outlive the window that can close them.
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                projection::shutdown(window.app_handle());
                window.app_handle().exit(0);
            }
        })
        .setup(|app| {
            projection::allow_folder(app.handle(), storage::staging_dir(app.handle())?);
            let cfg = app.config().app.windows.iter().find(|w| w.label == "main").cloned().ok_or("missing main window config")?;
            #[allow(unused_mut)]
            let mut win = tauri::WebviewWindowBuilder::from_config(app.handle(), &cfg)?
                // A camera is used only when the user adds one to the show: no browser question on top of it.
                .on_permission_request(|_, kind| match kind {
                    PermissionKind::Camera | PermissionKind::Autoplay | PermissionKind::ClipboardRead => PermissionResponse::Allow,
                    _ => PermissionResponse::Deny,
                });
            #[cfg(windows)]
            if let Some(args) = BROWSER_ARGS {
                win = win.additional_browser_args(args);
            }
            win.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            launcher_available,
            open_launcher,
            set_language,
            storage::settings_load,
            storage::settings_save,
            storage::session_start,
            storage::autosave_write,
            storage::autosave_clear,
            storage::part_stage,
            storage::part_stage_bytes,
            storage::staged_drop,
            storage::file_read_text,
            storage::file_read_bytes,
            storage::path_exists,
            storage::reveal_in_folder,
            storage::show_new,
            storage::show_save,
            storage::versions_list,
            storage::version_save,
            storage::version_restore,
            storage::version_delete,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Video");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            storage::session_end(handle);
        }
    });
}
