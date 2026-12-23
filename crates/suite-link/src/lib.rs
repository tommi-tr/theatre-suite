//! How the apps of the suite call the launcher back ("Torna al launcher").
//!
//! The launcher is a single-instance program: starting it again does not open a second window, the
//! running one comes to the front. Apps use [`find_launcher`] and [`open_launcher`].
//!
//! The show folder is still passed (`Theatre Suite.exe --show <folder>`) because launchers up to 0.4
//! open that show; from 0.5 the launcher has no shows and simply comes to the front.

use std::path::{Path, PathBuf};
use std::process::Command;

/// The command-line flag that carries the show folder.
pub const SHOW_FLAG: &str = "--show";
/// Name of the launcher's `Uninstall` registry entry (its product name).
pub const LAUNCHER_PRODUCT: &str = "Theatre Suite";
/// Name of the launcher program on Windows.
pub const LAUNCHER_EXE: &str = "Theatre Suite.exe";

/// Where the launcher program could be, most reliable first, from what the installer
/// writes in the registry (`DisplayIcon`, `InstallLocation`) and the default per-user folder.
pub fn launcher_candidates(display_icon: Option<&str>, install_location: Option<&str>, local_app_data: Option<&Path>) -> Vec<PathBuf> {
    let clean = |s: &str| s.trim().trim_matches('"').trim_end_matches('\\').to_string();
    let mut out: Vec<PathBuf> = vec![];
    if let Some(icon) = display_icon.map(str::trim).filter(|s| !s.is_empty()) {
        // `"C:\...\Theatre Suite.exe",0`, `C:\...\Theatre Suite.exe,0` or just the path.
        let path = icon.rsplit_once(',').filter(|(_, n)| n.trim().parse::<i32>().is_ok()).map(|(p, _)| p).unwrap_or(icon);
        let path = clean(path);
        if path.to_lowercase().ends_with(".exe") {
            out.push(PathBuf::from(path));
        }
    }
    if let Some(loc) = install_location.map(clean).filter(|s| !s.is_empty()) {
        out.push(PathBuf::from(loc).join(LAUNCHER_EXE));
    }
    if let Some(local) = local_app_data {
        out.push(local.join(LAUNCHER_PRODUCT).join(LAUNCHER_EXE));
    }
    out
}

/// The installed launcher program, if there is one (Windows and macOS; elsewhere `None`).
pub fn find_launcher() -> Option<PathBuf> {
    platform::find()
}

/// Brings the launcher to the front (starting it if it is not running). `show_dir` is the show the app is in.
/// The calling app is not touched: nothing is closed.
pub fn open_launcher(show_dir: &str) -> Result<(), String> {
    let dir = show_dir.trim();
    if dir.is_empty() {
        return Err("No show folder".to_string());
    }
    let exe = find_launcher().ok_or_else(|| "The Theatre Suite launcher is not installed".to_string())?;
    spawn(&exe, dir)
}

fn spawn(exe: &Path, dir: &str) -> Result<(), String> {
    // On macOS the launcher is an app folder: `open` starts it or brings it to the front.
    if exe.extension().is_some_and(|e| e == "app") {
        let opened = Command::new("/usr/bin/open").arg(exe).status().is_ok_and(|s| s.success());
        return if opened { Ok(()) } else { Err("Cannot start the launcher".into()) };
    }
    let mut cmd = Command::new(exe);
    cmd.arg(SHOW_FLAG).arg(dir);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP: the launcher must not die with the app.
        cmd.creation_flags(0x0000_0008 | 0x0000_0200);
        // The app has the keyboard focus: let the launcher take it, or Windows would only
        // make its taskbar button flash instead of bringing the window to the front.
        platform::allow_foreground();
    }
    cmd.spawn().map(|_| ()).map_err(|e| format!("Cannot start the launcher: {e}"))
}

#[cfg(windows)]
mod platform {
    use super::*;
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

    #[link(name = "user32")]
    unsafe extern "system" {
        fn AllowSetForegroundWindow(process_id: u32) -> i32;
    }

    /// Lets any process (the launcher, already running or about to) come to the front.
    pub fn allow_foreground() {
        // ASFW_ANY = (DWORD)-1
        // SAFETY: a plain Win32 call with a value argument; it touches no memory of ours.
        unsafe {
            AllowSetForegroundWindow(u32::MAX);
        }
    }

    pub fn find() -> Option<PathBuf> {
        let key = format!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{LAUNCHER_PRODUCT}");
        let local = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
        for root in [RegKey::predef(HKEY_CURRENT_USER), RegKey::predef(HKEY_LOCAL_MACHINE)] {
            if let Ok(k) = root.open_subkey(&key) {
                let icon: Option<String> = k.get_value("DisplayIcon").ok();
                let loc: Option<String> = k.get_value("InstallLocation").ok();
                if let Some(p) = launcher_candidates(icon.as_deref(), loc.as_deref(), None).into_iter().find(|p| p.is_file()) {
                    return Some(p);
                }
            }
        }
        launcher_candidates(None, None, local.as_deref()).into_iter().find(|p| p.is_file())
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use super::*;

    /// `Theatre Suite.app` in Applications, the common one or the personal one.
    pub fn find() -> Option<PathBuf> {
        let personal = std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Applications"));
        [Some(PathBuf::from("/Applications")), personal].into_iter().flatten().map(|f| f.join(format!("{LAUNCHER_PRODUCT}.app"))).find(|p| p.is_dir())
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod platform {
    use super::*;

    /// Elsewhere there is no launcher to look for.
    pub fn find() -> Option<PathBuf> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn candidates_prefer_the_registry_icon_then_location_then_default_folder() {
        let local = PathBuf::from(r"C:\Users\x\AppData\Local");
        let c = launcher_candidates(Some(r#""C:\Programs\Theatre Suite\Theatre Suite.exe",0"#), Some(r"C:\Programs\Theatre Suite\"), Some(&local));
        assert_eq!(c[0], PathBuf::from(r"C:\Programs\Theatre Suite\Theatre Suite.exe"));
        assert_eq!(c[1], PathBuf::from(r"C:\Programs\Theatre Suite").join(LAUNCHER_EXE)); // joined with the separator of the system running the test
        assert_eq!(c[2], local.join("Theatre Suite").join(LAUNCHER_EXE));
        assert_eq!(c.len(), 3);
    }

    #[test]
    fn an_icon_that_is_not_a_program_is_ignored() {
        let c = launcher_candidates(Some(r"C:\x\icon.ico"), None, None);
        assert!(c.is_empty());
    }

    #[test]
    fn open_needs_a_folder_and_an_installed_launcher() {
        assert!(open_launcher("  ").is_err());
        if !cfg!(windows) {
            assert!(open_launcher("/some/show").unwrap_err().contains("not installed"));
        }
    }

    #[test]
    fn spawning_a_missing_program_is_an_error_not_a_panic() {
        let d = tempfile::tempdir().unwrap();
        assert!(spawn(&d.path().join("nope.exe"), "/x").is_err());
    }
}
