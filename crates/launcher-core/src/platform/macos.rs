//! macOS: an app is a folder, `<name>.app`, in Applications. The launcher downloads it as `.app.tar.gz`, checks it and
//! puts it there. No administrator password: when `/Applications` cannot be written, the personal `~/Applications` is used.
//!
//! An app that is open is never replaced or removed: the person closes it first, so nothing unsaved is lost.

use super::Installed;
use crate::Result;
use crate::apps::{KnownApp, LAUNCHER_ID, LAUNCHER_NAME};
use objc2_app_kit::NSRunningApplication;
use objc2_foundation::{NSFileManager, NSString, NSURL};
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub const CAN_INSTALL: bool = true;

const LSREGISTER: &str = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
const CANNOT_WRITE: &str = "macOS did not allow changing the Applications folder: allow Theatre Suite in System Settings, Privacy & Security, App Management";

fn identifier(id: &str) -> String {
    format!("it.theatresuite.{id}")
}

/// The folders of the apps, the preferred one first.
fn folders() -> Vec<PathBuf> {
    let mut out = vec![PathBuf::from("/Applications")];
    out.extend(std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Applications")));
    out
}

/// (identifier, version) of an app, from its Info.plist.
fn read_info(bundle: &Path) -> Option<(String, String)> {
    let info = plist::Value::from_file(bundle.join("Contents/Info.plist")).ok()?;
    let text = |key: &str| info.as_dictionary()?.get(key)?.as_string().map(String::from);
    Some((text("CFBundleIdentifier")?, text("CFBundleShortVersionString")?))
}

fn find_in(folders: &[PathBuf], app: &KnownApp) -> Option<Installed> {
    folders.iter().map(|f| f.join(format!("{}.app", app.name))).find_map(|bundle| {
        let (id, version) = read_info(&bundle)?;
        (id == identifier(app.id)).then_some(Installed { program: bundle, version: Some(version) })
    })
}

pub fn find(app: &KnownApp) -> Option<Installed> {
    find_in(&folders(), app)
}

/// Runs a tool of macOS and waits for it.
fn tool(program: &str, args: &[&OsStr]) -> bool {
    Command::new(program).args(args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success())
}

pub fn start(program: &Path) -> Result<()> {
    if tool("/usr/bin/open", &[program.as_os_str()]) { Ok(()) } else { Err("The app could not be started".into()) }
}

/// Opens a document with an app, also when it is already open.
pub fn open_file(program: &Path, file: &Path) -> Result<()> {
    if tool("/usr/bin/open", &["-a".as_ref(), program.as_os_str(), file.as_os_str()]) { Ok(()) } else { Err("The app could not be started".into()) }
}

pub fn show_in_folder(program: &Path) -> Result<()> {
    if tool("/usr/bin/open", &["-R".as_ref(), program.as_os_str()]) { Ok(()) } else { Err("The folder could not be opened".into()) }
}

fn is_running(id: &str) -> bool {
    !NSRunningApplication::runningApplicationsWithBundleIdentifier(&NSString::from_str(&identifier(id))).is_empty()
}

/// A hidden folder next to the apps, on the same disk so that moving is instant. Removed at the end, whatever happens.
struct Workshop(PathBuf);

impl Workshop {
    fn open(folder: &Path) -> std::io::Result<Self> {
        std::fs::create_dir_all(folder)?;
        let dir = folder.join(format!(".theatre-suite-{}", std::process::id()));
        // What an interrupted installation left behind (same name = same process number, long gone).
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir(&dir)?;
        Ok(Workshop(dir))
    }
}

impl Drop for Workshop {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Unpacks the downloaded app (its fingerprint is already checked) and makes sure it is the right one and whole.
fn unpack(package: &Path, into: &Path, id: &str, name: &str) -> Result<PathBuf> {
    let damaged = || "The downloaded file is damaged (check failed): try again".to_string();
    if !tool("/usr/bin/tar", &["-xzf".as_ref(), package.as_os_str(), "-C".as_ref(), into.as_os_str()]) {
        return Err(damaged());
    }
    let bundle = into.join(format!("{name}.app"));
    let right = read_info(&bundle).is_some_and(|(found, _)| found == identifier(id));
    let whole = tool("/usr/bin/codesign", &["--verify".as_ref(), "--deep".as_ref(), "--strict".as_ref(), bundle.as_os_str()]);
    if right && whole { Ok(bundle) } else { Err(damaged()) }
}

/// Puts the new app in `folder`. The old copy is moved aside first and comes back if anything goes wrong.
fn put(folder: &Path, package: &Path, id: &str, name: &str) -> Result<PathBuf> {
    let workshop = Workshop::open(folder).map_err(|_| CANNOT_WRITE)?;
    let fresh = unpack(package, &workshop.0, id, name)?;
    let place = folder.join(format!("{name}.app"));
    let old = workshop.0.join("old.app");
    let had_one = place.exists();
    if had_one {
        std::fs::rename(&place, &old).map_err(|_| CANNOT_WRITE)?;
    }
    if std::fs::rename(&fresh, &place).is_err() {
        if had_one {
            let _ = std::fs::rename(&old, &place);
        }
        return Err(CANNOT_WRITE.into());
    }
    // The Finder learns at once which files the app opens.
    tool(LSREGISTER, &["-f".as_ref(), place.as_os_str()]);
    Ok(place)
}

fn install_in(folders: &[PathBuf], app: &KnownApp, package: &Path) -> Result<PathBuf> {
    // An installed app stays where the person keeps it.
    if let Some(folder) = find_in(folders, app).and_then(|i| i.program.parent().map(Path::to_path_buf)) {
        return put(&folder, package, app.id, app.name);
    }
    let mut result = Err(CANNOT_WRITE.to_string());
    for folder in folders {
        result = put(folder, package, app.id, app.name);
        if result.as_ref().err().is_none_or(|e| e != CANNOT_WRITE) {
            break;
        }
    }
    result
}

pub fn install(app: &KnownApp, package: &Path) -> Result<()> {
    if is_running(app.id) {
        return Err("The app is open: close it and try again".into());
    }
    install_in(&folders(), app, package).map(|_| ())
}

/// The `.app` this program runs from.
fn own_bundle(program: &Path) -> Result<PathBuf> {
    let bundle = program.ancestors().find(|p| p.extension().is_some_and(|e| e == "app")).ok_or("The launcher cannot update itself from here")?;
    // Opened from the disk image or from Downloads, macOS runs a hidden read-only copy.
    if bundle.starts_with("/Volumes") || bundle.components().any(|c| c.as_os_str() == "AppTranslocation") {
        return Err("Drag Theatre Suite to the Applications folder, open it from there and try again".into());
    }
    Ok(bundle.to_path_buf())
}

pub fn update_launcher(package: &Path) -> Result<()> {
    let program = std::env::current_exe().map_err(|_| "The launcher cannot update itself from here")?;
    let bundle = own_bundle(&program)?;
    let folder = bundle.parent().ok_or("The launcher cannot update itself from here")?;
    // The running program goes on from the old copy until it closes.
    let place = put(folder, package, LAUNCHER_ID, LAUNCHER_NAME)?;
    // Opens the new one when this process has ended (20 seconds at most).
    let wait = r#"i=0; while kill -0 "$1" 2>/dev/null && [ $i -lt 100 ]; do sleep 0.2; i=$((i+1)); done; exec /usr/bin/open "$2""#;
    Command::new("/bin/sh")
        .args(["-c", wait, "sh"])
        .arg(std::process::id().to_string())
        .arg(place)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| ())
        .map_err(|_| "The update is ready: close the launcher and open it again".into())
}

/// To the Trash, where it can be taken back from.
pub fn uninstall(app: &KnownApp) -> Result<()> {
    let installed = find(app).ok_or("The app is not installed any more")?;
    if is_running(app.id) {
        return Err("The app is open: close it and try again".into());
    }
    let url = NSURL::fileURLWithPath(&NSString::from_str(&installed.program.to_string_lossy()));
    NSFileManager::defaultManager().trashItemAtURL_resultingItemURL_error(&url, None).map_err(|_| CANNOT_WRITE.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    const APP: KnownApp = KnownApp { id: "bardo", name: "Bardo", extension: "bardo" };

    /// A tiny signed app, packed as the releases are.
    fn package(dir: &Path, id: &str, version: &str) -> PathBuf {
        let made = dir.join(format!("made-{id}-{version}"));
        let bundle = made.join("Bardo.app");
        std::fs::create_dir_all(bundle.join("Contents/MacOS")).unwrap();
        std::fs::copy("/usr/bin/true", bundle.join("Contents/MacOS/bardo")).unwrap();
        let info = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>it.theatresuite.{id}</string><key>CFBundleShortVersionString</key><string>{version}</string><key>CFBundleExecutable</key><string>bardo</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>"#
        );
        std::fs::write(bundle.join("Contents/Info.plist"), info).unwrap();
        assert!(tool("/usr/bin/codesign", &["--force".as_ref(), "--sign".as_ref(), "-".as_ref(), bundle.as_os_str()]));
        let archive = dir.join(format!("{id}-{version}.app.tar.gz"));
        assert!(tool("/usr/bin/tar", &["-czf".as_ref(), archive.as_os_str(), "-C".as_ref(), made.as_os_str(), "Bardo.app".as_ref()]));
        archive
    }

    fn left_in(folder: &Path) -> Vec<String> {
        std::fs::read_dir(folder).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect()
    }

    #[test]
    fn an_app_is_installed_updated_and_taken_back_to_an_old_version() {
        let d = tempfile::tempdir().unwrap();
        let folders = [d.path().join("Applications")];
        assert!(find_in(&folders, &APP).is_none());
        for version in ["0.3.0", "0.4.0", "0.3.0"] {
            let place = install_in(&folders, &APP, &package(d.path(), "bardo", version)).unwrap();
            assert_eq!(find_in(&folders, &APP), Some(Installed { program: place, version: Some(version.into()) }));
            assert_eq!(left_in(&folders[0]), ["Bardo.app"], "nothing else is left behind");
            std::fs::remove_dir_all(d.path().join(format!("made-bardo-{version}"))).unwrap();
        }
    }

    #[test]
    fn a_wrong_or_damaged_app_leaves_the_installed_one_alone() {
        let d = tempfile::tempdir().unwrap();
        let folders = [d.path().join("Applications")];
        install_in(&folders, &APP, &package(d.path(), "bardo", "0.3.0")).unwrap();
        let broken = d.path().join("broken.app.tar.gz");
        std::fs::write(&broken, "not an archive").unwrap();
        for bad in [package(d.path(), "cue", "9.0.0"), broken] {
            assert!(install_in(&folders, &APP, &bad).unwrap_err().contains("damaged"));
            assert_eq!(find_in(&folders, &APP).unwrap().version.as_deref(), Some("0.3.0"));
            assert_eq!(left_in(&folders[0]), ["Bardo.app"]);
        }
    }

    #[test]
    fn without_permission_the_personal_folder_is_used() {
        let d = tempfile::tempdir().unwrap();
        // `/System` can never be written.
        let folders = [PathBuf::from("/System/Applications"), d.path().join("Applications")];
        let place = install_in(&folders, &APP, &package(d.path(), "bardo", "0.3.0")).unwrap();
        assert!(place.starts_with(d.path()));
    }

    #[test]
    fn the_launcher_updates_itself_only_from_a_real_folder() {
        let ok = own_bundle(Path::new("/Applications/Theatre Suite.app/Contents/MacOS/launcher")).unwrap();
        assert_eq!(ok, Path::new("/Applications/Theatre Suite.app"));
        for p in ["/Volumes/Theatre Suite/Theatre Suite.app/Contents/MacOS/launcher", "/private/var/folders/x/AppTranslocation/1/d/Theatre Suite.app/Contents/MacOS/launcher", "/tmp/launcher"] {
            assert!(own_bundle(Path::new(p)).is_err(), "{p}");
        }
    }

    #[test]
    fn nothing_of_ours_is_running_here() {
        assert!(!is_running("no-such-app"));
    }
}
