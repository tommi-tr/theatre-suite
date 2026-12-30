//! The check for new versions: when it is due, whom to ask, what is remembered of the answer.

use crate::Result;
use crate::files::atomic_write;
use crate::net::codes;
use crate::sources::{SOURCES, Source, Target};
use crate::versions::Releases;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const WEEK_SECS: u64 = 7 * 24 * 3600;

/// The last list of versions received (`updates-cache.json`), so that the page is complete without internet too.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Cache {
    pub releases: Releases,
}

impl Cache {
    pub fn load(file: &Path) -> Cache {
        std::fs::read_to_string(file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
    }

    pub fn save(&self, file: &Path) -> Result<()> {
        let text = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        atomic_write(file, text.as_bytes())
    }
}

pub fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Is a check due now that the launcher starts? Once a week; every time for who wants the betas, which come out often and
/// are corrected quickly. `last` = seconds of the last successful check (0 = never). A date in the future (a clock
/// that was wrong) does not stop the checks.
pub fn is_due(last: u64, now: u64, betas: bool) -> bool {
    betas || last == 0 || last > now || now - last >= WEEK_SECS
}

/// Asks the sources in order and takes the first good list. If none answers, the reason given is the most useful one:
/// "offline" only if nobody could be reached at all.
fn first_answer(mut ask: impl FnMut(Source) -> Result<Releases>) -> Result<Releases> {
    let mut reason = codes::OFFLINE.to_string();
    for source in SOURCES {
        match ask(source) {
            Ok(list) => return Ok(list),
            Err(e) if e != codes::OFFLINE => reason = e,
            Err(_) => {}
        }
    }
    Err(reason)
}

/// Goes online: call it only when the person asked or the weekly check is on.
pub fn check() -> Result<Releases> {
    first_answer(|s| s.fetch(Target::current()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn weekly_rule() {
        assert!(is_due(0, 100, false));
        assert!(!is_due(1000, 1000 + WEEK_SECS - 1, false));
        assert!(is_due(1000, 1000 + WEEK_SECS, false));
        assert!(is_due(5000, 1000, false));
        assert!(is_due(1000, 1001, true));
    }

    #[test]
    fn the_site_first_then_github_quietly() {
        let list = || HashMap::from([("cue".to_string(), vec![])]);
        let run = |site: Result<Releases>, github: Result<Releases>| {
            let mut asked = vec![];
            let r = first_answer(|s| {
                asked.push(s);
                if s == Source::Site { site.clone() } else { github.clone() }
            });
            (r, asked)
        };
        let err = |c: &str| Err(c.to_string());
        assert_eq!(run(Ok(list()), err("NOT_FOUND")), (Ok(list()), vec![Source::Site]));
        assert_eq!(run(err(codes::OFFLINE), Ok(list())), (Ok(list()), vec![Source::Site, Source::GitHub]));
        assert_eq!(run(err(codes::BAD_LIST), Ok(list())).0, Ok(list()));
        assert_eq!(run(err(codes::OFFLINE), err(codes::OFFLINE)).0, err("OFFLINE"));
        // The private repository answers "not found" while the site does not answer: this is not "no internet".
        assert_eq!(run(err(codes::OFFLINE), err(codes::NOT_FOUND)).0, err("NOT_FOUND"));
        assert_eq!(run(err(codes::SERVER), err(codes::OFFLINE)).0, err("SERVER"));
    }

    #[test]
    fn the_list_of_an_older_launcher_is_still_read() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("updates-cache.json");
        std::fs::write(&f, r#"{"checkedAt":5,"latest":{"cue":{"version":"0.6.3","url":"u","notes":""}},"error":"x",
            "releases":{"cue":[{"version":"0.6.3","url":"u","notes":"n","published":"p","installer":{"url":"https://github.com/x","name":"a.exe","size":1,"sha256":"ab"}}]}}"#).unwrap();
        let c = Cache::load(&f);
        assert_eq!(c.releases["cue"][0].installer.as_ref().unwrap().name, "a.exe");
        std::fs::write(&f, "garbage").unwrap();
        assert!(Cache::load(&f).releases.is_empty());
    }
}
