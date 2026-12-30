//! The apps of the suite the launcher knows about. Adding an app = adding a row here and one in
//! `apps/launcher/src/lib/apps.ts` (a test there checks that the two lists match).

#[derive(Debug, Clone, Copy)]
pub struct KnownApp {
    /// Also the first part of the release tags: `<id>-v<version>`.
    pub id: &'static str,
    /// Product name: the "Uninstall" entry, the program folder and `<name>.exe` on Windows, `<name>.app` on macOS.
    pub name: &'static str,
    /// Extension of its documents, without the dot.
    pub extension: &'static str,
}

pub const KNOWN_APPS: &[KnownApp] = &[
    KnownApp { id: "bardo", name: "Bardo", extension: "bardo" },
    KnownApp { id: "diaframma", name: "Diaframma", extension: "diaframma" },
    KnownApp { id: "granvelo", name: "Granvelo", extension: "granvelo" },
    KnownApp { id: "video", name: "Video", extension: "tvideo" },
    KnownApp { id: "cue", name: "Cue", extension: "tcue" },
];

/// Id of the launcher itself in the lists of versions.
pub const LAUNCHER_ID: &str = "launcher";
pub const LAUNCHER_NAME: &str = "Theatre Suite";

pub fn app_by_id(id: &str) -> Option<&'static KnownApp> {
    KNOWN_APPS.iter().find(|a| a.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_unique_and_usable_in_tags_and_folders() {
        for (i, a) in KNOWN_APPS.iter().enumerate() {
            assert!(a.id != LAUNCHER_ID && a.id.bytes().all(|b| b.is_ascii_lowercase()));
            assert!(KNOWN_APPS[i + 1..].iter().all(|b| b.id != a.id));
        }
        assert_eq!(app_by_id("cue").unwrap().name, "Cue");
        assert!(app_by_id("nope").is_none());
    }
}
