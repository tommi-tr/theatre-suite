//! What every app window of the suite needs from the system.
//!
//! - **Files opened from outside.** Windows and Linux put the double-clicked file on the command line; macOS sends it
//!   to the running app as an event, also at the first start. [`init`] receives it, [`startup_file`] gives it to the
//!   interface when it starts, later ones arrive as the usual `open-file` event.
//! - **The macOS menu bar.** The system draws it in any case and copy and paste in the text fields work only if it has
//!   an Edit menu. Quit and Close go through the window, so the app can ask about unsaved changes.
//!
//! - **Printing** with a paper size and margins, and PDF files without asking ([`print`]).
//! - **Staying awake** during a show ([`awake`]).
//!
//! The interface reaches menu, printing and staying awake through `packages/ui` (`system.ts`) and `packages/core` (`i18n.ts`): an app only
//! registers the plugin and allows `suite-shell:default`.

pub mod awake;
#[cfg(target_os = "macos")]
mod mac_print;
pub mod print;

use std::sync::Mutex;

use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

/// Event the interface listens to: a file to open while the app is already running.
pub const OPEN_FILE_EVENT: &str = "open-file";
/// The window every app opens first.
pub const MAIN_WINDOW: &str = "main";

/// Which files belong to the app (extensions without the dot, lowercase).
struct Files {
    extensions: &'static [&'static str],
    state: Mutex<Waiting>,
}

#[derive(Default)]
struct Waiting {
    /// The interface has already asked for its first file: from now on files are events.
    started: bool,
    file: Option<String>,
}

impl Waiting {
    /// A file arrived from the system: kept until the interface starts, or returned to be sent at once.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    fn arrived(&mut self, path: String) -> Option<String> {
        if self.started {
            return Some(path);
        }
        self.file = Some(path);
        None
    }

    fn start(&mut self) -> Option<String> {
        self.started = true;
        self.file.take()
    }
}

/// Is `path` one of the app's documents?
pub fn has_extension(path: &str, extensions: &[&str]) -> bool {
    let name = path.rsplit(['/', '\\']).next().unwrap_or(path);
    name.rsplit_once('.').is_some_and(|(stem, ext)| !stem.is_empty() && extensions.iter().any(|e| ext.eq_ignore_ascii_case(e)))
}

/// The plugin: `.plugin(suite_shell::init(&["bardo"]))`.
pub fn init<R: Runtime>(extensions: &'static [&'static str]) -> TauriPlugin<R> {
    let builder = Builder::new("suite-shell").invoke_handler(tauri::generate_handler![commands::set_language, commands::print, commands::keep_awake]).setup(move |app, _| {
        app.manage(Files { extensions, state: Mutex::default() });
        #[cfg(target_os = "macos")]
        mac::set_menu(app, "en")?;
        Ok(())
    });
    #[cfg(target_os = "macos")]
    let builder = builder.on_event(mac::on_event);
    builder.build()
}

mod commands {
    use super::*;
    use tauri::WebviewWindow;

    #[tauri::command]
    pub fn set_language<R: Runtime>(app: AppHandle<R>, lang: String) -> Result<(), String> {
        super::set_language(&app, &lang)
    }

    /// Not `async`: it runs on the main thread, always the same one.
    #[tauri::command]
    pub fn keep_awake(on: bool) {
        awake::keep(on);
    }

    /// Prints the window that asks. On macOS the answer comes when the panel is closed, elsewhere as the system does.
    #[tauri::command]
    pub async fn print<R: Runtime>(window: WebviewWindow<R>, paper: print::Paper, title: String) -> Result<(), String> {
        tauri::async_runtime::spawn_blocking(move || print::print(&window, paper, &title)).await.map_err(|e| e.to_string())?
    }
}

/// The file the app was started with (command line, or the macOS event). Call it once, when the interface starts.
pub fn startup_file<R: Runtime>(app: &AppHandle<R>) -> Option<String> {
    let files = app.try_state::<Files>()?;
    let waiting = files.state.lock().unwrap_or_else(|e| e.into_inner()).start();
    waiting.or_else(|| std::env::args().skip(1).find(|a| has_extension(a, files.extensions)))
}

/// Writes the macOS menu bar in the language of the interface ("it" or "en"). Nothing to do elsewhere.
pub fn set_language<R: Runtime>(app: &AppHandle<R>, lang: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    mac::set_menu(app, lang).map_err(|e| e.to_string())?;
    let _ = (app, lang);
    Ok(())
}

