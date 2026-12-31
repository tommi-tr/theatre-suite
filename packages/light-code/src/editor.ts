import { FUNCTIONS, LIBRARY, VALUES, type Fn, type Param } from "./library";
import { PAD_WORDS, STICK_WORDS } from "./pad";
import { TARGET_WORDS, tokenize, type Token } from "./parse";
import { COLORS } from "./values";

/** Help while writing, for any editor (Granvelo, the website): colours of the words, what can come next, tidy pasting. */

export type Ink = "plain" | "note" | "number" | "color" | "text" | "function" | "value" | "light" | "name" | "bad";
export interface Piece {
  text: string;
  ink: Ink;
  /** The colour a word stands for (`red`, `#ff8000`), to show it. */
  sample?: string;
}

const inkOf = (x: Token): Ink => {
  switch (x.kind) {
    case "comment":
      return "note";
    case "number":
      return "number";
    case "color":
      return "color";
    case "string":
      return "text";
    case "bad":
      return "bad";
    case "name":
      return x.text in COLORS ? "color" : FUNCTIONS.has(x.text) ? "function" : x.text in TARGET_WORDS ? "light" : x.text in VALUES || (PAD_WORDS as readonly string[]).includes(x.text) ? "value" : "name";
    default:
      return "plain";
  }
};

/** The source in coloured pieces; put together again they are the source, character by character. */
export function highlight(source: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  const tokens = tokenize(source);
  for (const [i, x] of tokens.entries()) {
    if (x.end <= x.start) continue;
    if (x.start > at) out.push({ text: source.slice(at, x.start), ink: "plain" });
    const text = source.slice(x.start, x.end);
    // `red = 4s` in the brackets of a function is a characteristic, not the colour.
    const ink = x.kind === "name" && tokens[i + 1]?.text === "=" ? "name" : inkOf(x);
    out.push(ink === "color" ? { text, ink, sample: COLORS[x.text] ?? text } : { text, ink });
    at = x.end;
  }
  if (at < source.length) out.push({ text: source.slice(at), ink: "plain" });
  return out;
}

export interface Hint {
  /** What is written when it is chosen. */
  insert: string;
  /** What is shown. */
  label: string;
  /** How many letters from the end the cursor stops (inside the brackets). */
  back: number;
}

export interface Help {
  /** The function whose brackets the cursor is in, or the one being written. */
  fn: Fn | null;
  /** Its characteristic being written. */
  param: Param | null;
  hints: Hint[];
  /** The part of the source a hint takes the place of. */
  from: number;
  to: number;
}

/** What of the hands a characteristic can be (the letters of the keyboard are too many to list); empty when it is something else. */
const controls = (p: Param): readonly string[] => (p.type === "button" ? [...PAD_WORDS, "click"] : p.type === "stick" ? STICK_WORDS : []);

const word = (s: string): Hint => ({ insert: s, label: s, back: 0 });

