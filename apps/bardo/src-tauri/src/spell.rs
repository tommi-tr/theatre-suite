//! Spelling: Hunspell dictionaries (Italian, British and American English) read by `spellbook`.
//!
//! The dictionaries are installed with the program (`dictionaries/`, each with
//! its licence), so checking works offline and the same on every computer.
//! They must stay separate files, read while the program runs and never built
//! into it (no `include_str!`): the Italian one is under the GPL. Without them
//! Bardo works the same, and no word is marked.
//! The personal dictionary and the words ignored in a script are kept by the
//! interface: here only "is this word known?" and "what could it be?".

use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, OnceLock};

use spellbook::Dictionary;
use tauri::Manager;

/// At most this many suggestions for a word, the best first.
const MAX_SUGGESTIONS: usize = 8;

fn dictionaries() -> &'static Mutex<HashMap<&'static str, &'static Dictionary>> {
    static D: OnceLock<Mutex<HashMap<&'static str, &'static Dictionary>>> = OnceLock::new();
    D.get_or_init(|| Mutex::new(HashMap::new()))
}

/// The dictionary of a language ("it", "en-gb" or "en-us") in the folder `dir`, loaded the first time it is needed.
fn dictionary(dir: &Path, lang: &str) -> Result<&'static Dictionary, String> {
    let key = folder_of(lang);
    let mut map = dictionaries().lock().map_err(|_| "spelling unavailable".to_string())?;
    if let Some(d) = map.get(key) {
        return Ok(d);
    }
    // Lives as long as the program: dictionaries are few and loaded once.
    let d: &'static Dictionary = Box::leak(Box::new(load(dir, key)?));
    map.insert(key, d);
    Ok(d)
}

/// The folder of the dictionary of a language.
fn folder_of(lang: &str) -> &'static str {
    match lang {
        "en-us" => "en-us",
        "en-gb" | "en" => "en",
        _ => "it",
    }
}

fn load(dir: &Path, key: &str) -> Result<Dictionary, String> {
    let read = |name: &str| std::fs::read_to_string(dir.join(key).join(name)).map_err(|e| format!("dictionary {key}/{name}: {e}"));
    let (aff, dic) = (read("index.aff")?, read("index.dic")?);
    Dictionary::new(&aff, &dic).map_err(|e| format!("dictionary {key}: {e}"))
}

/// Typographic apostrophes become straight ones, as in the dictionaries.
fn plain(word: &str) -> String {
    word.replace(['\u{2019}', '\u{2018}', '\u{02BC}'], "'")
}

/// English: endings after an apostrophe ("wagon's", "there'd", "I'd've") are
/// taken off, and the word before them must be right.
fn is_correct_english(d: &Dictionary, word: &str) -> bool {
    let w = plain(word);
    let mut rest = w.as_str();
    loop {
        if d.check(rest) {
            return true;
        }
        match ["'s", "'d", "'ll", "'ve", "'re", "'"].iter().find_map(|e| rest.strip_suffix(e)) {
            Some(r) if !r.is_empty() => rest = r,
            _ => return false,
        }
    }
}

/// Italian. Is the word correct? Tries also without an elided article or preposition
/// in front ("dell'Amleto") and without a final apostrophe ("po'" stays).
fn is_correct(d: &Dictionary, word: &str) -> bool {
    let w = plain(word);
    if d.check(&w) {
        return true;
    }
    // An elided word in front ("dell'", "l'", "quest'"): the rest is checked on its own.
    if let Some(i) = w.find('\'') {
        let (head, tail) = (&w[..i], &w[i + 1..]);
        if !tail.is_empty() && head.chars().count() <= 6 && head.chars().all(char::is_alphabetic) {
            return d.check(tail) || d.check(&tail.to_lowercase());
        }
    }
    false
}

/// The words of `words` that the dictionary of `lang` does not know.
pub fn misspelled(dir: &Path, lang: &str, words: &[String]) -> Result<Vec<String>, String> {
    let d = dictionary(dir, lang)?;
    let correct = if folder_of(lang) == "it" { is_correct } else { is_correct_english };
    Ok(words.iter().filter(|w| !correct(d, w)).cloned().collect())
}

/// Corrections for a word, the most likely first.
pub fn suggestions(dir: &Path, lang: &str, word: &str) -> Result<Vec<String>, String> {
    let d = dictionary(dir, lang)?;
    let w = plain(word);
    let mut out = Vec::new();
    d.suggest(&w, &mut out);
    // Keep the typographic apostrophe of the text, if it had one.
    if word.contains('\u{2019}') {
        for s in out.iter_mut() {
            *s = s.replace('\'', "\u{2019}");
        }
    }
    out.dedup();
    out.truncate(MAX_SUGGESTIONS);
    Ok(out)
}

/// Where the installer puts the dictionaries.
fn folder(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app.path().resource_dir().map_err(|e| e.to_string())?.join("dictionaries"))
}

#[tauri::command(async)]
pub fn spell_check(app: tauri::AppHandle, lang: String, words: Vec<String>) -> Result<Vec<String>, String> {
    misspelled(&folder(&app)?, &lang, &words)
}

#[tauri::command(async)]
pub fn spell_suggest(app: tauri::AppHandle, lang: String, word: String) -> Result<Vec<String>, String> {
    suggestions(&folder(&app)?, &lang, &word)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn w(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    fn dir() -> std::path::PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("dictionaries")
    }

    #[test]
    fn a_missing_dictionary_is_an_error_not_a_crash() {
        // Loaded dictionaries are kept: the folder is read directly.
        assert!(load(Path::new("nowhere"), "it").is_err());
    }

    #[test]
    fn italian_words() {
        let bad = misspelled(&dir(), "it", &w(&["casa", "perché", "perchè", "dell'albero", "dell’albero", "un'altra", "pricipe", "Danimarca", "po'"])).unwrap();
        assert_eq!(bad, w(&["perchè", "pricipe"]));
    }

    #[test]
    fn elision_before_a_name() {
        // A name the dictionary knows, after an elided article.
        assert!(misspelled(&dir(), "it", &w(&["l'Amleto"])).unwrap().is_empty());
    }

    #[test]
    fn italian_suggestions() {
        assert_eq!(suggestions(&dir(), "it", "perchè").unwrap().first().map(String::as_str), Some("perché"));
        assert!(suggestions(&dir(), "it", "pricipe").unwrap().iter().any(|s| s == "principe"));
    }

    #[test]
    fn english_words() {
        for lang in ["en-gb", "en-us"] {
            let bad = misspelled(&dir(), lang, &w(&["teh", "don't", "don’t", "Hamlet", "Hamlet's", "there'd", "I'd've", "o'er"])).unwrap();
            assert_eq!(bad, w(&["teh"]));
            assert!(suggestions(&dir(), lang, "teh").unwrap().iter().any(|s| s == "the"));
        }
    }

    #[test]
    fn british_and_american() {
        let words = w(&["colour", "color", "theatre", "theater", "realise", "realize"]);
        assert_eq!(misspelled(&dir(), "en-gb", &words).unwrap(), w(&["color", "theater", "realize"]));
        assert_eq!(misspelled(&dir(), "en-us", &words).unwrap(), w(&["colour", "theatre", "realise"]));
    }

    #[test]
    fn a_mistake_before_an_english_possessive() {
        assert_eq!(misspelled(&dir(), "en-gb", &w(&["wrold's", "wrold’s", "world's"])).unwrap(), w(&["wrold's", "wrold’s"]));
    }
}