#[cfg(target_os = "macos")]
mod mac {
    use super::*;
    use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu, WINDOW_SUBMENU_ID};
    use tauri::{Emitter, RunEvent};

    const QUIT: &str = "suite-shell:quit";
    const CLOSE: &str = "suite-shell:close";

    pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
        match event {
            RunEvent::Opened { urls } => {
                let Some(files) = app.try_state::<Files>() else { return };
                let path = urls
                    .iter()
                    .filter_map(|u| u.to_file_path().ok())
                    .map(|p| p.to_string_lossy().into_owned())
                    .find(|p| has_extension(p, files.extensions));
                let Some(path) = path else { return };
                let now = files.state.lock().unwrap_or_else(|e| e.into_inner()).arrived(path);
                if let Some(path) = now {
                    front(app);
                    let _ = app.emit_to(MAIN_WINDOW, OPEN_FILE_EVENT, path);
                }
            }
            // A click on the Dock icon brings the window back.
            RunEvent::Reopen { .. } => front(app),
            // Close, with one of the windows next to the main one in front ("side-…"): only that one.
            RunEvent::MenuEvent(e) if e.id() == CLOSE && side_in_front(app).is_some() => {
                if let Some(w) = side_in_front(app) {
                    let _ = w.close();
                }
            }
            RunEvent::MenuEvent(e) if e.id() == QUIT || e.id() == CLOSE => match app.get_webview_window(MAIN_WINDOW) {
                // Like the red button: the interface asks about unsaved changes, then the app ends with its window.
                Some(w) => {
                    let _ = w.close();
                }
                None => app.exit(0),
            },
            _ => {}
        }
    }

    fn side_in_front<R: Runtime>(app: &AppHandle<R>) -> Option<tauri::WebviewWindow<R>> {
        app.webview_windows().into_values().find(|w| w.label().starts_with("side-") && w.is_focused().unwrap_or(false))
    }

    fn front<R: Runtime>(app: &AppHandle<R>) {
        if let Some(w) = app.get_webview_window(MAIN_WINDOW) {
            let _ = w.show();
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
    }

    pub fn set_menu<R: Runtime>(app: &AppHandle<R>, lang: &str) -> tauri::Result<()> {
        let it = lang == "it";
        let t = |en: &'static str, ital: &'static str| if it { ital } else { en };
        let info = app.package_info();
        let name = info.name.clone();
        let with_name = |text: &str| format!("{text} {name}");
        let about = AboutMetadata {
            name: Some(name.clone()),
            version: Some(info.version.to_string()),
            copyright: app.config().bundle.copyright.clone(),
            ..Default::default()
        };
        let line = || PredefinedMenuItem::separator(app);
        let app_menu = Submenu::with_items(
            app,
            name.clone(),
            true,
            &[
                &PredefinedMenuItem::about(app, Some(&with_name(t("About", "Informazioni su"))), Some(about))?,
                &line()?,
                &PredefinedMenuItem::hide(app, Some(&with_name(t("Hide", "Nascondi"))))?,
                &PredefinedMenuItem::hide_others(app, Some(t("Hide Others", "Nascondi altre")))?,
                &PredefinedMenuItem::show_all(app, Some(t("Show All", "Mostra tutte")))?,
                &line()?,
                &MenuItem::with_id(app, QUIT, with_name(t("Quit", "Esci da")), true, Some("Cmd+Q"))?,
            ],
        )?;
        let edit = Submenu::with_items(
            app,
            t("Edit", "Modifica"),
            true,
            &[
                &PredefinedMenuItem::undo(app, Some(t("Undo", "Annulla")))?,
                &PredefinedMenuItem::redo(app, Some(t("Redo", "Ripristina")))?,
                &line()?,
                &PredefinedMenuItem::cut(app, Some(t("Cut", "Taglia")))?,
                &PredefinedMenuItem::copy(app, Some(t("Copy", "Copia")))?,
                &PredefinedMenuItem::paste(app, Some(t("Paste", "Incolla")))?,
                &PredefinedMenuItem::select_all(app, Some(t("Select All", "Seleziona tutto")))?,
            ],
        )?;
        let window = Submenu::with_id_and_items(
            app,
            WINDOW_SUBMENU_ID,
            t("Window", "Finestra"),
            true,
            &[
                &PredefinedMenuItem::minimize(app, Some(t("Minimize", "Contrai")))?,
                &PredefinedMenuItem::maximize(app, Some(t("Zoom", "Ridimensiona")))?,
                &PredefinedMenuItem::fullscreen(app, Some(t("Full Screen", "Schermo intero")))?,
                &line()?,
                &MenuItem::with_id(app, CLOSE, t("Close", "Chiudi"), true, Some("Cmd+W"))?,
            ],
        )?;
        app.set_menu(Menu::with_items(app, &[&app_menu, &edit, &window])?)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_that_arrives_before_the_interface_waits_for_it() {
        let mut w = Waiting::default();
        assert_eq!(w.arrived("/a/Amleto.bardo".into()), None);
        assert_eq!(w.start(), Some("/a/Amleto.bardo".into()));
        assert_eq!(w.arrived("/a/Otello.bardo".into()), Some("/a/Otello.bardo".into()));
        assert_eq!(w.start(), None);
    }

    #[test]
    fn only_the_documents_of_the_app_are_opened() {
        assert!(has_extension("/Users/me/Amleto.BARDO", &["bardo"]));
        assert!(has_extension(r"C:\x\Prova 1.tcue", &["tcue"]));
        assert!(!has_extension("/Users/me/Amleto.bardo.txt", &["bardo"]));
        assert!(!has_extension("/Users/me/.bardo", &["bardo"]));
        assert!(!has_extension("--show", &["bardo"]));
    }
}
