//! The files opened lately in the apps. Each app keeps its own list (`recentFiles` in the `settings.json` of its data
//! folder, newest first): the launcher only reads those lists, and never touches the files.

use crate::apps::KnownApp;
use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

/// The apps keep ten: nothing longer is read.
const PER_APP: usize = 10;

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecentFile {
    pub app: String,
    pub path: String,
    /// File name without the extension.
    pub name: String,
    /// Name of the folder it is in.
    pub folder: String,
    /// Seconds since 1970 of the last change to the file (0 = unknown).
    pub modified: u64,
    /// Bytes.
    pub size: u64,
}

/// The list of one app, in its own order, without the files that are not there any more.
/// `apps_data` is the folder that holds the data folders of all the apps.
pub fn of_app(apps_data: &Path, app: &KnownApp) -> Vec<RecentFile> {
    let settings = apps_data.join(format!("it.theatresuite.{}", app.id)).join("settings.json");
    let Some(value) = fs::read(settings).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else {
        return Vec::new();
    };
    let list = value.get("recentFiles").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();
    list.iter().filter_map(Value::as_str).take(PER_APP).filter_map(|p| entry(app, p)).collect()
}

fn entry(app: &KnownApp, text: &str) -> Option<RecentFile> {
    let path = PathBuf::from(text);
    // Only a full path to a document of that app: never something the program could read as an option.
    if !path.is_absolute() || !path.extension().is_some_and(|e| e.eq_ignore_ascii_case(app.extension)) {
        return None;
    }
    let meta = fs::metadata(&path).ok().filter(|m| m.is_file())?;
    let modified = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs());
    Some(RecentFile {
        app: app.id.into(),
        name: path.file_stem()?.to_string_lossy().into_owned(),
        folder: path.parent().and_then(Path::file_name).map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        path: text.into(),
        modified,
        size: meta.len(),
    })
}

/// The apps do not write down when a file was opened, so the lists are woven together: first the last file of each
/// app, then the one before of each, and so on; within a round the file changed most recently comes first. `shown` is how
/// many the person wants to see: the interface then sorts them by the column they chose.
pub fn list<'a>(apps_data: &Path, apps: impl IntoIterator<Item = &'a KnownApp>, shown: usize) -> Vec<RecentFile> {
    let mut ranked: Vec<(usize, RecentFile)> = apps.into_iter().flat_map(|a| of_app(apps_data, a).into_iter().enumerate()).collect();
    ranked.sort_by(|a, b| a.0.cmp(&b.0).then(b.1.modified.cmp(&a.1.modified)));
    ranked.into_iter().map(|(_, f)| f).take(shown).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::apps::app_by_id;

    fn write_list(root: &Path, id: &str, paths: &[&Path]) {
        let dir = root.join(format!("it.theatresuite.{id}"));
        fs::create_dir_all(&dir).unwrap();
        let list: Vec<String> = paths.iter().map(|p| p.to_string_lossy().into_owned()).collect();
        fs::write(dir.join("settings.json"), serde_json::json!({ "theme": "dark", "recentFiles": list }).to_string()).unwrap();
    }

    #[test]
    fn only_existing_documents_of_the_app_are_listed() {
        let d = tempfile::tempdir().unwrap();
        let good = d.path().join("Amleto.BARDO");
        let other = d.path().join("notes.txt");
        fs::write(&good, "x").unwrap();
        fs::write(&other, "x").unwrap();
        write_list(d.path(), "bardo", &[&d.path().join("gone.bardo"), &other, Path::new("relative.bardo"), &good]);
        let found = of_app(d.path(), app_by_id("bardo").unwrap());
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "Amleto");
        assert_eq!(found[0].app, "bardo");
    }

    #[test]
    fn the_last_file_of_every_app_comes_before_the_older_ones() {
        let d = tempfile::tempdir().unwrap();
        let file = |name: &str| {
            let p = d.path().join(name);
            fs::write(&p, "x").unwrap();
            p
        };
        let (a, b, c) = (file("a.bardo"), file("b.bardo"), file("c.tcue"));
        write_list(d.path(), "bardo", &[&a, &b]);
        write_list(d.path(), "cue", &[&c]);
        let apps = [app_by_id("bardo").unwrap(), app_by_id("cue").unwrap()];
        assert_eq!(list(d.path(), apps, 2).len(), 2);
        let names: Vec<String> = list(d.path(), apps, 6).into_iter().map(|f| f.name).collect();
        assert_eq!(names.len(), 3);
        assert_eq!(names[2], "b");
    }

    #[test]
    fn a_missing_or_broken_list_is_empty() {
        let d = tempfile::tempdir().unwrap();
        let app = app_by_id("cue").unwrap();
        assert!(of_app(d.path(), app).is_empty());
        fs::create_dir_all(d.path().join("it.theatresuite.cue")).unwrap();
        fs::write(d.path().join("it.theatresuite.cue/settings.json"), "{").unwrap();
        assert!(of_app(d.path(), app).is_empty());
    }
}
