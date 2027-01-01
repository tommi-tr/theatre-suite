use crate::Result;
use crate::files::atomic_write;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::HashMap;
use std::path::Path;

/// What the person chooses in the interface.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Preferences {
    /// `it` or `en`.
    pub language: String,
    /// `dark`, `light` or `system`.
    pub theme: String,
    /// Look for news once a week (only tells; installing is always the person's choice).
    pub weekly_check: bool,
    /// The first-run notice about the weekly check has been read: before that nothing goes online.
    pub update_notice_seen: bool,
    /// Show and propose the beta versions too.
    pub beta_versions: bool,
    /// How many recent files the page lists.
    pub recent_shown: u32,
    /// Column the recent files are sorted by: `name`, `folder`, `app`, `modified` or `size`.
    pub recent_sort: String,
    /// From the smallest (A to Z, oldest first) or the other way round.
    pub recent_ascending: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        Preferences { language: "it".into(), theme: "system".into(), weekly_check: true, update_notice_seen: false, beta_versions: false, recent_shown: 6, recent_sort: "modified".into(), recent_ascending: false }
    }
}

/// `settings.json` in the launcher's data folder.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    #[serde(flatten)]
    pub preferences: Preferences,
    /// Seconds since 1970 of the last successful check.
    pub last_check: u64,
    /// Apps kept on the installed version (no update offered): app id → version.
    pub held: HashMap<String, String>,
    /// Everything else found in the file: what other versions of the launcher wrote (up to 0.4 also the list of the
    /// shows) is kept as it is and not used.
    #[serde(flatten)]
    pub other: Map<String, Value>,
}

impl Settings {
    /// A missing or damaged file gives the defaults (a damaged one is kept aside).
    pub fn load(file: &Path) -> Settings {
        let Ok(text) = std::fs::read_to_string(file) else {
            return Settings::default();
        };
        serde_json::from_str(&text).unwrap_or_else(|_| {
            let _ = std::fs::rename(file, file.with_extension("json.damaged"));
            Settings::default()
        })
    }

    pub fn save(&self, file: &Path) -> Result<()> {
        let text = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        atomic_write(file, text.as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_and_partial_files() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("settings.json");
        assert_eq!(Settings::load(&f), Settings::default());
        assert!(Settings::default().preferences.weekly_check);
        std::fs::write(&f, r#"{"language":"en"}"#).unwrap();
        let s = Settings::load(&f);
        assert_eq!(s.preferences.language, "en");
        assert!(s.preferences.weekly_check);
        std::fs::write(&f, "garbage").unwrap();
        assert_eq!(Settings::load(&f), Settings::default());
        assert!(d.path().join("settings.json.damaged").is_file());
    }

    #[test]
    fn the_settings_of_the_launcher_with_the_shows_still_load() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("settings.json");
        let old = r#"{"language":"en","theme":"dark","weeklyCheck":false,"updateSource":{"kind":"github","value":"tommi-tr/theatre-suite-releases"},
            "appPaths":{"cue":"D:\\Cue.exe"},"lastCheck":123,"updateNoticeSeen":true,"showsDir":"D:\\Spettacoli","held":{"bardo":"0.2.0"},
            "production":["a"],"showSort":"custom","showOrder":["b","a"]}"#;
        std::fs::write(&f, old).unwrap();
        let s = Settings::load(&f);
        assert_eq!(s.preferences, Preferences { language: "en".into(), theme: "dark".into(), weekly_check: false, update_notice_seen: true, beta_versions: false, recent_shown: 6, recent_sort: "modified".into(), recent_ascending: false });
        assert_eq!((s.last_check, s.held["bardo"].as_str()), (123, "0.2.0"));
        // Saving loses nothing: going back to an older launcher finds its settings again.
        s.save(&f).unwrap();
        let (mut before, after): (Value, Value) = (serde_json::from_str(old).unwrap(), serde_json::from_str(&std::fs::read_to_string(&f).unwrap()).unwrap());
        // The choices that launcher did not have.
        before["betaVersions"] = false.into();
        before["recentShown"] = 6.into();
        before["recentSort"] = "modified".into();
        before["recentAscending"] = false.into();
        assert_eq!(before, after);
    }
}
