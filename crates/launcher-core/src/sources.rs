//! Where the versions come from: the site of the suite first, GitHub as a reserve while the repository is public.
//! This file reads their two lists and decides which file of a version fits this computer.
//!
//! Nothing in a list is trusted: a file is offered only with a SHA-256, a sensible size, a plain name and exactly the
//! address that source uses for that app and version. Anything else leaves the version visible but not installable.

use crate::Result;
use crate::net::{self, codes};
use crate::versions::{Installer, Release, Releases, is_release_version, sort_releases};
use serde::Deserialize;
use std::collections::HashMap;

/// The site of the suite. **The only place where its address is written** (provisional).
pub const SITE_URL: &str = "https://suite.tomru.it";

/// Repository whose public releases (tags `<app>-v<version>`) are the reserve. With a private repository GitHub answers
/// "not found" and only the site counts.
pub const GITHUB_REPO: &str = "tommi-tr/theatre-suite";

/// Installers are a few MB; this is only a safety limit.
pub const MAX_FILE_BYTES: u64 = 400 * 1024 * 1024;
const MAX_LIST_BYTES: u64 = 8 * 1024 * 1024;
const MAX_VERSIONS: usize = 300;
const MAX_NOTES_CHARS: usize = 8000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Source {
    Site,
    GitHub,
}

/// In the order they are tried.
pub const SOURCES: [Source; 2] = [Source::Site, Source::GitHub];

impl Source {
    fn list_url(self) -> String {
        match self {
            Source::Site => format!("{SITE_URL}/api/releases.json"),
            Source::GitHub => format!("https://api.github.com/repos/{GITHUB_REPO}/releases?per_page=100"),
        }
    }

    /// The only address from which this source gives file `name` of version `version`.
    fn file_url(self, app: &str, version: &str, name: &str) -> String {
        match self {
            Source::Site => format!("{SITE_URL}/api/download/{app}-v{version}/{name}"),
            Source::GitHub => format!("https://github.com/{GITHUB_REPO}/releases/download/{app}-v{version}/{name}"),
        }
    }

    /// Asks this source for its list. One short request, nothing is sent.
    pub fn fetch(self, target: Target) -> Result<Releases> {
        let text = net::fetch_text(&self.list_url(), MAX_LIST_BYTES)?;
        match self {
            Source::Site => parse_site(&text, target),
            Source::GitHub => parse_github(&text, target),
        }
    }
}

/// Is `url` the address one of our sources gives for this file? Checked again right before downloading, since the
/// list waits on disk between the check and the installation.
pub fn is_our_file(app: &str, version: &str, inst: &Installer) -> bool {
    SOURCES.iter().any(|s| inst.url.eq_ignore_ascii_case(&s.file_url(app, version, &inst.name)))
}

/// The computer a file must fit, in the words of the lists: `windows`/`macos`/`linux` and `x64`/`arm64`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Target {
    pub platform: &'static str,
    pub arch: &'static str,
}

impl Target {
    pub fn current() -> Target {
        Target {
            platform: std::env::consts::OS,
            arch: match std::env::consts::ARCH {
                "x86_64" => "x64",
                "aarch64" => "arm64",
                other => other,
            },
        }
    }

    /// Kind of file the launcher installs on this system, with the ending its name must have.
    fn package(self) -> Option<(&'static str, &'static str)> {
        match self.platform {
            "windows" => Some(("installer", ".exe")),
            "macos" => Some(("app-archive", ".app.tar.gz")),
            _ => None,
        }
    }

    /// Lower is better; None = the file does not run here.
    fn arch_rank(self, arch: &str) -> Option<u8> {
        match arch {
            a if a == self.arch => Some(0),
            "universal" | "any" => Some(1),
            // Windows on ARM (and Apple silicon, with Rosetta) also runs programs made for x64.
            "x64" if self.arch == "arm64" => Some(2),
            _ => None,
        }
    }
}

/// A file of a version, as the site lists it (GitHub's files are described the same way, from their names).
#[derive(Deserialize, Clone, Debug)]
struct ListedFile {
    platform: String,
    arch: String,
    kind: String,
    name: String,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    sha256: Option<String>,
    url: String,
}

/// A plain file name: no folders, no hidden files, nothing a shell or an address would read differently.
fn plain_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 120
        && !name.starts_with('.')
        && !name.contains("..")
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

