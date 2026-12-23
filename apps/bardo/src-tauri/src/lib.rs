//! Bardo — native side.
//!
//! Almost everything happens in the interface: the native side keeps files
//! safe (atomic writes, autosave, crash recovery) and writes PDF files.

mod export;
mod spell;
mod storage;

use tauri::{Emitter, Manager};

#[tauri::command]
fn app_info(app: tauri::AppHandle) -> serde_json::Value {
    serde_json::json!({
        "name": "Bardo",
        "version": app.package_info().version.to_string(),
        "os": std::env::consts::OS,
    })
}

/// Families of the fonts installed on the computer, sorted, without duplicates.
#[tauri::command(async)]
fn system_fonts() -> Vec<String> {
    let mut db = fontdb::Database::new();
    db.load_system_fonts();
    let mut names: Vec<String> = db
        .faces()
        .filter_map(|f| f.families.first().map(|(n, _)| n.trim().to_string()))
        .filter(|n| !n.is_empty() && !n.starts_with('.') && !n.starts_with('@'))
        .collect();
    names.sort_by_key(|n| n.to_lowercase());
    names.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    names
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

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // A second launch (for example a double click on a .bardo file)
            // focuses the running window and hands it the file.
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            if let Some(file) = args.iter().skip(1).find(|a| storage::is_bardo_file(a)) {
                let _ = app.emit("open-file", file.clone());
            }
        }))
        .plugin(suite_shell::init(&["bardo"]))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            app_info,
            system_fonts,
            spell::spell_check,
            spell::spell_suggest,
            launcher_available,
            open_launcher,
            storage::settings_load,
            storage::settings_save,
            storage::session_start,
            storage::autosave_write,
            storage::autosave_clear,
            storage::file_read_text,
            storage::file_write_text,
            storage::file_read_bytes,
            storage::file_write_bytes,
            storage::path_exists,
            storage::reveal_in_folder,
            export::pdf_direct_supported,
            export::print_to_pdf,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Bardo");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            storage::session_end(handle);
        }
    });
}
