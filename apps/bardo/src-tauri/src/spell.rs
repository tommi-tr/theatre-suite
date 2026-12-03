//! Spelling: Hunspell dictionaries (Italian, English) read by `spellbook`.
//!
//! The dictionaries are built into the program (`dictionaries/`, each with
//! its licence), so checking works offline and the same on every computer.
//! The personal dictionary and the words ignored in a script are kept by the
//! interface: here only "is this word known?" and "what could it be?".

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

use spellbook::Dictionary;

const IT_AFF: &str = include_str!("../dictionaries/it/index.aff");
const IT_DIC: &str = include_str!("../dictionaries/it/index.dic");
const EN_AFF: &str = include_str!("../dictionaries/en/index.aff");
const EN_DIC: &str = include_str!("../dictionaries/en/index.dic");

/// At most this many suggestions for a word, the best first.
const MAX_SUGGESTIONS: usize = 8;

fn dictionaries() -> &'static Mutex<HashMap<&'static str, &'static Dictionary>> {
    static D: OnceLock<Mutex<HashMap<&'static str, &'static Dictionary>>> = OnceLock::new();
    D.get_or_init(|| Mutex::new(HashMap::new()))
}

/// The dictionary of a language ("it" or "en"), loaded the first time it is needed.
fn dictionary(lang: &str) -> Result<&'static Dictionary, String> {
    let key: &'static str = if lang == "en" { "en" } else { "it" };
    let mut map = dictionaries().lock().map_err(|_| "spelling unavailable".to_string())?;
    if let Some(d) = map.get(key) {
        return Ok(d);
    }
    let (aff, dic) = if key == "en" { (EN_AFF, EN_DIC) } else { (IT_AFF, IT_DIC) };
    let d = Dictionary::new(aff, dic).map_err(|e| format!("dictionary {key}: {e}"))?;
    // Lives as long as the program: dictionaries are few and loaded once.
    let d: &'static Dictionary = Box::leak(Box::new(d));
    map.insert(key, d);
    Ok(d)
}

/// Typographic apostrophes become straight ones, as in the dictionaries.
fn plain(word: &str) -> String {
    word.replace(['\u{2019}', '\u{2018}', '\u{02BC}'], "'")
}

/// Is the word correct? Tries also without an elided article or preposition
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
pub fn misspelled(lang: &str, words: &[String]) -> Result<Vec<String>, String> {
    let d = dictionary(lang)?;
    Ok(words.iter().filter(|w| !is_correct(d, w)).cloned().collect())
}

/// Corrections for a word, the most likely first.
pub fn suggestions(lang: &str, word: &str) -> Result<Vec<String>, String> {
    let d = dictionary(lang)?;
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

#[tauri::command(async)]
pub fn spell_check(lang: String, words: Vec<String>) -> Result<Vec<String>, String> {
    misspelled(&lang, &words)
}

#[tauri::command(async)]
pub fn spell_suggest(lang: String, word: String) -> Result<Vec<String>, String> {
    suggestions(&lang, &word)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn w(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn italian_words() {
        let bad = misspelled("it", &w(&["casa", "perché", "perchè", "dell'albero", "dell’albero", "un'altra", "pricipe", "Danimarca", "po'"])).unwrap();
        assert_eq!(bad, w(&["perchè", "pricipe"]));
    }

    #[test]
    fn elision_before_a_name() {
        // A name the dictionary knows, after an elided article.
        assert!(misspelled("it", &w(&["l'Amleto"])).unwrap().is_empty());
    }

    #[test]
    fn italian_suggestions() {
        assert_eq!(suggestions("it", "perchè").unwrap().first().map(String::as_str), Some("perché"));
        assert!(suggestions("it", "pricipe").unwrap().iter().any(|s| s == "principe"));
    }

    #[test]
    fn english_words() {
        let bad = misspelled("en", &w(&["colour", "teh", "don't", "Hamlet"])).unwrap();
        assert_eq!(bad, w(&["teh"]));
        assert!(suggestions("en", "teh").unwrap().iter().any(|s| s == "the"));
    }
}