fn is_sha256(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

/// The file that installs this version here, if the list has a good one.
fn choose(source: Source, app: &str, version: &str, files: &[ListedFile], target: Target) -> Option<Installer> {
    let (kind, ending) = target.package()?;
    files
        .iter()
        .filter(|f| f.platform == target.platform && f.kind == kind)
        .filter(|f| plain_name(&f.name) && f.name.to_ascii_lowercase().ends_with(ending))
        .filter(|f| f.size > 0 && f.size <= MAX_FILE_BYTES)
        .filter(|f| f.sha256.as_deref().is_some_and(is_sha256))
        .filter(|f| f.url.eq_ignore_ascii_case(&source.file_url(app, version, &f.name)))
        .filter_map(|f| target.arch_rank(&f.arch).map(|rank| (rank, f)))
        .min_by_key(|(rank, _)| *rank)
        .map(|(_, f)| Installer { url: f.url.clone(), name: f.name.clone(), size: f.size, sha256: f.sha256.as_deref().map(str::to_ascii_lowercase) })
}

fn valid_app_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 40 && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

fn shorten(notes: String) -> String {
    if notes.chars().count() <= MAX_NOTES_CHARS { notes } else { notes.chars().take(MAX_NOTES_CHARS).collect::<String>() + "…" }
}

fn tidy(mut all: Releases) -> Result<Releases> {
    for list in all.values_mut() {
        sort_releases(list);
        list.truncate(MAX_VERSIONS);
    }
    all.retain(|_, l| !l.is_empty());
    // A list without a single version is not an answer: the next source is asked.
    if all.is_empty() { Err(codes::BAD_LIST.into()) } else { Ok(all) }
}

// ------------------------------------------------------------------ the site

#[derive(Deserialize)]
struct SiteList {
    format: String,
    #[serde(rename = "formatVersion")]
    format_version: u32,
    /// Versions are read one by one, so that a strange entry never hides the good ones.
    apps: HashMap<String, Vec<serde_json::Value>>,
    /// Beta versions, apart: launchers up to 0.5 do not know them and must not offer them as normal versions.
    #[serde(default)]
    betas: HashMap<String, Vec<serde_json::Value>>,
}

#[derive(Deserialize)]
struct SiteVersion {
    version: String,
    #[serde(default)]
    published: Option<String>,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default)]
    files: Vec<serde_json::Value>,
}

/// `GET <site>/api/releases.json` (docs/launcher/07_launcher_e_progetti.md, "Elenco delle versioni").
pub fn parse_site(json: &str, target: Target) -> Result<Releases> {
    let list: SiteList = serde_json::from_str(json).map_err(|_| codes::BAD_LIST.to_string())?;
    if list.format != "theatre.releases" || list.format_version != 1 {
        return Err(codes::BAD_LIST.into());
    }
    let mut out = Releases::new();
    // The normal versions first: if a version is in both lists, it is not a beta any more.
    let all = list.apps.into_iter().map(|e| (e, false)).chain(list.betas.into_iter().map(|e| (e, true)));
    for ((app, versions), beta) in all.filter(|((id, _), _)| valid_app_id(id)) {
        let good: Vec<Release> = versions
            .into_iter()
            .filter_map(|v| serde_json::from_value::<SiteVersion>(v).ok())
            .filter(|v| is_release_version(&v.version))
            .map(|v| {
                let files: Vec<ListedFile> = v.files.into_iter().filter_map(|f| serde_json::from_value(f).ok()).collect();
                Release {
                    installer: choose(Source::Site, &app, &v.version, &files, target),
                    version: v.version,
                    notes: shorten(v.notes.unwrap_or_default()),
                    published: v.published.unwrap_or_default(),
                    beta,
                }
            })
            .collect();
        out.entry(app).or_default().extend(good);
    }
    tidy(out)
}

// -------------------------------------------------------------------- GitHub

#[derive(Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    size: u64,
    /// "sha256:<hex>".
    #[serde(default)]
    digest: Option<String>,
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

