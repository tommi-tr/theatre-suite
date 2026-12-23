//! Getting the installer of a chosen version (newer or older), only when the person asks. It is kept in the launcher's
//! data folder, so that version can be installed again without internet. Running it is up to `platform`.

use crate::versions::Installer;
use crate::{Result, net, sources};
use std::path::{Path, PathBuf};

/// One path component made only of plain characters, never "." or "..".
fn safe(s: &str) -> String {
    let t: String = s.chars().map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' }).collect();
    let t = t.trim_start_matches('.');
    if t.is_empty() { "_".into() } else { t.into() }
}

fn app_dir(data_dir: &Path, app: &str) -> PathBuf {
    data_dir.join("installers").join(safe(app))
}

/// Where an installer is kept: `<data>/installers/<app>/<version>/<file>`.
pub fn kept_path(data_dir: &Path, app: &str, version: &str, inst: &Installer) -> PathBuf {
    app_dir(data_dir, app).join(safe(version)).join(safe(&inst.name))
}

/// Is the installer of this version already on this computer? (Its checksum is verified when it is used.)
pub fn is_kept(data_dir: &Path, app: &str, version: &str, inst: &Installer) -> bool {
    std::fs::metadata(kept_path(data_dir, app, version, inst)).is_ok_and(|m| m.is_file() && m.len() == inst.size)
}

/// Makes sure the installer is on disk (downloading it if needed) and returns its path. Only installers with a known
/// checksum, from our own sources, are accepted; a kept copy is used only if it still matches.
pub fn fetch(data_dir: &Path, app: &str, version: &str, inst: &Installer, progress: impl FnMut(u64, u64)) -> Result<PathBuf> {
    let sha256 = inst.sha256.as_deref().filter(|_| sources::is_our_file(app, version, inst)).ok_or("This version cannot be verified, so it is not installed")?;
    let dest = kept_path(data_dir, app, version, inst);
    if dest.is_file() {
        if net::sha256_of(&dest).is_some_and(|g| g.eq_ignore_ascii_case(sha256)) {
            return Ok(dest);
        }
        let _ = std::fs::remove_file(&dest);
    }
    net::download(&inst.url, &dest, inst.size.min(sources::MAX_FILE_BYTES), sha256, progress)?;
    Ok(dest)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sources::SITE_URL;

    fn inst(name: &str) -> Installer {
        Installer {
            url: format!("{SITE_URL}/api/download/bardo-v0.1.0/{name}"),
            name: name.into(),
            size: 3,
            sha256: Some("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad".into()),
        }
    }

    #[test]
    fn a_kept_installer_is_used_without_internet() {
        let d = tempfile::tempdir().unwrap();
        let i = inst("Bardo_0.1.0_x64-setup.exe");
        assert!(!is_kept(d.path(), "bardo", "0.1.0", &i));
        let p = kept_path(d.path(), "bardo", "0.1.0", &i);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(&p, "abc").unwrap();
        assert!(is_kept(d.path(), "bardo", "0.1.0", &i));
        assert_eq!(fetch(d.path(), "bardo", "0.1.0", &i, |_, _| {}).unwrap(), p);
    }

    #[test]
    fn what_cannot_be_verified_is_refused_even_if_it_is_on_disk() {
        let d = tempfile::tempdir().unwrap();
        let good = inst("Bardo_0.1.0_x64-setup.exe");
        let p = kept_path(d.path(), "bardo", "0.1.0", &good);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(&p, "abc").unwrap();
        let no_hash = Installer { sha256: None, ..good.clone() };
        let elsewhere = Installer { url: "https://evil.example/x.exe".into(), ..good };
        for i in [no_hash, elsewhere] {
            assert!(fetch(d.path(), "bardo", "0.1.0", &i, |_, _| {}).unwrap_err().contains("cannot be verified"));
        }
    }

    #[test]
    fn names_cannot_escape_the_folder() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path().join("installers");
        for (app, version, name) in [("../x", "1/../../2", "..\\evil.exe"), ("..", "..", ".."), ("", "", "")] {
            let p = kept_path(d.path(), app, version, &inst(name));
            let rel = p.strip_prefix(&root).unwrap();
            assert_eq!(rel.components().count(), 3);
            assert!(rel.components().all(|c| matches!(c, std::path::Component::Normal(_))));
        }
    }
}
