import type { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { spellAvailable, spellCheck } from "../lib/api";
import { getData } from "../model/defaults";
import { scriptLang } from "../model/language";
import { schema } from "../model/schema";
import type { DocData, DocLang } from "../model/types";

/*
 * Spelling, as in a word processor: words the dictionary does not know get a
 * red wavy line; right click proposes corrections, "Ignore all" (this script)
 * and "Add to dictionary" (every script). The dictionaries live on the native
 * side; here we find the words, remember the answers and draw the lines.
 */

export interface SpellOptions {
  enabled: boolean;
  /** Personal dictionary. */
  personal: string[];
  ignoreCaps: boolean;
}

let options: SpellOptions = { enabled: true, personal: [], ignoreCaps: true };

/** A misspelled word in the text. */
export interface SpellError {
  from: number;
  to: number;
  word: string;
}

interface SpellState {
  deco: DecorationSet;
  /** Where the writer is typing: the word there is not marked until they leave it. */
  typing: number | null;
}

export const spellKey = new PluginKey<SpellState>("spell");

/** Known answers of the dictionary, per language: true = correct. */
const cache: Record<string, Map<string, boolean>> = {};
const known = (lang: string) => (cache[lang] ??= new Map());

/** A word: letters, with apostrophes inside ("dell'albero") or at the end ("po'"). */
const WORD = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*['’]?/gu;

const fold = (w: string) => w.replace(/[’‘]/g, "'").toLocaleLowerCase();

/** Words that are always right in this script: names of characters and of marked entries. */
function scriptWords(data: DocData): Set<string> {
  const set = new Set<string>();
  const add = (s: string | undefined) => {
    for (const m of (s ?? "").matchAll(WORD)) set.add(fold(m[0]));
  };
  for (const c of data.characters) {
    add(c.name);
    add(c.cue);
  }
  for (const i of data.items ?? []) add(i.name);
  for (const w of data.spellIgnore ?? []) set.add(fold(w));
  for (const w of options.personal) set.add(fold(w));
  return set;
}

interface Found {
  from: number;
  to: number;
  word: string;
}

/** Every word of the text that the spelling should look at. */
function collect(doc: PMNode, skip: Set<string>, lang: DocLang): Found[] {
  const out: Found[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return node.type.name !== "auto";
    let text = "";
    const marked: [number, number][] = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        // Words marked with a category (names, props…) are names: not checked.
        if (child.marks.some((m) => m.type === schema.marks.cat)) marked.push([offset, offset + child.nodeSize]);
        text += child.text;
      } else text += "\u0000".repeat(child.nodeSize);
    });
    for (const m of text.matchAll(WORD)) {
      let word = m[0];
      const start = m.index ?? 0;
      // A closing quote is not an apostrophe: "ciao'" → "ciao" (but "po'" stays).
      if (/['’]$/.test(word) && word.length > 3) word = word.slice(0, -1);
      const end = start + word.length;
      if (word.length < 2) continue;
      const before = text[start - 1] ?? "";
      const after = text[end] ?? "";
      if (/\d/.test(before) || /\d/.test(after) || before === "@" || after === "@" || /[./]\p{L}/u.test(text.slice(end, end + 2))) continue;
      if (options.ignoreCaps && word === word.toLocaleUpperCase()) continue;
      if (skip.has(fold(word))) continue;
      // English: "Ofelia's" is as right as "Ofelia".
      if (lang === "en" && skip.has(fold(word).replace(/'s$/, ""))) continue;
      if (marked.some(([a, b]) => start < b && end > a)) continue;
      out.push({ from: pos + 1 + start, to: pos + 1 + end, word });
    }
    return false;
  });
  return out;
}

function build(state: EditorState, typing: number | null): DecorationSet {
  if (!options.enabled || !spellAvailable()) return DecorationSet.empty;
  const data = getData(state.doc);
  const map = known(scriptLang(data));
  const decos: Decoration[] = [];
  for (const f of collect(state.doc, scriptWords(data), data.lang)) {
    if (map.get(f.word) !== false) continue;
    if (typing !== null && typing >= f.from && typing <= f.to) continue;
    decos.push(Decoration.inline(f.from, f.to, { class: "b-spell", "data-spell": f.word }, { spell: f.word }));
  }
  return DecorationSet.create(state.doc, decos);
}

function mapState(tr: Transaction, prev: SpellState): SpellState {
  let deco = prev.deco.map(tr.mapping, tr.doc);
  // The lines touching what changed go away until the next check.
  tr.mapping.maps.forEach((m, i) => {
    m.forEach((_oa, _ob, from, to) => {
      const later = tr.mapping.slice(i + 1);
      const a = later.map(from, -1);
      const b = later.map(to, 1);
      deco = deco.remove(deco.find(a, b));
    });
  });
  const typing = tr.selection.empty ? tr.selection.head : null;
  return { deco, typing };
}

const REFRESH = "refresh";

export const spellPlugin = new Plugin<SpellState>({
  key: spellKey,
  state: {
    init: (_c, state) => ({ deco: build(state, null), typing: null }),
    apply(tr, prev, _old, state) {
      if (tr.getMeta(spellKey) === REFRESH) return { deco: build(state, prev.typing), typing: prev.typing };
      if (tr.docChanged) return mapState(tr, prev);
      if (tr.selectionSet && prev.typing !== null) {
        // The writer left the word they were typing: it can be marked now.
        const head = tr.selection.head;
        if (Math.abs(head - prev.typing) > 1 || !tr.selection.empty) return { deco: build(state, null), typing: null };
      }
      return prev;
    },
  },
  props: {
    decorations: (state) => spellKey.getState(state)?.deco ?? null,
  },
  view(view) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let alive = true;
    const schedule = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (alive) void checkNow(view).catch((e) => console.warn("spelling", e));
      }, ms);
    };
    schedule(300);
    return {
      update(v, prevState) {
        if (v.state.doc !== prevState.doc) schedule(700);
      },
      destroy() {
        alive = false;
        if (timer) clearTimeout(timer);
      },
    };
  },
});

