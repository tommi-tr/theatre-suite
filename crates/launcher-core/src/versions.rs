//! Published versions of the apps, and what they mean for the installed one. Pure logic, no network.

use semver::Version;
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::collections::HashMap;

/// The file that installs a version on this computer (already chosen for its system).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Installer {
    pub url: String,
    /// File name, e.g. `Diaframma_0.2.0_x64-setup.exe`.
    pub name: String,
    pub size: u64,
    /// SHA-256 in hex: the download is checked against it. Without it nothing is installed.
    #[serde(default)]
    pub sha256: Option<String>,
}

/// One published version of an app.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Release {
    pub version: String,
    #[serde(default)]
    pub notes: String,
    /// ISO date of publication ("" when unknown).
    #[serde(default)]
    pub published: String,
    /// `None`: this version exists but cannot be installed on this computer.
    #[serde(default)]
    pub installer: Option<Installer>,
    /// A version to try, published before the one for everybody. It has a plain number too, and becomes a normal
    /// version (same files) when it has been tried.
    #[serde(default)]
    pub beta: bool,
}

/// App id → its versions, newest first.
pub type Releases = HashMap<String, Vec<Release>>;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum Status {
    NotInstalled,
    UpToDate,
    Available {
        latest: String,
    },
    /// A newer version exists but the person chose to keep the installed one.
    Held {
        latest: String,
    },
    /// We could not tell (no list of versions yet, or a version we cannot read).
    Unknown,
}

fn parse(s: &str) -> Option<Version> {
    let t = s.trim().trim_start_matches(['v', 'V']);
    // "1.0" → "1.0.0"
    Version::parse(t).ok().or_else(|| (t.split('.').count() == 2).then(|| Version::parse(&format!("{t}.0")).ok()).flatten())
}

/// A version the launcher accepts from a list: `1.2.3`, without pre-releases.
pub fn is_release_version(s: &str) -> bool {
    s.len() <= 32 && Version::parse(s).is_ok_and(|v| v.pre.is_empty() && v.build.is_empty())
}

pub fn compare(a: &str, b: &str) -> Option<Ordering> {
    Some(parse(a)?.cmp(&parse(b)?))
}

/// Newest first, without repeated versions.
pub fn sort_releases(list: &mut Vec<Release>) {
    list.sort_by(|a, b| compare(&b.version, &a.version).unwrap_or(Ordering::Equal));
    list.dedup_by(|a, b| compare(&a.version, &b.version) == Some(Ordering::Equal));
}

/// `installed`: None = not installed, Some("") = installed, version unknown. `latest` is the newest version that can be
/// installed here; `held` = the person keeps the installed one.
pub fn status(installed: Option<&str>, latest: Option<&str>, held: bool) -> Status {
    let Some(inst) = installed else {
        return Status::NotInstalled;
    };
    let Some(latest) = latest else {
        return Status::Unknown;
    };
    match compare(inst, latest) {
        Some(Ordering::Less) if held => Status::Held { latest: latest.into() },
        Some(Ordering::Less) => Status::Available { latest: latest.into() },
        Some(_) => Status::UpToDate,
        None => Status::Unknown,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_compare_like_people_expect() {
        assert_eq!(compare("1.0.0", "1.1.0"), Some(Ordering::Less));
        assert_eq!(compare("v1.10.0", "1.9.0"), Some(Ordering::Greater));
        assert_eq!(compare("1.0", "1.0.0"), Some(Ordering::Equal));
        assert_eq!(compare("abc", "1.0.0"), None);
    }

    #[test]
    fn only_plain_versions_are_releases() {
        assert!(is_release_version("0.10.2"));
        for bad in ["", "1.0", "1.0.0-beta", "1.0.0+x", "../1.0.0", "v1.0.0", "1.0.0/.."] {
            assert!(!is_release_version(bad), "{bad}");
        }
    }

    #[test]
    fn status_cases() {
        let available = Status::Available { latest: "1.1.0".into() };
        assert_eq!(status(None, Some("1.1.0"), false), Status::NotInstalled);
        assert_eq!(status(Some("1.0.0"), Some("1.1.0"), false), available);
        assert_eq!(status(Some("1.0.0"), Some("1.1.0"), true), Status::Held { latest: "1.1.0".into() });
        assert_eq!(status(Some("1.1.0"), Some("1.1.0"), true), Status::UpToDate);
        assert_eq!(status(Some("2.0.0"), Some("1.1.0"), false), Status::UpToDate);
        assert_eq!(status(Some("1.0.0"), None, false), Status::Unknown);
        assert_eq!(status(Some(""), Some("1.1.0"), false), Status::Unknown);
    }
}
