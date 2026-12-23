//! Projections of the suite, shared by Video and Cue: whatever draws or drives an output lives here.
//!
//! An app adds the plugin and a permission, nothing else (see `packages/projection/README.md`):
//!
//! ```ignore
//! // src-tauri/build.rs
//! tauri_build::Attributes::new().plugin("projection", tauri_build::InlinedPlugin::new().commands(COMMANDS)…)
//! // src-tauri/src/lib.rs
//! .plugin(projection::init(projection::Options { title: "Video".into(), ..Default::default() }))
//! // capabilities: "projection:default" for the main window, the three `output-*` permissions for the outputs
//! ```
//!
//! The interface calls `plugin:projection|<command>`; errors are `code: detail`, the interface turns the code into a
//! sentence. The main window must be labelled `main`; the output windows are `output-<id>`.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde_json::Value;
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewWindow, Wry};

pub mod files;
pub mod live;
pub mod media;
pub mod power;
pub mod pptx;
pub mod screens;
pub mod slides;
pub mod tvideo;

/// Label of the window of the operator.
pub const MAIN: &str = "main";

#[derive(Debug, Clone, Default)]
pub struct Options {
    /// Title of the output windows.
    pub title: String,
    /// Extra WebView2 arguments: must be the same as the main window's (Windows).
    pub browser_args: Option<String>,
    /// Web view data folder, when the main window does not use the default one.
    pub data_directory: Option<PathBuf>,
}

/// Folders whose files may be shown before they are in the `.tvideo` (autosave).
#[derive(Default)]
struct TempFolders(Mutex<Vec<PathBuf>>);

/// Lets the interface show files of `dir` (pictures waiting for the first save).
pub fn allow_folder(app: &AppHandle, dir: PathBuf) {
    if let Ok(mut g) = app.state::<TempFolders>().0.lock()
        && !g.contains(&dir)
    {
        g.push(dir);
    }
}

/// Closes the outputs and the presentation: call it when the main window goes away.
pub fn shutdown(app: &AppHandle) {
    screens::close_all(app);
    app.state::<live::Live>().stop();
    power::keep_awake(false);
}

mod commands {
    use super::*;

    #[tauri::command]
    pub fn monitors(app: AppHandle) -> Result<Vec<screens::MonitorInfo>, String> {
        screens::monitors(&app)
    }

    #[tauri::command(async)]
    pub fn output_open(
        app: AppHandle,
        id: String,
        monitor: Option<screens::Want>,
        windowed: bool,
    ) -> Result<(), String> {
        screens::open(&app, &id, monitor, windowed)
    }

    #[tauri::command]
    pub fn output_close(app: AppHandle, id: String) -> Result<(), String> {
        screens::close(&app, &id)
    }

    #[tauri::command]
    pub fn output_list(app: AppHandle) -> Vec<screens::OutputInfo> {
        screens::list(&app)
    }

    #[tauri::command]
    pub fn output_set(app: AppHandle, id: String, state: Value) -> Result<(), String> {
        screens::set_state(&app, &id, state)
    }

    /// Called by an output window when it can draw: answers its last state.
    #[tauri::command(async)]
    pub fn output_ready(app: AppHandle, window: WebviewWindow) -> Value {
        screens::ready(&app, &window)
    }

    /// Something an output window tells the main one (a video that cannot be played…).
    #[tauri::command]
    pub fn output_report(
        app: AppHandle,
        window: WebviewWindow,
        report: Value,
    ) -> Result<(), String> {
        let output = screens::output_of(&window).ok_or("bad-output")?;
        app.emit_to(
            MAIN,
            screens::EV_REPORT,
            serde_json::json!({ "output": output, "report": report }),
        )
        .map_err(|e| e.to_string())
    }

    #[tauri::command(async)]
    pub fn media_file_url(
        media: State<media::Media>,
        show_file: String,
        rel: String,
    ) -> Result<String, String> {
        media.file_url(&show_file, &rel)
    }

    #[tauri::command]
    pub fn media_part_url(
        media: State<media::Media>,
        show_file: String,
        part: String,
    ) -> Result<String, String> {
        media.part_url(&show_file, &part)
    }

    #[tauri::command(async)]
    pub fn media_temp_url(
        media: State<media::Media>,
        folders: State<TempFolders>,
        path: String,
    ) -> Result<String, String> {
        let allowed = folders.0.lock().map_err(|_| "io: busy")?.clone();
        media.temp_url(&allowed, &path)
    }

    /// Copies a video into the show folder; progress goes to the main window as `projection:copy` (0–1).
    #[tauri::command(async)]
    pub fn media_copy(app: AppHandle, show_file: String, from: String) -> Result<String, String> {
        let mut last = 0.0;
        media::copy_into_show(&show_file, &from, |p| {
            if p - last >= 0.01 || p >= 1.0 {
                last = p;
                let _ = app.emit_to(MAIN, "projection:copy", p);
            }
        })
    }