/** What can be written where the cursor is: lights on the left of the =, functions and colours on the right, characteristics in the brackets. */
export function helpAt(source: string, cursor: number, known: { groups?: readonly string[]; lights?: string } = {}): Help {
  const lineStart = source.lastIndexOf("\n", cursor - 1) + 1;
  const tokens = tokenize(source.slice(0, cursor)).filter((x) => x.end > x.start && x.kind !== "newline");
  const note = tokens.at(-1)?.kind === "comment" && tokens.at(-1)!.end === cursor;
  const last = tokens.at(-1);
  const typing = last?.kind === "name" && last.end === cursor ? last : null;
  const from = typing ? typing.start : cursor;
  const start = typing?.text ?? "";
  // The brackets still open before the cursor, each with the word in front of it.
  const open: { name: string; at: number; used: Set<string>; param: string | null }[] = [];
  let equals = false;
  tokens.forEach((x, k) => {
    if (x.kind !== "op") return;
    if (x.text === "(") open.push({ name: tokens[k - 1]?.kind === "name" ? tokens[k - 1].text : "", at: x.start, used: new Set(), param: null });
    else if (x.text === ")") open.pop();
    else if (x.text === "=" && !open.length) equals = x.start >= lineStart || equals;
    else if (x.text === "=" && tokens[k - 1]?.kind === "name") {
      const top = open.at(-1)!;
      top.param = tokens[k - 1].text;
      top.used.add(top.param);
    } else if (x.text === "," && open.length) open.at(-1)!.param = null;
  });
  // A formula may go on in the lines below only inside brackets: a new line starts from the left again.
  if (!open.length) equals = tokens.some((x) => x.start >= lineStart && x.kind === "op" && x.text === "=");
  const top = open.at(-1);
  const fn = (typing && equals ? FUNCTIONS.get(start) : undefined) ?? (top ? FUNCTIONS.get(top.name) : undefined) ?? null;
  const inside = top ? (FUNCTIONS.get(top.name) ?? null) : null;
  const param = inside && top!.param ? (inside.params.find((p) => p.name === top!.param) ?? null) : null;
  const nothing: Help = { fn, param, hints: [], from, to: cursor };
  if (note) return { ...nothing, fn: null };

  let all: Hint[];
  if (!equals && (!top || top.name in TARGET_WORDS)) {
    if (top) return { ...nothing, hints: top.name.startsWith("group") ? (known.groups ?? []).map((g) => word(`"${g}"`)) : [] };
    if (last && !typing && last.start >= lineStart && last.text === ")") return { ...nothing, hints: [word(" = ")] };
    all = [
      ...(known.lights ? [{ insert: `light(${known.lights}) = `, label: `light(${known.lights})`, back: 0 }] : []),
      { insert: "light() = ", label: "light(…)", back: 4 },
      ...(known.groups ?? []).map((g) => ({ insert: `group("${g}") = `, label: `group("${g}")`, back: 0 })),
      { insert: "all = ", label: "all", back: 0 },
      { insert: "dmx() = ", label: "dmx(…)", back: 4 },
    ];
  } else if (!typing && last && last.start >= lineStart && (last.text === ")" || ["number", "color", "name"].includes(last.kind))) {
    // After something finished only another sign can come.
    return { ...nothing, hints: last.end < cursor || last.text === ")" ? [{ insert: " + ", label: "+", back: 0 }, { insert: " * ", label: "*", back: 0 }] : [] };
  } else {
    const names = [...source.matchAll(/^[ \t]*([\p{L}_][\p{L}\p{N}_]*)[ \t]*(\([^()\n]*\))?[ \t]*=/gmu)].map((m) => ({ name: m[1].toLowerCase(), call: !!m[2] })).filter((x) => !(x.name in TARGET_WORDS));
    const params = inside && !top!.param ? inside.params.filter((p) => !top!.used.has(p.name)) : [];
    // Which button, which stick: they are written without a name, once.
    const chosen = !!top && tokens.some((x) => x !== typing && x.start > top.at && inside?.params.some((p) => controls(p).includes(x.text)));
    const colorsFirst = param?.type === "color" || param?.type === "colors";
    const colors = Object.keys(COLORS).map(word);
    const calls = LIBRARY.map((f): Hint => ({ insert: `${f.name}()`, label: f.name, back: 1 }));
    all = [
      ...params.filter((p) => !controls(p).length).map((p): Hint => (p.type === "flag" ? word(p.name) : { insert: `${p.name}=`, label: `${p.name}=`, back: 0 })),
      ...(param ? controls(param) : chosen ? [] : params.flatMap(controls)).map(word),
      ...(colorsFirst ? colors : []),
      ...(param && !colorsFirst ? [] : [...new Map(names.map((x) => [x.name, x.call ? { insert: `${x.name}()`, label: x.name, back: 1 } : word(x.name)])).values()]),
      ...(params.length && !start ? [] : param && !start ? [] : calls),
      ...(colorsFirst || (params.length && !start) || (param && !start) ? [] : colors),
      ...(start ? Object.keys(VALUES).map(word) : []),
    ];
  }
  const fits = start ? [...all.filter((h) => h.label.startsWith(start) && h.label !== start), ...all.filter((h) => start.length > 1 && !h.label.startsWith(start) && h.label.includes(start))] : all;
  return { ...nothing, hints: fits };
}

/** Writes a hint in the source: the new text and where the cursor goes. An opening bracket already there is not doubled. */
export function writeHint(source: string, help: Pick<Help, "from" | "to">, hint: Hint): { source: string; cursor: number } {
  const after = source.slice(help.to);
  const text = hint.insert.endsWith("()") && after.startsWith("(") ? hint.insert.slice(0, -2) : hint.insert;
  const back = text === hint.insert ? hint.back : 0;
  return { source: source.slice(0, help.from) + text + after, cursor: help.from + text.length - back };
}

/**
 * Text pasted from a chat: only the code. When there are blocks between ``` they are taken (the words around are not
 * code); otherwise the text stays as it is.
 */
export function cleanPaste(text: string): string {
  const t = text.replace(/\r\n?/g, "\n");
  const blocks = [...t.matchAll(/```[^\n`]*\n([\s\S]*?)(?:\n[ \t]*```|$)/g)].map((m) => m[1]);
  return blocks.length ? blocks.join("\n") : t.replace(/^`([^`\n]+)`$/, "$1");
}

/** Lights as they are written: [1, 2, 3, 5] → "1-3, 5". */
export function writeNumbers(numbers: readonly number[]): string {
  const list = [...new Set(numbers)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < list.length; ) {
    let j = i;
    while (list[j + 1] === list[j] + 1) j++;
    out.push(j - i >= 2 ? `${list[i]}-${list[j]}` : list.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return out.join(", ");
}