/** Asks the dictionary about the words not seen yet, then redraws the lines. */
export async function checkNow(view: EditorView): Promise<void> {
  if (!options.enabled || !spellAvailable()) {
    if (spellKey.getState(view.state)?.deco !== DecorationSet.empty) refreshSpelling(view);
    return;
  }
  const data = getData(view.state.doc);
  const lang = scriptLang(data);
  const map = known(lang);
  const words = [...new Set(collect(view.state.doc, scriptWords(data), data.lang).map((f) => f.word))].filter((w) => !map.has(w));
  for (let i = 0; i < words.length; i += 2000) {
    const batch = words.slice(i, i + 2000);
    const bad = new Set(await spellCheck(lang, batch));
    for (const w of batch) map.set(w, !bad.has(w));
  }
  if (!view.isDestroyed) refreshSpelling(view);
}

/** Redraws the lines (after a change of options, dictionary or ignored words). */
export function refreshSpelling(view: EditorView) {
  if (view.isDestroyed) return;
  view.dispatch(view.state.tr.setMeta(spellKey, REFRESH).setMeta("addToHistory", false));
}

/** Changes the options (from the settings) and redraws. */
export function setSpellOptions(view: EditorView | null, next: SpellOptions) {
  options = next;
  if (view) void checkNow(view).catch((e) => console.warn("spelling", e));
}

/** The misspelled word at a position, if any. */
export function spellErrorAt(state: EditorState, pos: number): SpellError | null {
  const deco = spellKey.getState(state)?.deco;
  if (!deco) return null;
  const found = deco.find(pos, pos, (spec) => typeof spec.spell === "string");
  const d = found[0];
  return d ? { from: d.from, to: d.to, word: state.doc.textBetween(d.from, d.to) } : null;
}

/** All misspelled words, in the order of the text. */
export function spellErrors(state: EditorState): SpellError[] {
  const deco = spellKey.getState(state)?.deco;
  if (!deco) return [];
  return deco
    .find(undefined, undefined, (spec) => typeof spec.spell === "string")
    .sort((a, b) => a.from - b.from)
    .map((d) => ({ from: d.from, to: d.to, word: state.doc.textBetween(d.from, d.to) }));
}

/** "Ignore all": the word is left alone in this script (kept in the file). */
export function ignoreAll(view: EditorView, word: string) {
  const data = getData(view.state.doc);
  const list = data.spellIgnore ?? [];
  if (list.some((w) => fold(w) === fold(word))) return;
  view.dispatch(view.state.tr.setDocAttribute("data", { ...data, spellIgnore: [...list, word] }).setMeta(spellKey, REFRESH));
}

/** Replaces one occurrence (keeps the marks of the word). */
export function replaceWord(view: EditorView, e: SpellError, by: string) {
  const marks = view.state.doc.resolve(e.from + 1).marks();
  view.dispatch(view.state.tr.replaceWith(e.from, e.to, schema.text(by, marks)).scrollIntoView());
}

/** "Change all": every occurrence of the word, as a whole word, in one step. */
export function replaceAll(view: EditorView, word: string, by: string): number {
  const tr = view.state.tr;
  const hits: SpellError[] = [];
  const re = new RegExp(`(?<![\\p{L}\\p{M}'’])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{M}])`, "gu");
  view.state.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    for (const m of (node.text ?? "").matchAll(re)) hits.push({ from: pos + (m.index ?? 0), to: pos + (m.index ?? 0) + word.length, word });
    return false;
  });
  for (const h of hits.reverse()) {
    const marks = tr.doc.resolve(h.from + 1).marks();
    tr.replaceWith(h.from, h.to, schema.text(by, marks));
  }
  if (hits.length) view.dispatch(tr);
  return hits.length;
}
