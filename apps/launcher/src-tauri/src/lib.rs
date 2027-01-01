//! Theatre Suite launcher — native side.
//!
//! This file only forwards commands from the interface to `launcher-core`, which holds the real logic and is tested on
//! its own. The launcher writes only inside its own data folder (from the apps' folders it only reads the recent files); it contacts the internet only for the check of the
//! versions the person allowed and to download an installer they asked for (docs/launcher/ARCHITECTURE.md).

use std::path::PathBuf;
use std::sync::Mutex;

use launcher_core::apps::{KNOWN_APPS, KnownApp, LAUNCHER_ID, app_by_id};
use launcher_core::recent::{self, RecentFile};
use launcher_core::settings::{Preferences, Settings};
use launcher_core::update_check::{self, Cache};
use launcher_core::view::{self, AppsView};
use launcher_core::{Result, install, platform};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

struct Ctx {
    /// The launcher's own data folder (settings, last list of versions, kept installers).
    data: PathBuf,
    /// Serialises read-modify-write on the settings.
    lock: Mutex<()>,
}

impl Ctx {
    fn settings_file(&self) -> PathBuf {
        self.data.join("settings.json")
    }

    fn cache_file(&self) -> PathBuf {
        self.data.join("updates-cache.json")
    }

    fn settings(&self) -> Settings {
        Settings::load(&self.settings_file())
    }

    fn change_settings(&self, change: impl FnOnce(&mut Settings)) -> Result<()> {
        let _g = self.lock.lock().map_err(|_| "Internal error")?;
        let mut settings = self.settings();
        change(&mut settings);
        settings.save(&self.settings_file())
    }

    /// The folder that holds the data folders of all the apps (next to the launcher's own).
    fn apps_data(&self) -> &std::path::Path {
        self.data.parent().unwrap_or(&self.data)
    }

    fn view(&self, app: &AppHandle) -> AppsView {
        view::build(&self.data, &self.settings(), &Cache::load(&self.cache_file()), &app.package_info().version.to_string(), platform::find)
    }
}

fn known(app_id: &str) -> Result<&'static KnownApp> {
    app_by_id(app_id).ok_or_else(|| "Unknown app".into())
}

fn installed(app_id: &str) -> Result<platform::Installed> {
    platform::find(known(app_id)?).ok_or_else(|| "The app is not installed any more".into())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    version: String,
    os: &'static str,
}

#[tauri::command]
fn app_info(app: AppHandle) -> AppInfo {
    AppInfo { version: app.package_info().version.to_string(), os: std::env::consts::OS }
}

// ---------------------------------------------------------------- settings

#[tauri::command(async)]
fn settings_load(ctx: State<Ctx>) -> Preferences {
    ctx.settings().preferences
}

#[tauri::command(async)]
fn settings_save(ctx: State<Ctx>, preferences: Preferences) -> Result<()> {
    ctx.change_settings(|s| s.preferences = preferences)
}

// -------------------------------------------------------- apps and versions

#[tauri::command(async)]
fn apps_status(app: AppHandle, ctx: State<Ctx>) -> AppsView {
    ctx.view(&app)
}

#[tauri::command(async)]
fn app_launch(app_id: String) -> Result<()> {
    platform::start(&installed(&app_id)?.program)
}

// ------------------------------------------------------------ recent files

/// The files opened lately in the installed apps.
#[tauri::command(async)]
fn recent_files(ctx: State<Ctx>) -> Vec<RecentFile> {
    recent::list(ctx.apps_data(), KNOWN_APPS.iter().filter(|a| platform::find(a).is_some()), ctx.settings().preferences.recent_shown as usize)
}

/// Only a file that is in the app's own list is accepted from the interface.
fn listed(ctx: &Ctx, app_id: &str, path: &str) -> Result<()> {
    if recent::of_app(ctx.apps_data(), known(app_id)?).iter().any(|f| f.path == path) {
        Ok(())
    } else {
        Err("The file is no longer there".into())
    }
}

/// Opens one of those files with its app.
#[tauri::command(async)]
fn app_open_recent(ctx: State<Ctx>, app_id: String, path: String) -> Result<()> {
    listed(&ctx, &app_id, &path)?;
    platform::open_file(&installed(&app_id)?.program, std::path::Path::new(&path))
}