    /// Codec of a video of the show folder (MP4 and MOV), to tell why it does not play.
    #[tauri::command(async)]
    pub fn media_codec(show_file: String, rel: String) -> Result<Option<String>, String> {
        media::codec(&media::scoped(&show_file, &rel)?).map_err(|e| files::io_error(&rel, e))
    }

    #[tauri::command(async)]
    pub fn file_sha256(path: String) -> Result<String, String> {
        files::sha256_known(&path)
    }

    #[tauri::command]
    pub fn path_resolve(base: String, rel: String) -> Option<String> {
        files::resolve_relative(&base, &rel)
    }

    #[tauri::command]
    pub fn path_relative(base: String, path: String) -> Option<String> {
        files::relative_to(&base, &path)
    }

    /// `show.json` and the parts of a `.tvideo`.
    #[tauri::command(async)]
    pub fn show_open(path: String) -> Result<tvideo::Opened, String> {
        Ok(tvideo::open(Path::new(&path))?)
    }

    #[tauri::command(async)]
    pub fn slides_tools() -> slides::Tools {
        slides::tools()
    }

    #[tauri::command(async)]
    pub fn slides_info(path: String) -> Result<pptx::Deck, String> {
        pptx::read(Path::new(&path))
    }

    #[tauri::command(async)]
    pub fn slides_render(path: String, width: u32) -> Result<slides::Rendered, String> {
        slides::render(Path::new(&path), width)
    }

    #[tauri::command(async)]
    pub fn slides_cleanup(dir: String) {
        slides::cleanup(Path::new(&dir));
    }

    /// Starts PowerPoint's own slide show on the screen of `output` (or where PowerPoint puts it).
    #[tauri::command(async)]
    pub fn live_start(
        app: AppHandle,
        live: State<live::Live>,
        path: String,
        slide: u32,
        output: String,
    ) -> Result<live::Status, String> {
        if !slides::is_presentation(Path::new(&path)) {
            return Err("not-presentation".into());
        }
        let area = screens::list(&app)
            .into_iter()
            .find(|o| o.id == output && !o.windowed)
            .and_then(|o| o.monitor)
            .map(|m| live::Area {
                x: m.x,
                y: m.y,
                width: m.width,
                height: m.height,
            });
        let r = live.start(&path, slide.max(1), area);
        // PowerPoint takes the keyboard when it starts: the GO needs it back.
        screens::focus_main(&app);
        r
    }

    #[tauri::command(async)]
    pub fn live_command(
        live: State<live::Live>,
        op: String,
        slide: Option<u32>,
    ) -> Result<live::Status, String> {
        live.command(match (op.as_str(), slide) {
            ("next", _) => live::Op::Next,
            ("previous", _) => live::Op::Previous,
            ("goto", Some(n)) => live::Op::Goto(n),
            ("black", _) => live::Op::Black(true),
            ("unblack", _) => live::Op::Black(false),
            ("status", _) => live::Op::Status,
            _ => return Err("bad-command".into()),
        })
    }

    #[tauri::command(async)]
    pub fn live_stop(live: State<live::Live>) {
        live.stop();
    }

    /// Must stay on the main thread: the request lasts as long as the thread that makes it.
    #[tauri::command]
    pub fn keep_awake(on: bool) {
        power::keep_awake(on);
    }
}

include!("commands.in");

/// The plugin. Everything it opens is closed by `shutdown` (also called at exit).
pub fn init(options: Options) -> TauriPlugin<Wry> {
    tauri::plugin::Builder::<Wry>::new("projection")
        .invoke_handler(tauri::generate_handler![
            commands::monitors,
            commands::output_open,
            commands::output_close,
            commands::output_list,
            commands::output_set,
            commands::output_ready,
            commands::output_report,
            commands::media_file_url,
            commands::media_part_url,
            commands::media_temp_url,
            commands::media_copy,
            commands::media_codec,
            commands::file_sha256,
            commands::path_resolve,
            commands::path_relative,
            commands::show_open,
            commands::slides_tools,
            commands::slides_info,
            commands::slides_render,
            commands::slides_cleanup,
            commands::live_start,
            commands::live_command,
            commands::live_stop,
            commands::keep_awake,
        ])
        .register_asynchronous_uri_scheme_protocol(media::SCHEME, |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let range = request
                    .headers()
                    .get(tauri::http::header::RANGE)
                    .and_then(|v| v.to_str().ok())
                    .map(String::from);
                responder.respond(
                    app.state::<media::Media>()
                        .serve(request.uri().path(), range.as_deref()),
                );
            });
        })
        .setup(move |app, _| {
            app.manage(options);
            app.manage(screens::Screens::default());
            app.manage(media::Media::default());
            app.manage(TempFolders::default());
            // A plain `Live` compiles only where there is no PowerPoint: the lint sees one system at a time.
            #[allow(clippy::default_constructed_unit_structs)]
            app.manage(live::Live::default());
            screens::watch(app.clone());
            Ok(())
        })
        .on_event(|app, event| {
            if let RunEvent::Exit = event {
                shutdown(app);
            }
        })
        .build()
}
