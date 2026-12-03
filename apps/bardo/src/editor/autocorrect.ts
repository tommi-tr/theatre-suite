import { InputRule } from "prosemirror-inputrules";
import type { EditorState } from "prosemirror-state";
import { getData } from "../model/defaults";
import { useSettings } from "../store/settings";

/*
 * Correction while typing, as in a word processor: a capital letter at the
 * start of a sentence (and of every line), two initial capitals fixed
 * ("CIao" → "Ciao") and a short list of common mistakes. Backspace right
 * after a correction undoes it. It can be switched off in Settings.
 */

function on(): boolean {
  return useSettings.getState().settings.autocorrect !== false;
}

/** Abbreviations after which a full stop does not end the sentence. */
const ABBREV = new Set(["ecc", "etc", "es", "pag", "pagg", "sig", "sigg", "sig.ra", "dott", "prof", "avv", "ing", "geom", "on", "s", "ss", "cfr", "vol", "cap", "mr", "mrs", "ms", "dr", "st", "vs", "p", "pp", "no", "nr", "n", "e.g", "i.e"]);

/** Blocks where Bardo writes the text itself, or where capitals are not wanted. */
function skip(state: EditorState, pos: number): boolean {
  const $p = state.doc.resolve(pos);
  const name = $p.parent.type.name;
  return name !== "speech" && name !== "direction" && name !== "paragraph" && name !== "section";
}

/** A lower case letter at the start of a line or of a sentence becomes a capital. */
const sentenceCapital = new InputRule(/(?:^|([.!?…]["»”’)]?)\s+)(\p{Ll})$/u, (state, match, start, end) => {
  if (!on() || skip(state, start)) return null;
  const before = state.doc.resolve(start).parent.textBetween(0, state.doc.resolve(start).parentOffset, "\n", "\n");
  if (match[1] === "." || match[1] === undefined) {
    // "ecc. e", "pag. 3": an abbreviation does not end a sentence.
    const word = /([\p{L}.]+)\.\s*$/u.exec(before)?.[1]?.toLocaleLowerCase();
    if (match[1] === "." && word && (ABBREV.has(word) || word.length === 1)) return null;
  }
  // Inside an inline direction "(entra)" the letter after the parenthesis stays as typed.
  if (/\(\s*$/.test(before)) return null;
  const letter = match[2];
  const at = end - letter.length + 1;
  return state.tr.insertText(letter.toLocaleUpperCase(), at, end);
});

/** "CIao " → "Ciao ": two capitals typed by mistake at the start of a word. */
const twoCapitals = new InputRule(/(?:^|[^\p{L}])(\p{Lu})(\p{Lu})(\p{Ll}{2,})([\s.,;:!?])$/u, (state, match, _start, end) => {
  if (!on()) return null;
  const word = match[1] + match[2] + match[3];
  const from = end - word.length - match[4].length + 1;
  return state.tr.insertText(match[1] + match[2].toLocaleLowerCase() + match[3] + match[4], from, end);
});

const FIXES: Record<"it" | "en", Record<string, string>> = {
  it: {
    "perchè": "perché",
    "poichè": "poiché",
    "affinchè": "affinché",
    "benchè": "benché",
    "finchè": "finché",
    "giacchè": "giacché",
    "sicchè": "sicché",
    "cosicchè": "cosicché",
    "purchè": "purché",
    "nè": "né",
    "sè": "sé",
    "pò": "po’",
    "qual’è": "qual è",
    "qual'è": "qual è",
    "e’": "è",
    "e'": "è",
    "E’": "È",
    "E'": "È",
    "c’e": "c’è",
    "un pò": "un po’",
    "daccordo": "d’accordo",
    "propio": "proprio",
    "piu’": "più",
    "piu'": "più",
    "perche": "perché",
    "pultroppo": "purtroppo",
  },
  en: {
    teh: "the",
    dont: "don’t",
    doesnt: "doesn’t",
    didnt: "didn’t",
    cant: "can’t",
    wont: "won’t",
    isnt: "isn’t",
    im: "I’m",
    ive: "I’ve",
    i: "I",
    recieve: "receive",
    seperate: "separate",
    definately: "definitely",
    untill: "until",
  },
};

/** Common mistakes, fixed when the word is finished (space or punctuation). */
const commonMistakes = new InputRule(/(?:^|[^\p{L}'’])([\p{L}'’]+)([\s.,;:!?…)»”])$/u, (state, match, _start, end) => {
  if (!on()) return null;
  const lang = getData(state.doc).lang;
  const word = match[1];
  const table = FIXES[lang];
  let fix = table[word] ?? table[word.toLocaleLowerCase()];
  if (!fix) return null;
  // Keep a capital typed at the start ("Perchè" → "Perché").
  if (word[0] !== word[0].toLocaleLowerCase() && !table[word]) fix = fix[0].toLocaleUpperCase() + fix.slice(1);
  const from = end - word.length - match[2].length + 1;
  return state.tr.insertText(fix + match[2], from, end);
});

export const autocorrectRules = [commonMistakes, twoCapitals, sentenceCapital];