/// Platform, architecture and kind from the names the CI gives: `Bardo_0.2.0_x64-setup.exe`,
/// `Bardo_0.2.0_universal.app.tar.gz`.
fn describe(name: &str) -> (&'static str, &'static str, &'static str) {
    let n = name.to_ascii_lowercase();
    let arch = if n.contains("universal") {
        "universal"
    } else if n.contains("arm64") || n.contains("aarch64") {
        "arm64"
    } else if n.contains("x64") || n.contains("x86_64") {
        "x64"
    } else {
        "unknown"
    };
    if n.ends_with("-setup.exe") {
        ("windows", arch, "installer")
    } else if n.ends_with(".app.tar.gz") {
        ("macos", arch, "app-archive")
    } else if n.ends_with(".dmg") {
        ("macos", arch, "dmg")
    } else {
        ("any", "any", "extra")
    }
}

/// GitHub's "list releases" answer.
pub fn parse_github(json: &str, target: Target) -> Result<Releases> {
    let list: Vec<GhRelease> = serde_json::from_str(json).map_err(|_| codes::BAD_LIST.to_string())?;
    let mut out = Releases::new();
    for r in list.into_iter().filter(|r| !r.draft) {
        let Some((app, version)) = r.tag_name.rsplit_once("-v") else {
            continue;
        };
        if !valid_app_id(app) || !is_release_version(version) {
            continue;
        }
        let files: Vec<ListedFile> = r
            .assets
            .into_iter()
            .map(|a| {
                let (platform, arch, kind) = describe(&a.name);
                ListedFile {
                    platform: platform.into(),
                    arch: arch.into(),
                    kind: kind.into(),
                    sha256: a.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).map(String::from),
                    name: a.name,
                    size: a.size,
                    url: a.browser_download_url,
                }
            })
            .collect();
        out.entry(app.to_string()).or_default().push(Release {
            version: version.to_string(),
            notes: shorten(r.body.unwrap_or_default()),
            published: r.published_at.unwrap_or_default(),
            installer: choose(Source::GitHub, app, version, &files, target),
            beta: r.prerelease,
        });
    }
    tidy(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    const WIN: Target = Target { platform: "windows", arch: "x64" };
    const MAC: Target = Target { platform: "macos", arch: "arm64" };
    const SHA: &str = "ABCDEF0123456789abcdef0123456789abcdef0123456789abcdef0123456789";

    fn file(platform: &str, arch: &str, kind: &str, name: &str) -> Value {
        json!({ "platform": platform, "arch": arch, "kind": kind, "name": name, "size": 1000, "sha256": SHA,
                "url": format!("{SITE_URL}/api/download/diaframma-v0.4.0/{name}") })
    }

    fn list(files: Vec<Value>) -> String {
        json!({ "format": "theatre.releases", "formatVersion": 1, "generatedAt": "2026-12-23T10:00:00Z", "somethingNew": true,
                "apps": { "diaframma": [
                    { "version": "0.3.0", "published": "2026-11-01T10:00:00Z", "notes": "Old", "files": [] },
                    { "version": "0.4.0", "published": "2026-12-23T10:00:00Z", "notes": "New", "files": files } ] } })
        .to_string()
    }

    fn installer(files: Vec<Value>, target: Target) -> Option<Installer> {
        let all = parse_site(&list(files), target).unwrap();
        assert_eq!(all["diaframma"][0].version, "0.4.0");
        all["diaframma"][0].installer.clone()
    }

    fn everything() -> Vec<Value> {
        vec![
            file("any", "any", "extra", "Diaframma-Chrome-extension.zip"),
            file("macos", "universal", "dmg", "Diaframma_0.4.0_universal.dmg"),
            file("macos", "universal", "app-archive", "Diaframma_0.4.0_universal.app.tar.gz"),
            file("windows", "x64", "installer", "Diaframma_0.4.0_x64-setup.exe"),
        ]
    }

    #[test]
    fn each_computer_gets_its_own_file() {
        let w = installer(everything(), WIN).unwrap();
        assert_eq!(w.name, "Diaframma_0.4.0_x64-setup.exe");
        assert_eq!(w.sha256.as_deref(), Some(SHA.to_ascii_lowercase().as_str()));
        assert_eq!(installer(everything(), MAC).unwrap().name, "Diaframma_0.4.0_universal.app.tar.gz");
        assert!(installer(everything(), Target { platform: "linux", arch: "x64" }).is_none());
        // Windows on ARM: its own installer if there is one, otherwise the x64 one.
        let arm = Target { platform: "windows", arch: "arm64" };
        assert_eq!(installer(everything(), arm).unwrap().name, "Diaframma_0.4.0_x64-setup.exe");
        let mut both = everything();
        both.push(file("windows", "arm64", "installer", "Diaframma_0.4.0_arm64-setup.exe"));
        assert_eq!(installer(both, arm).unwrap().name, "Diaframma_0.4.0_arm64-setup.exe");
        // A file for another processor is not offered.
        assert!(installer(vec![file("windows", "arm64", "installer", "Diaframma_0.4.0_arm64-setup.exe")], WIN).is_none());
    }

    #[test]
    fn versions_come_newest_first_with_notes_and_date() {
        let all = parse_site(&list(everything()), WIN).unwrap();
        let d = &all["diaframma"];
        assert_eq!((d.len(), d[0].notes.as_str(), d[0].published.as_str()), (2, "New", "2026-12-23T10:00:00Z"));
        assert!(d[1].installer.is_none());
    }

    #[test]
    fn a_tampered_file_is_never_offered() {
        let good = || file("windows", "x64", "installer", "Diaframma_0.4.0_x64-setup.exe");
        assert!(installer(vec![good()], WIN).is_some());
        let with = |key: &str, value: Value| {
            let mut f = good();
            f[key] = value;
            installer(vec![f], WIN)
        };
        let name = "Diaframma_0.4.0_x64-setup.exe";
        for url in [
            format!("https://evil.example/api/download/diaframma-v0.4.0/{name}"),
            format!("http://suite.tomru.it/api/download/diaframma-v0.4.0/{name}"),
            format!("https://suite.tomru.it.evil.example/api/download/diaframma-v0.4.0/{name}"),
            format!("https://suite.tomru.it@evil.example/api/download/diaframma-v0.4.0/{name}"),
            format!("https://suite.tomru.it:8443/api/download/diaframma-v0.4.0/{name}"),
            // Another app, another version, another folder of the site, another repository.
            format!("{SITE_URL}/api/download/bardo-v0.4.0/{name}"),
            format!("{SITE_URL}/api/download/diaframma-v0.3.0/{name}"),
            format!("{SITE_URL}/api/download/../../upload/{name}"),
            format!("https://github.com/evil/repo/releases/download/diaframma-v0.4.0/{name}"),
            "file:///C:/Windows/system32/cmd.exe".into(),
            String::new(),
        ] {
            assert!(with("url", json!(url)).is_none(), "{url}");
        }
        for sha in [json!(null), json!(""), json!("abc"), json!("z".repeat(64)), json!(7)] {
            assert!(with("sha256", sha.clone()).is_none(), "{sha}");
        }
        for size in [json!(0), json!(MAX_FILE_BYTES + 1), json!(u64::MAX), json!(-5), json!("big")] {
            assert!(with("size", size.clone()).is_none(), "{size}");
        }
        let mut no_hash = good();
        no_hash.as_object_mut().unwrap().remove("sha256");
        assert!(installer(vec![no_hash], WIN).is_none());
    }

    #[test]
    fn names_with_path_tricks_are_refused() {
        for name in ["../../evil.exe", "..\\evil.exe", "C:evil.exe", "a/b.exe", ".evil.exe", "evil..exe", "evil.exe\0", "evil .exe", "evil%2f.exe", "evil.exe?x", "", "evil.bat", "evil.exe.lnk"] {
            assert!(installer(vec![file("windows", "x64", "installer", name)], WIN).is_none(), "{name}");
        }
        assert!(installer(vec![file("windows", "x64", "installer", &format!("{}.exe", "a".repeat(200)))], WIN).is_none());
    }

    #[test]
    fn strange_entries_do_not_hide_the_good_ones() {
        let text = json!({ "format": "theatre.releases", "formatVersion": 1, "apps": {
            "../x": [{ "version": "1.0.0" }],
            "bardo": [7, { "version": "nonsense" }, { "version": "1.0.0-beta" }, { "version": "../../1.0.0" }, { "version": "0.2.0", "notes": null, "files": [1, {}] }] } })
        .to_string();
        let all = parse_site(&text, WIN).unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all["bardo"].len(), 1);
        assert_eq!(all["bardo"][0].version, "0.2.0");
    }

    #[test]
    fn what_is_not_our_list_is_refused() {
        for text in ["", "<html>", "[]", "{}", r#"{"format":"other","formatVersion":1,"apps":{"cue":[{"version":"1.0.0"}]}}"#, r#"{"format":"theatre.releases","formatVersion":2,"apps":{"cue":[{"version":"1.0.0"}]}}"#, r#"{"format":"theatre.releases","formatVersion":1,"apps":{}}"#] {
            assert_eq!(parse_site(text, WIN), Err(codes::BAD_LIST.into()), "{text}");
        }
    }

    #[test]
    fn betas_are_marked_in_both_lists() {
        let text = json!({ "format": "theatre.releases", "formatVersion": 1,
            "apps": { "cue": [{ "version": "0.8.0" }, { "version": "0.9.0" }] },
            "betas": { "cue": [{ "version": "0.9.0" }, { "version": "0.10.0" }], "bardo": [{ "version": "0.5.0" }] } })
        .to_string();
        let site = parse_site(&text, WIN).unwrap();
        let marks = |all: &Releases, app: &str| all[app].iter().map(|r| (r.version.clone(), r.beta)).collect::<Vec<_>>();
        // 0.9.0 was a beta and is now for everybody.
        assert_eq!(marks(&site, "cue"), [("0.10.0".into(), true), ("0.9.0".into(), false), ("0.8.0".into(), false)]);
        assert_eq!(marks(&site, "bardo"), [("0.5.0".into(), true)]);

        let text = json!([{ "tag_name": "cue-v0.8.0" }, { "tag_name": "cue-v0.9.0", "prerelease": true }]).to_string();
        assert_eq!(marks(&parse_github(&text, WIN).unwrap(), "cue"), [("0.9.0".into(), true), ("0.8.0".into(), false)]);
    }

    fn gh(tag: &str, repo: &str, name: &str, digest: Option<String>) -> Value {
        json!({ "tag_name": tag, "body": "Notes", "published_at": "2026-11-01T10:00:00Z", "assets": [
            { "name": name, "size": 100, "digest": digest, "browser_download_url": format!("https://github.com/{repo}/releases/download/{tag}/{name}") }] })
    }

    #[test]
    fn github_releases_are_read_the_same_way() {
        let d = || Some(format!("sha256:{SHA}"));
        let mut draft = gh("bardo-v0.9.0", GITHUB_REPO, "Bardo_0.9.0_x64-setup.exe", d());
        draft["draft"] = json!(true);
        let text = json!([
            gh("bardo-v0.2.0", GITHUB_REPO, "Bardo_0.2.0_x64-setup.exe", d()),
            gh("bardo-v0.10.0", GITHUB_REPO, "Bardo_0.10.0_x64-setup.exe", d()),
            gh("bardo-v0.3.0", "evil/repo", "Bardo_0.3.0_x64-setup.exe", d()),
            gh("bardo-v0.4.0", GITHUB_REPO, "Bardo_0.4.0_x64-setup.exe", None),
            gh("bardo-v0.5.0", GITHUB_REPO, "Bardo_0.5.0_universal.app.tar.gz", d()),
            draft,
            { "tag_name": "random" }
        ])
        .to_string();
        let versions = |t: Target| -> Vec<(String, bool)> { parse_github(&text, t).unwrap()["bardo"].iter().map(|r| (r.version.clone(), r.installer.is_some())).collect() };
        let v = |s: &str, ok: bool| (s.to_string(), ok);
        assert_eq!(versions(WIN), [v("0.10.0", true), v("0.5.0", false), v("0.4.0", false), v("0.3.0", false), v("0.2.0", true)]);
        assert_eq!(versions(MAC), [v("0.10.0", false), v("0.5.0", true), v("0.4.0", false), v("0.3.0", false), v("0.2.0", false)]);
    }

    #[test]
    fn a_saved_address_is_checked_again() {
        let mut i = installer(everything(), WIN).unwrap();
        assert!(is_our_file("diaframma", "0.4.0", &i));
        assert!(!is_our_file("diaframma", "0.4.1", &i));
        assert!(!is_our_file("bardo", "0.4.0", &i));
        i.url = "https://evil.example/x.exe".into();
        assert!(!is_our_file("diaframma", "0.4.0", &i));
    }
}