/// Opens the folder of one of those files, with the file selected.
#[tauri::command(async)]
fn recent_show_in_folder(ctx: State<Ctx>, app_id: String, path: String) -> Result<()> {
    listed(&ctx, &app_id, &path)?;
    platform::show_in_folder(std::path::Path::new(&path))
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct InstallProgress {
    app: String,
    version: String,
    /// `download` or `install`.
    step: &'static str,
    received: u64,
    total: u64,
}

/// Installs version `version` of an app (newer or older than the installed one), only when the person asks. `keep`: no
/// update is proposed while this version is installed. For the launcher itself the installer is started and the
/// launcher closes.
#[tauri::command(async)]
fn app_install(app: AppHandle, ctx: State<Ctx>, app_id: String, version: String, keep: bool) -> Result<AppsView> {
    let is_launcher = app_id == LAUNCHER_ID;
    if !is_launcher {
        known(&app_id)?;
    }
    let cache = Cache::load(&ctx.cache_file());
    let release = cache.releases.get(&app_id).and_then(|l| l.iter().find(|r| r.version == version)).ok_or("This version is not in the list: check for updates again")?;
    let inst = release.installer.as_ref().ok_or("This version has no installer for this computer")?;
    let send = |step: &'static str, received: u64, total: u64| {
        let _ = app.emit("install-progress", InstallProgress { app: app_id.clone(), version: version.clone(), step, received, total });
    };
    let mut last = 0u64;
    let file = install::fetch(&ctx.data, &app_id, &version, inst, |r, t| {
        // A few updates per second are enough for a progress bar.
        if r == t || r.saturating_sub(last) >= 256 * 1024 {
            last = r;
            send("download", r, t);
        }
    })?;
    send("install", 0, 0);
    let remember = |s: &mut Settings| {
        if keep {
            s.held.insert(app_id.clone(), version.clone());
        } else {
            s.held.remove(&app_id);
        }
    };
    if is_launcher {
        // Written before the update starts, because the launcher closes. It counts only once that version runs.
        ctx.change_settings(remember)?;
        platform::update_launcher(&file)?;
        app.exit(0);
    } else {
        let known = known(&app_id)?;
        platform::install(known, &file)?;
        if platform::find(known).is_none() {
            return Err("The installer finished, but the app cannot be found: try again".into());
        }
        ctx.change_settings(remember)?;
    }
    Ok(ctx.view(&app))
}

/// Removes an app. The person's files and the app's own settings stay on the computer.
#[tauri::command(async)]
fn app_uninstall(app: AppHandle, ctx: State<Ctx>, app_id: String) -> Result<AppsView> {
    platform::uninstall(known(&app_id)?)?;
    ctx.change_settings(|s| {
        s.held.remove(&app_id);
    })?;
    Ok(ctx.view(&app))
}

/// Keep the installed version of an app (no update offered) or stop keeping it.
#[tauri::command(async)]
fn app_hold(app: AppHandle, ctx: State<Ctx>, app_id: String, keep: bool) -> Result<AppsView> {
    let version = if app_id == LAUNCHER_ID { Some(app.package_info().version.to_string()) } else { installed(&app_id)?.version };
    let version = version.ok_or("The installed version is not known")?;
    ctx.change_settings(|s| {
        if keep {
            s.held.insert(app_id, version);
        } else {
            s.held.remove(&app_id);
        }
    })?;
    Ok(ctx.view(&app))
}

/// "Check now": one look at the list of versions. A failed check is not an error for the interface, which goes on
/// showing the last list and says why it could not be renewed.
#[tauri::command(async)]
fn updates_check(app: AppHandle, ctx: State<Ctx>) -> Result<AppsView> {
    let error = match update_check::check() {
        Ok(releases) => {
            Cache { releases }.save(&ctx.cache_file())?;
            ctx.change_settings(|s| s.last_check = update_check::now_secs())?;
            None
        }
        Err(e) => Some(e),
    };
    Ok(AppsView { error, ..ctx.view(&app) })
}

/// Called when the launcher starts, or the betas are turned on: checks only if the weekly check is on, and a week has
/// passed or the person wants the betas.
#[tauri::command(async)]
fn updates_check_if_due(app: AppHandle, ctx: State<Ctx>) -> Result<Option<AppsView>> {
    let s = ctx.settings();
    // Nothing goes online before the person has read the first-run notice.
    if !s.preferences.weekly_check || !s.preferences.update_notice_seen || !update_check::is_due(s.last_check, update_check::now_secs(), s.preferences.beta_versions) {
        return Ok(None);
    }
    updates_check(app, ctx).map(Some)
}

pub fn run() {
    let app = tauri::Builder::default()
        // Started again (also by "back to the launcher" in an app): the window already open comes to the front.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(suite_shell::init(&[]))
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data).map_err(|e| format!("Cannot create the data folder: {e}"))?;
            app.manage(Ctx { data, lock: Mutex::new(()) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_info,
            settings_load,
            settings_save,
            apps_status,
            app_launch,
            recent_files,
            app_open_recent,
            recent_show_in_folder,
            app_install,
            app_uninstall,
            app_hold,
            updates_check,
            updates_check_if_due,
        ])
        .build(tauri::generate_context!())
        .expect("error while building the Theatre Suite launcher");
    app.run(|_, _| {});
}
