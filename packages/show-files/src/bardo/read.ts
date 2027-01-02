import { normalizeFormat } from "./format";
import { defaultCategories, emptyData, newId } from "./defaults";
import { docNode, type DocNode } from "./node";
import type { DocData, DocLang } from "./types";

/**
 * Reading a `.bardo` file (the format is described in apps/bardo/src/model/file.ts) without the editor: Bardo builds its
 * document on these functions, the other apps (Cue) read the script with `parseBardo`. What this version does not know
 * becomes plain text, it never makes the file unreadable.
 */

/** Paragraph-like blocks (with text inside) and single objects of a script. A test in Bardo keeps them equal to its schema. */
export const TEXT_BLOCKS: ReadonlySet<string> = new Set(["paragraph", "section", "speech", "direction"]);
export const ATOM_BLOCKS: ReadonlySet<string> = new Set(["act", "tableau", "scene", "auto", "page_break"]);
export const INLINE_MARKS: ReadonlySet<string> = new Set(["cat", "inline_dir", "note", "strong", "em", "underline", "color", "highlight", "fontsize", "font", "caps"]);

/**
 * Fills missing fields (older or partly damaged files) with sensible values.
 * Fields this version does not know are kept as they are, so that a file
 * written by a newer Bardo loses nothing when it is saved again here.
 */
export function normalizeData(raw: unknown): DocData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<DocData> & Record<string, unknown>;
  const lang: DocLang = r.lang === "en" ? "en" : "it";
  const def = emptyData(lang);
  const arr = <T,>(v: unknown, f: (x: Record<string, unknown>) => T | null): T[] =>
    Array.isArray(v) ? (v.map((x) => (x && typeof x === "object" ? f(x as Record<string, unknown>) : null)).filter(Boolean) as T[]) : [];
  const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
  const cats = arr(r.categories, (c) => (typeof c.id === "string" && c.id ? { ...c, id: c.id, name: str(c.name, c.id), icon: (str(c.icon, "tag") as DocData["categories"][number]["icon"]), builtin: !!c.builtin } : null));
  // Built-in categories are always there.
  for (const b of defaultCategories(lang)) if (!cats.some((c) => c.id === b.id)) cats.push(b);
  const printed = r.printed && typeof r.printed === "object" && Array.isArray((r.printed as { pages?: unknown }).pages) ? (r.printed as DocData["printed"]) : undefined;
  const spellIgnore = Array.isArray(r.spellIgnore) ? (r.spellIgnore as unknown[]).filter((x): x is string => typeof x === "string") : undefined;
  const english = r.english === "us" || r.english === "gb" ? r.english : undefined;
  const { printed: _p, spellIgnore: _s, english: _e, ...rest } = r;
  void _p;
  void _s;
  void _e;
  return {
    ...rest,
    lang,
    ...(english ? { english } : {}),
    meta: {
      ...(r.meta && typeof r.meta === "object" ? r.meta : {}),
      title: str(r.meta?.title),
      subtitle: str(r.meta?.subtitle),
      basedOn: str(r.meta?.basedOn),
      authors: str(r.meta?.authors),
      translation: str(r.meta?.translation),
    },
    characters: arr(r.characters, (c) => (typeof c.id === "string" && c.id ? { ...c, id: c.id, name: str(c.name), short: str(c.short), long: str(c.long), actor: str(c.actor), ...(typeof c.cue === "string" ? { cue: c.cue } : {}) } : null)),
    cast: arr(r.cast, (c) => ({ ...c, id: str(c.id) || newId("role"), role: str(c.role), people: str(c.people) })),
    categories: cats,
    items: arr(r.items, (c) => (typeof c.id === "string" && c.id && typeof c.cat === "string" ? { ...c, id: c.id, cat: c.cat, name: str(c.name), description: str(c.description) } : null)),
    notes: arr(r.notes, (c) => (typeof c.id === "string" && c.id ? { ...c, id: c.id, text: str(c.text), author: str(c.author), created: str(c.created) } : null)),
    version: str(r.version, def.version),
    versionLabel: str(r.versionLabel, def.versionLabel),
    format: normalizeFormat(r.format),
    sends: arr(r.sends, (c) => ({ at: str(c.at), version: str(c.version), format: str(c.format), audience: str(c.audience) })),
    ...(printed ? { printed } : {}),
    ...(spellIgnore ? { spellIgnore } : {}),
  };
}

type JsonNode = { type?: unknown; attrs?: unknown; content?: unknown; marks?: unknown; text?: unknown };

/** Text inside a piece of JSON content (for elements this version does not know). */
function jsonText(n: JsonNode): string {
  if (typeof n.text === "string") return n.text;
  return Array.isArray(n.content) ? n.content.map((c) => (c && typeof c === "object" ? jsonText(c as JsonNode) : "")).join("") : "";
}

/** Inline content: unknown marks are dropped, unknown inline nodes become their text. */
function cleanInlineJson(content: unknown): unknown[] {
  if (!Array.isArray(content)) return [];
  const out: unknown[] = [];
  for (const c of content) {
    if (!c || typeof c !== "object") continue;
    const n = c as JsonNode;
    const marks = Array.isArray(n.marks) ? n.marks.filter((m) => m && typeof m === "object" && typeof (m as { type?: unknown }).type === "string" && INLINE_MARKS.has((m as { type: string }).type)) : undefined;
    if (n.type === "text") {
      if (typeof n.text === "string" && n.text) out.push({ ...n, marks });
    } else if (n.type === "hard_break") out.push({ ...n, marks });
    else {
      const text = jsonText(n);
      if (text) out.push({ type: "text", text });
    }
  }
  return out;
}

/**
 * Makes the content readable by this version: elements written by a newer
 * Bardo that this one does not know become plain text (or are left out),
 * instead of making the whole file unreadable.
 */
export function sanitizeContent(content: unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const c of content) {
    if (!c || typeof c !== "object") continue;
    const n = c as JsonNode;
    if (typeof n.type === "string" && TEXT_BLOCKS.has(n.type)) out.push({ ...n, content: cleanInlineJson(n.content) });
    else if (typeof n.type === "string" && ATOM_BLOCKS.has(n.type)) out.push({ ...n, content: undefined });
    else {
      const text = jsonText(n);
      if (text.trim()) out.push({ type: "paragraph", content: [{ type: "text", text }] });
    }
  }
  return out;
}

export type BardoProblem = "not-json" | "not-bardo" | "damaged";
export class BardoReadError extends Error {
  constructor(public problem: BardoProblem) {
    super(problem);
    this.name = "BardoReadError";
  }
}

export interface BardoScript {
  /** The document, with its data in `attrs.data`. */
  doc: DocNode;
  data: DocData;
  /** Written by a newer Bardo: what this version does not know is shown as plain text. */
  newer: boolean;
}

/** The current text of a `.bardo` file (the earlier versions inside it are not read). */
export function parseBardo(text: string): BardoScript {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BardoReadError("not-json");
  }
  const f = raw as { format?: unknown; formatVersion?: unknown; data?: unknown; content?: unknown } | null;
  if (!f || typeof f !== "object" || f.format !== "bardo") throw new BardoReadError("not-bardo");
  const data = normalizeData(f.data);
  const content = sanitizeContent(Array.isArray(f.content) ? f.content : []);
  return { doc: docNode({ type: "doc", attrs: { data }, content }), data, newer: typeof f.formatVersion === "number" && f.formatVersion > 1 };
}
