import { strFromU8, strToU8 } from "fflate";
import { pageLines, relocate, words, wordSimilarity, type PageText, type Relocation, type ScriptAnchor, type ScriptIndex } from "../model/anchor";

/**
 * Which line of the Bardo script is where. Cue lays the script out as a PDF and puts this list inside it as an
 * attachment: when the script is updated in Bardo, a GO goes back to the same line (its id never changes) even if the
 * text around it, or the line itself, was rewritten.
 */
export interface ScriptLine {
  /** The id Bardo gave to it ("" for a paragraph, which has none). */
  id: string;
  /** act, tableau, scene, speech, direction, paragraph, section, auto. */
  kind: string;
  /** Who speaks, or "Scena seconda". */
  name: string;
  text: string;
  /** Where it starts and ends: page (from 1) and height (0 top … 1 bottom). */
  page: number;
  y: number;
  endPage: number;
  endY: number;
  /** The lights, sounds and videos marked in it (Bardo's categories), in order: proposals of GOs. */
  cues?: LineCue[];
}

export interface LineCue {
  dept: "light" | "audio" | "video";
  /** The entry of the category ("Temporale"), and the words marked in the text. */
  name: string;
  text: string;
}

export const LINES_FILE = "cue-lines.json";
const FORMAT = "cue-lines";

const round = (v: number) => Math.round(v * 1e5) / 1e5;

export const writeLines = (lines: ScriptLine[]): Uint8Array => strToU8(JSON.stringify({ format: FORMAT, formatVersion: 1, lines: lines.map((l) => ({ ...l, y: round(l.y), endY: round(l.endY) })) }));

/** The list read back (null: not there, or not readable: the text alone is used). */
export function readLines(data: Uint8Array | null | undefined): ScriptLine[] | null {
  if (!data) return null;
  try {
    const f = JSON.parse(strFromU8(data)) as { format?: unknown; lines?: unknown };
    if (f?.format !== FORMAT || !Array.isArray(f.lines)) return null;
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    return (f.lines as Record<string, unknown>[])
      .filter((l) => l && typeof l === "object")
      .map((l): ScriptLine => {
        const cues = (Array.isArray(l.cues) ? (l.cues as Record<string, unknown>[]) : [])
          .filter((c) => c && (c.dept === "light" || c.dept === "audio" || c.dept === "video"))
          .map((c) => ({ dept: c.dept as LineCue["dept"], name: str(c.name), text: str(c.text) }));
        return { id: str(l.id), kind: str(l.kind), name: str(l.name), text: str(l.text), page: num(l.page, 1), y: num(l.y, 0), endPage: num(l.endPage, num(l.page, 1)), endY: num(l.endY, 1), ...(cues.length ? { cues } : {}) };
      });
  } catch {
    return null;
  }
}

/** The line at a point of the script: the one that contains it, or the last that starts above it. */
export function lineAt(lines: readonly ScriptLine[], page: number, y: number): number {
  let found = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.page > page || (l.page === page && l.y > y + 0.002)) break;
    found = i;
  }
  // Between two lines, nearer to the next one.
  const next = lines[found + 1];
  const here = lines[found];
  if (next?.page === page && (!here || here.endPage < page || (here.endY < y && next.y - y < y - here.endY))) return found + 1;
  return found;
}

/* ------------------------------------------------------------------ */
/* What changed                                                         */
/* ------------------------------------------------------------------ */

export interface LineChange {
  kind: "added" | "removed" | "changed";
  line: ScriptLine;
  /** changed: how it was. */
  old?: ScriptLine;
}

/** "AMLETO: …" on one line. */
export const lineText = (l: Pick<ScriptLine, "name" | "text">): string => [l.name, l.text].filter(Boolean).join(": ").replace(/\s+/g, " ").trim();
const same = (a: ScriptLine, b: ScriptLine) => lineText(a) === lineText(b);
/** The parts of the script that are lines of the show (not the title page, the lists, the free paragraphs without an id). */
const counted = (l: ScriptLine) => l.id !== "" && l.kind !== "auto";

