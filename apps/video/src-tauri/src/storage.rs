//! Files on disk: settings, autosave, crash detection, the `.tvideo` show files and their versions.
//!
//! Rules (see 03_sicurezza_installazione.md):
//! - Video writes only inside its own data folder and where the user saves.
//! - Every write is atomic (temporary file + rename) so a crash never leaves a half-written file.
//! - A damaged file never crashes the app: it is set aside or reported.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use projection::tvideo;

/// Settings, autosave and the launcher's index file stay far below this.
const MAX_TEXT_BYTES: u64 = 64 * 1024 * 1024;

pub fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| format!("Cannot create the data folder: {e}"))?;
    Ok(dir)
}

fn sub_dir(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let dir = data_dir(app)?.join(name);
    fs::create_dir_all(&dir).map_err(|e| format!("Cannot create folder {name}: {e}"))?;
    Ok(dir)
}

/// Writes `bytes` to `path` atomically: temp file in the same folder, flush, rename.
pub fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path.parent().ok_or("Invalid path")?;
    if !parent.as_os_str().is_empty() {
        fs::create_dir_all(parent).map_err(|e| format!("Cannot create folder: {e}"))?;
    }
    let lock = tvideo::path_lock(path);
    let _guard = lock.lock().unwrap_or_else(|e| e.into_inner());
    let tmp = tvideo::tmp_path(path);
    {
        let mut f = fs::File::create(&tmp).map_err(|e| format!("Cannot write {}: {e}", path.display()))?;
        f.write_all(bytes).map_err(|e| format!("Cannot write {}: {e}", path.display()))?;
        f.sync_all().map_err(|e| format!("Cannot write {}: {e}", path.display()))?;
    }
    tvideo::rename_retry(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Cannot save {}: {e}", path.display())
    })
}

fn read_limited(path: &Path) -> Result<String, String> {
    let meta = fs::metadata(path).map_err(|e| format!("Cannot open {}: {e}", path.display()))?;
    if meta.len() > MAX_TEXT_BYTES {
        return Err(format!("{} is too large", path.display()));
    }
    let bytes = fs::read(path).map_err(|e| format!("Cannot read {}: {e}", path.display()))?;
    String::from_utf8(bytes).map_err(|_| format!("{} is not a text file", path.display()))
}

/// Moves a damaged file aside (keeps it for inspection) instead of deleting it.
fn quarantine(path: &Path) {
    let mut target = path.to_path_buf();
    target.set_extension("damaged.json");
    let _ = fs::rename(path, target);
}

// ---------------- Settings ----------------

#[tauri::command(async)]
pub fn settings_load(app: AppHandle) -> Result<serde_json::Value, String> {
    let path = data_dir(&app)?.join("settings.json");
    if !path.exists() {
        return Ok(serde_json::json!({}));
    }
    match read_limited(&path).and_then(|s| serde_json::from_str::<serde_json::Value>(&s).map_err(|e| e.to_string())) {
        Ok(v) if v.is_object() => Ok(v),
        _ => {
            quarantine(&path);
            Ok(serde_json::json!({}))
        }
    }
}

#[tauri::command(async)]
pub fn settings_save(app: AppHandle, settings: serde_json::Value) -> Result<(), String> {
    let path = data_dir(&app)?.join("settings.json");
    let text = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    atomic_write(&path, text.as_bytes())
}

// ---------------- Session, autosave, crash recovery ----------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStart {
    /// The previous session did not end normally.
    pub crashed: bool,
    /// Last autosaved state, if any (JSON text written by the interface).
    pub autosave: Option<String>,
    /// File passed on the command line (double click on a .tvideo file).
    pub open_file: Option<String>,
}

fn lock_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("session.lock"))
}

#[tauri::command(async)]
pub fn session_start(app: AppHandle) -> Result<SessionStart, String> {
    let lock = lock_path(&app)?;
    let crashed = lock.exists();
    let auto = sub_dir(&app, "autosave")?.join("session.json");
    let autosave = if auto.exists() {
        match read_limited(&auto) {
            Ok(s) if serde_json::from_str::<serde_json::Value>(&s).is_ok() => Some(s),
            _ => {
                quarantine(&auto);
                None
            }
        }
    } else {
        None
    };
    atomic_write(&lock, std::process::id().to_string().as_bytes())?;
    Ok(SessionStart { crashed, autosave, open_file: suite_shell::startup_file(&app) })
}

/// Called on a clean exit: removes the crash marker.
pub fn session_end(app: &AppHandle) {
    if let Ok(lock) = lock_path(app) {
        let _ = fs::remove_file(lock);
    }
}

#[tauri::command(async)]
pub fn autosave_write(app: AppHandle, json: String) -> Result<(), String> {
    let path = sub_dir(&app, "autosave")?.join("session.json");
    atomic_write(&path, json.as_bytes())
}

/// Removes the autosave and the parts staged for it (after a clean exit, a save-less close, or when
/// the user did not need the recovery).
#[tauri::command(async)]
pub fn autosave_clear(app: AppHandle) -> Result<(), String> {
    let path = sub_dir(&app, "autosave")?.join("session.json");
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    let parts = staging_dir(&app)?;
    if parts.exists() {
        let _ = fs::remove_dir_all(parts);
    }
    Ok(())
}

// ---------------- Pending parts (staged in the autosave folder until the next save) ----------------

pub fn staging_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("autosave").join("parts"))
}

fn staged_path(app: &AppHandle, path: &str) -> Result<PathBuf, String> {
    let dir = staging_dir(app)?;
    let p = PathBuf::from(path);
    if !tvideo::is_staged(&dir, &p) {
        return Err(format!("io: {path} is not a pending part"));
    }
    Ok(p)
}

