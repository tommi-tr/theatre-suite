//! Windows: every app has its own per-user NSIS installer (made by Tauri). It writes the usual "Uninstall" entry in the
//! registry (`DisplayVersion`, `InstallLocation`) and leaves `uninstall.exe` next to the program.

use super::Installed;
use crate::Result;
use crate::apps::KnownApp;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};
use winreg::RegKey;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

pub const CAN_INSTALL: bool = true;

/// Arguments of the installer to update the launcher itself: `/P` shows only a small progress window (no questions),
/// `/UPDATE` keeps shortcuts and settings as they are, `/R` starts the launcher again at the end.
const SELF_UPDATE_ARGS: [&str; 3] = ["/P", "/UPDATE", "/R"];

/// How long the uninstaller may take. It is a few MB of files: normally a couple of seconds.
const UNINSTALL_TIMEOUT: Duration = Duration::from_secs(60);

pub fn find(app: &KnownApp) -> Option<Installed> {
    let exe = format!("{}.exe", app.name);
    let key = format!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{}", app.name);
    for root in [RegKey::predef(HKEY_CURRENT_USER), RegKey::predef(HKEY_LOCAL_MACHINE)] {
        let Ok(k) = root.open_subkey(&key) else { continue };
        let Ok(location) = k.get_value::<String, _>("InstallLocation") else { continue };
        let program = PathBuf::from(location.trim_matches('"').trim_end_matches('\\')).join(&exe);
        if program.is_file() {
            return Some(Installed { program, version: k.get_value("DisplayVersion").ok() });
        }
    }
    // Default per-user folder of the installer.
    let program = PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join(app.name).join(exe);
    program.is_file().then_some(Installed { program, version: None })
}

pub fn start(program: &Path) -> Result<()> {
    Command::new(program).spawn().map(|_| ()).map_err(|_| "The app could not be started".into())
}

/// Opens a document with an app. If the app is already open, its window receives the file.
pub fn open_file(program: &Path, file: &Path) -> Result<()> {
    Command::new(program).arg(file).spawn().map(|_| ()).map_err(|_| "The app could not be started".into())
}

pub fn show_in_folder(file: &Path) -> Result<()> {
    // Explorer reads its own command line: the quotes must be around the path only.
    Command::new("explorer").raw_arg(format!("/select,\"{}\"", file.display())).spawn().map(|_| ()).map_err(|_| "The folder could not be opened".into())
}

/// `/S`: no questions, for this user only. Over an installed copy also `/UPDATE`, or a silent installer creates the
/// desktop shortcut again: the shortcuts already there stay, no new one appears.
fn install_args(update: bool) -> &'static [&'static str] {
    if update { &["/S", "/UPDATE"] } else { &["/S"] }
}

pub fn install(app: &KnownApp, package: &Path) -> Result<()> {
    let status = Command::new(package).args(install_args(find(app).is_some())).status().map_err(|_| "The installer could not be started")?;
    if status.success() { Ok(()) } else { Err("The installer stopped before the end: close the app and try again".into()) }
}

pub fn update_launcher(package: &Path) -> Result<()> {
    Command::new(package).args(SELF_UPDATE_ARGS).spawn().map(|_| ()).map_err(|_| "The installer could not be started".into())
}

/// Runs the app's own uninstaller silently. Without `/DELETEAPPDATA` it leaves settings and data where they are.
pub fn uninstall(app: &KnownApp) -> Result<()> {
    let installed = find(app).ok_or("The app is not installed any more")?;
    let uninstaller = installed.program.with_file_name("uninstall.exe");
    if !uninstaller.is_file() {
        return Err("This app cannot be removed from here: use the Windows settings".into());
    }
    Command::new(uninstaller).arg("/S").status().map_err(|_| "The app could not be removed")?;
    // The uninstaller goes on from a temporary copy of itself, so its end is seen from the program disappearing.
    let start = Instant::now();
    while find(app).is_some() {
        if start.elapsed() > UNINSTALL_TIMEOUT {
            return Err("The app could not be removed".into());
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_first_installation_creates_shortcuts() {
        assert_eq!(install_args(false), ["/S"]);
        assert_eq!(install_args(true), ["/S", "/UPDATE"]);
    }

    #[test]
    fn the_launcher_updates_itself_with_a_progress_window_and_restarts() {
        // Without /R the person would have to find and start the launcher again.
        assert!(SELF_UPDATE_ARGS.contains(&"/R"));
        assert!(SELF_UPDATE_ARGS.contains(&"/UPDATE"));
        // Never fully silent: a progress window is shown while the launcher is replaced.
        assert!(!SELF_UPDATE_ARGS.contains(&"/S"));
    }
}
