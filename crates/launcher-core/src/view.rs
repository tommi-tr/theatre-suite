//! What the interface shows: every app with its installed version, its state and all its versions.

use crate::apps::{KNOWN_APPS, KnownApp, LAUNCHER_ID, LAUNCHER_NAME};
use crate::install;
use crate::platform::Installed;
use crate::settings::Settings;
use crate::update_check::Cache;
use crate::versions::{Release, Status, status};
use serde::Serialize;
use std::path::Path;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct VersionView {
    pub version: String,
    pub published: String,
    pub notes: String,
    /// There is a verified installer for this computer.
    pub installable: bool,
    /// Its installer is already on this computer (it works without internet).
    pub kept: bool,
    /// A version to try, not yet for everybody.
    pub beta: bool,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppStatus {
    pub id: String,
    pub name: String,
    pub installed: bool,
    /// Installed version; `None` also when it cannot be read.
    pub version: Option<String>,
    pub status: Status,
    /// Every published version, newest first.
    pub versions: Vec<VersionView>,
    /// The person keeps the installed version.
    pub held: bool,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppsView {
    pub apps: Vec<AppStatus>,
    pub launcher: AppStatus,
    /// Seconds since 1970 of the last successful check (0 = never).
    pub checked_at: u64,
    /// Why the check just made failed (a code of `net::codes`).
    pub error: Option<String>,
}

/// `installed`: None = not installed, Some(None) = installed, version unknown.
fn app_status(data: &Path, settings: &Settings, cache: &Cache, id: &str, name: &str, installed: Option<Option<String>>) -> AppStatus {
    let version = installed.clone().flatten();
    // Betas only for who asked for them; the installed one is always in the list, so its card can say what it is.
    let shown = |r: &&Release| !r.beta || settings.preferences.beta_versions || version.as_ref() == Some(&r.version);
    let releases: Vec<&Release> = cache.releases.get(id).into_iter().flatten().filter(shown).collect();
    // Installing another version by hand ends the choice of keeping the old one.
    let held = version.is_some() && settings.held.get(id) == version.as_ref();
    let latest = releases.iter().find(|r| r.installer.is_some()).map(|r| r.version.as_str());
    AppStatus {
        id: id.into(),
        name: name.into(),
        status: status(installed.as_ref().map(|v| v.as_deref().unwrap_or("")), latest, held),
        installed: installed.is_some(),
        version,
        versions: releases
            .iter()
            .map(|r| VersionView {
                version: r.version.clone(),
                published: r.published.clone(),
                notes: r.notes.clone(),
                installable: r.installer.is_some(),
                kept: r.installer.as_ref().is_some_and(|i| install::is_kept(data, id, &r.version, i)),
                beta: r.beta,
            })
            .collect(),
        held,
    }
}

pub fn build(data: &Path, settings: &Settings, cache: &Cache, launcher_version: &str, find: impl Fn(&KnownApp) -> Option<Installed>) -> AppsView {
    AppsView {
        apps: KNOWN_APPS.iter().map(|a| app_status(data, settings, cache, a.id, a.name, find(a).map(|i| i.version))).collect(),
        launcher: app_status(data, settings, cache, LAUNCHER_ID, LAUNCHER_NAME, Some(Some(launcher_version.into()))),
        checked_at: settings.last_check,
        error: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::versions::Installer;

    fn release(version: &str, installable: bool) -> Release {
        let installer = Installer { url: String::new(), name: format!("{version}.exe"), size: 3, sha256: None };
        Release { version: version.into(), notes: String::new(), published: String::new(), installer: installable.then_some(installer), beta: false }
    }

    #[test]
    fn betas_only_for_who_wants_them() {
        let d = tempfile::tempdir().unwrap();
        let mut cache = Cache::default();
        cache.releases.insert("cue".into(), vec![Release { beta: true, ..release("0.9.0", true) }, release("0.8.0", true)]);
        let mut settings = Settings::default();
        let cue = |s: &Settings, v: &str| {
            let find = |a: &KnownApp| (a.id == "cue").then(|| Installed { program: "x".into(), version: Some(v.into()) });
            build(d.path(), s, &cache, "0.6.0", find).apps.into_iter().find(|a| a.id == "cue").unwrap()
        };
        assert_eq!(cue(&settings, "0.8.0").status, Status::UpToDate);
        assert_eq!(cue(&settings, "0.8.0").versions.len(), 1);
        // Already installed: it stays in the list, with its mark.
        assert_eq!(cue(&settings, "0.9.0").status, Status::UpToDate);
        assert!(cue(&settings, "0.9.0").versions[0].beta);
        settings.preferences.beta_versions = true;
        assert_eq!(cue(&settings, "0.8.0").status, Status::Available { latest: "0.9.0".into() });
        assert_eq!(cue(&settings, "0.8.0").versions.iter().map(|v| v.beta).collect::<Vec<_>>(), [true, false]);
    }

    #[test]
    fn every_app_with_its_state() {
        let d = tempfile::tempdir().unwrap();
        let kept = d.path().join("installers/bardo/0.2.0");
        std::fs::create_dir_all(&kept).unwrap();
        std::fs::write(kept.join("0.2.0.exe"), "abc").unwrap();
        let mut cache = Cache::default();
        // 0.4.0 has nothing for this computer: it is not proposed.
        cache.releases.insert("bardo".into(), vec![release("0.4.0", false), release("0.3.0", true), release("0.2.0", true)]);
        cache.releases.insert("cue".into(), vec![release("0.6.0", true)]);
        cache.releases.insert("launcher".into(), vec![release("0.6.0", true)]);
        let mut settings = Settings::default();
        let find = |a: &KnownApp| match a.id {
            "bardo" => Some(Installed { program: "x".into(), version: Some("0.2.0".into()) }),
            "granvelo" => Some(Installed { program: "x".into(), version: None }),
            _ => None,
        };
        let get = |s: &Settings, id: &str| build(d.path(), s, &cache, "0.5.0", find).apps.into_iter().find(|a| a.id == id).unwrap();
        let bardo = get(&settings, "bardo");
        assert_eq!(bardo.status, Status::Available { latest: "0.3.0".into() });
        assert_eq!(bardo.versions.iter().map(|v| (v.installable, v.kept)).collect::<Vec<_>>(), [(false, false), (true, false), (true, true)]);
        assert_eq!(get(&settings, "cue").status, Status::NotInstalled);
        assert_eq!(get(&settings, "granvelo").status, Status::Unknown);
        assert_eq!(build(d.path(), &settings, &cache, "0.5.0", find).launcher.status, Status::Available { latest: "0.6.0".into() });

        settings.held.insert("bardo".into(), "0.2.0".into());
        assert!(get(&settings, "bardo").held);
        assert_eq!(get(&settings, "bardo").status, Status::Held { latest: "0.3.0".into() });
        // Kept on a version that is not the installed one any more: the choice no longer counts.
        settings.held.insert("bardo".into(), "0.1.0".into());
        assert!(!get(&settings, "bardo").held);
    }
}