/// Copies a file chosen by the user (a new script PDF) into the staging folder: from now on it
/// survives a crash, and the next save copies it into the `.tvideo` with `fromPath`.
#[tauri::command(async)]
pub fn part_stage(app: AppHandle, from: String, name: String) -> Result<tvideo::Staged, String> {
    Ok(tvideo::stage_copy(Path::new(&from), &staging_dir(&app)?, &name)?)
}

/// Like `part_stage`, for bytes made by the interface (a thumbnail, a slide rendered from a PDF): the raw request
/// body is the file, the header `name` is the part name.
#[tauri::command(async)]
pub fn part_stage_bytes(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<tvideo::Staged, String> {
    let name = request.headers().get("name").and_then(|v| v.to_str().ok()).ok_or("io: missing part name")?.to_string();
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("io: expected raw bytes".into());
    };
    let dir = staging_dir(&app)?;
    fs::create_dir_all(&dir).map_err(|e| format!("io: Cannot create {}: {e}", dir.display()))?;
    let tmp = dir.join(format!("{}.incoming", &tvideo::new_id()[..16]));
    fs::write(&tmp, bytes).map_err(|e| format!("io: Cannot write {}: {e}", tmp.display()))?;
    let r = tvideo::stage_copy(&tmp, &dir, &name);
    let _ = fs::remove_file(&tmp);
    Ok(r?)
}

/// Removes staged parts that are no longer needed (after they were saved into the file).
#[tauri::command(async)]
pub fn staged_drop(app: AppHandle, paths: Vec<String>) {
    for p in paths {
        if let Ok(p) = staged_path(&app, &p) {
            let _ = fs::remove_file(p);
        }
    }
}

// ---------------- Other files ----------------

/// Reads a text file (the launcher's `progetto.theatre` next to the show file).
#[tauri::command(async)]
pub fn file_read_text(path: String) -> Result<String, String> {
    read_limited(Path::new(&path))
}

/// The bytes of a file the user chose (an image, a PDF of slides), up to 512 MB, as a binary response.
#[tauri::command(async)]
pub fn file_read_bytes(path: String) -> Result<tauri::ipc::Response, String> {
    let meta = fs::metadata(&path).map_err(|e| projection::files::io_error(&path, e))?;
    if !meta.is_file() || meta.len() > 512 * 1024 * 1024 {
        return Err(format!("too-big: {path}"));
    }
    Ok(tauri::ipc::Response::new(fs::read(&path).map_err(|e| projection::files::io_error(&path, e))?))
}

#[tauri::command]
pub fn path_exists(path: String) -> bool {
    !path.is_empty() && Path::new(&path).is_file()
}

/// Opens the file manager with the file selected.
#[tauri::command]
pub fn reveal_in_folder(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err("The file does not exist".into());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("explorer")
            .arg(format!("/select,{}", p.display()))
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open").arg("-R").arg(p).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        let dir = p.parent().unwrap_or(p);
        std::process::Command::new("xdg-open").arg(dir).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ---------------- Show files (.tvideo) ----------------
// Async commands: they run off the main thread, so a big save never freezes the window.

fn show_path(path: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(path);
    if !tvideo::has_ext(&p) {
        return Err("not-show: The file name does not end with .tvideo".into());
    }
    Ok(p)
}

#[tauri::command(async)]
pub fn show_new(path: String, title: String) -> Result<tvideo::Opened, String> {
    Ok(tvideo::new_file(&show_path(&path)?, &title)?)
}

#[tauri::command(async)]
pub fn show_save(
    path: String,
    source_path: Option<String>,
    show_json: Option<String>,
    add_parts: Option<Vec<tvideo::AddPart>>,
    remove_parts: Option<Vec<String>>,
) -> Result<tvideo::Saved, String> {
    let target = show_path(&path)?;
    let source = source_path.filter(|s| !s.is_empty()).map(PathBuf::from);
    Ok(tvideo::save(
        &target,
        source.as_deref(),
        show_json.as_deref(),
        add_parts.as_deref().unwrap_or(&[]),
        remove_parts.as_deref().unwrap_or(&[]),
    )?)
}

// ---------------- Versions (`Serata.tvideo` → `Serata.versions/`) ----------------

#[tauri::command(async)]
pub fn versions_list(path: String) -> Result<Vec<tvideo::VersionEntry>, String> {
    Ok(tvideo::list_versions(&tvideo::versions_dir_of(&show_path(&path)?)))
}

/// Keeps the file as it is on disk now as a version; returns the path of the copy.
#[tauri::command(async)]
pub fn version_save(path: String, name: String, kind: String, note: String) -> Result<String, String> {
    Ok(tvideo::save_version(&show_path(&path)?, &name, &kind, &note)?.to_string_lossy().to_string())
}

#[tauri::command(async)]
pub fn version_restore(path: String, version: String) -> Result<tvideo::Saved, String> {
    Ok(tvideo::restore_version(&show_path(&path)?, Path::new(&version))?)
}

#[tauri::command(async)]
pub fn version_delete(path: String) -> Result<(), String> {
    Ok(tvideo::delete_version(Path::new(&path))?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_write_replaces_content() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("settings.json");
        atomic_write(&file, b"one").unwrap();
        atomic_write(&file, b"two").unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "two");
        let left: Vec<_> = fs::read_dir(dir.path()).unwrap().filter_map(|e| e.ok()).filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).collect();
        assert!(left.is_empty());
    }
}