/** The lines added, removed and rewritten, in the order of the script. */
export function changedLines(before: readonly ScriptLine[], after: readonly ScriptLine[]): LineChange[] {
  const old = new Map(before.filter(counted).map((l) => [l.id, l]));
  const now = new Set(after.filter(counted).map((l) => l.id));
  const out: LineChange[] = [];
  const removedAfter = new Map<string, ScriptLine[]>();
  let anchor = "";
  for (const l of before.filter(counted)) {
    if (now.has(l.id)) anchor = l.id;
    else removedAfter.set(anchor, [...(removedAfter.get(anchor) ?? []), l]);
  }
  const removed = (id: string) => (removedAfter.get(id) ?? []).forEach((line) => out.push({ kind: "removed", line }));
  removed("");
  for (const l of after.filter(counted)) {
    const o = old.get(l.id);
    if (!o) out.push({ kind: "added", line: l });
    else if (!same(o, l)) out.push({ kind: "changed", line: l, old: o });
    removed(l.id);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Finding an anchor again                                              */
/* ------------------------------------------------------------------ */

export interface LineRelocation extends Relocation {
  /** Why it is worth a look: its line was rewritten, or is no longer in the script. */
  why?: "changed" | "removed";
}

/** The rows of text of a line, as they are on the pages. */
export function rowsOf(line: ScriptLine, pages: ReadonlyMap<number, PageText>): { page: number; y: number; x: number; words: string[] }[] {
  const rows: { page: number; y: number; x: number; words: string[] }[] = [];
  for (let p = line.page; p <= line.endPage; p++) {
    for (const r of pageLines(pages.get(p)?.items ?? [])) {
      const after = p > line.page || r.y >= line.y - 0.001;
      const before = p < line.endPage || r.y <= line.endY + 0.001;
      if (after && before) rows.push({ page: p, y: r.y, x: r.x, words: words(r.text) });
    }
  }
  return rows;
}

/** The place inside a line of the new script where the text of the anchor is (or the same height in it, if rewritten). */
function placeIn(anchor: ScriptAnchor, old: ScriptLine, line: ScriptLine, pages: ReadonlyMap<number, PageText>): ScriptAnchor {
  const q = words(anchor.quote);
  const rows = rowsOf(line, pages);
  const depth = (l: ScriptLine, page: number, y: number) => page - l.page + y - l.y;
  const height = Math.max(0.001, depth(old, old.endPage, old.endY));
  const share = Math.min(1, Math.max(0, depth(old, anchor.page, anchor.y) / height));
  let best = -1;
  let score = -1;
  rows.forEach((r, i) => {
    const s = (q.length ? wordSimilarity(q, r.words) : 0) - 0.05 * Math.abs((i + 0.5) / rows.length - share);
    if (s > score) [best, score] = [i, s];
  });
  if (best >= 0 && score < 0.4) best = Math.min(rows.length - 1, Math.floor(share * rows.length));
  const to = rows[best] ?? { page: line.page, y: line.y, x: anchor.x ?? 0 };
  return { ...anchor, page: to.page, y: to.y };
}

/**
 * An anchor in the updated script: on the same line by its id; if the line is gone, by its text elsewhere, or else at the
 * nearest line before it that is still there (to be checked). `before` null: the old script does not say its lines.
 */
export function relocateByLine(anchor: ScriptAnchor, before: readonly ScriptLine[] | null, after: readonly ScriptLine[], pages: ReadonlyMap<number, PageText>, index: ScriptIndex): LineRelocation {
  const byText = relocate(anchor, index);
  if (!before) return byText;
  const at = lineAt(before, anchor.page, anchor.y);
  const old = before[at];
  if (!old) return byText;
  const now = new Map(after.filter((l) => l.id).map((l) => [l.id, l]));
  const line = old.id ? now.get(old.id) : undefined;
  if (line) {
    const to = placeIn(anchor, old, line, pages);
    const unchanged = same(old, line);
    const alike = unchanged ? 1 : wordSimilarity(words(lineText(old)), words(lineText(line)));
    return { status: "sure", confidence: unchanged ? 1 : Math.max(0.5, Math.round(alike * 1000) / 1000), candidates: [{ anchor: to, score: 1 }], anchor: to, ...(unchanged ? {} : { why: "changed" as const }) };
  }
  if (!old.id || byText.status === "sure") return byText;
  for (let i = at - 1; i >= 0; i--) {
    const near = now.get(before[i].id);
    if (!before[i].id || !near) continue;
    const to: ScriptAnchor = { ...anchor, page: near.endPage, y: Math.max(near.endPage === near.page ? near.y : 0, near.endY - 0.005) };
    // What the text suggests comes after: a line with the same words may just be another one.
    const others = byText.candidates.filter((c) => c.score > 0.5).slice(0, 2);
    return { status: "unsure", confidence: 0.5, candidates: [{ anchor: to, score: 0.5 }, ...others], anchor: to, why: "removed" };
  }
  return { ...byText, why: "removed" };
}
