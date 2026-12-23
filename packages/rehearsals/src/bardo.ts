import type { Character, Lang, Scene } from "./types";

/* Reading of a `.bardo` script (format 1). It runs in the browser: the text of the play never
 * leaves the computer, only names of acts, scenes and characters and an estimated time do. */

export interface BardoScene {
  bardoId: string;
  name: string;
  act: string;
  characterIds: string[];
  words: number;
}

export interface BardoScript {
  title: string;
  characters: Array<{ bardoId: string; name: string }>;
  scenes: BardoScene[];
}

export class BardoReadError extends Error {
  problem: "not-bardo" | "newer" | "empty";
  constructor(problem: "not-bardo" | "newer" | "empty") {
    super(problem);
    this.problem = problem;
  }
}

const str = (v: unknown, max = 120): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

const ROMAN: Array<[number, string]> = [
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];
function roman(n: number): string {
  let out = "";
  for (const [v, s] of ROMAN) while (n >= v) {
    out += s;
    n -= v;
  }
  return out;
}

function textOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: unknown; content?: unknown };
  if (typeof n.text === "string") return n.text;
  return Array.isArray(n.content) ? n.content.map(textOf).join(" ") : "";
}

/** A scene's cast is whoever speaks in it plus the silent characters on stage. */
export function readBardo(text: string, lang: Lang): BardoScript {
  let f: unknown;
  try {
    f = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new BardoReadError("not-bardo");
  }
  if (!f || typeof f !== "object" || (f as { format?: unknown }).format !== "bardo") throw new BardoReadError("not-bardo");
  const file = f as { formatVersion?: unknown; data?: unknown; content?: unknown };
  if (typeof file.formatVersion === "number" && file.formatVersion > 1) throw new BardoReadError("newer");
  const data = (file.data && typeof file.data === "object" ? file.data : {}) as Record<string, unknown>;
  const meta = (data.meta && typeof data.meta === "object" ? data.meta : {}) as Record<string, unknown>;
  const characters: BardoScript["characters"] = [];
  const known = new Set<string>();
  for (const c of Array.isArray(data.characters) ? data.characters : []) {
    if (!c || typeof c !== "object") continue;
    const x = c as Record<string, unknown>;
    const id = str(x.id, 100);
    const name = str(x.name, 80);
    if (id && name && !known.has(id)) {
      known.add(id);
      characters.push({ bardoId: id, name });
    }
  }
  const scenes: BardoScene[] = [];
  let acts = 0;
  let act = "";
  let cur: BardoScene | null = null;
  const add = (id: unknown) => {
    if (cur && typeof id === "string" && known.has(id) && !cur.characterIds.includes(id)) cur.characterIds.push(id);
  };
  const actWord = lang === "it" ? "Atto" : "Act";
  const sceneWord = lang === "it" ? "Scena" : "Scene";
  for (const node of Array.isArray(file.content) ? file.content : []) {
    if (!node || typeof node !== "object") continue;
    const n = node as { type?: unknown; attrs?: Record<string, unknown> };
    const attrs = n.attrs ?? {};
    if (n.type === "act") {
      acts += 1;
      const title = str(attrs.title, 60);
      act = `${actWord} ${roman(acts)}${title ? ` · ${title}` : ""}`;
      cur = null;
    } else if (n.type === "scene") {
      const num = scenes.length + 1;
      const title = str(attrs.title, 80);
      cur = { bardoId: str(attrs.id, 100) || `scene-${num}`, name: `${sceneWord} ${num}${title ? ` · ${title}` : ""}`, act, characterIds: [], words: 0 };
      scenes.push(cur);
      for (const id of Array.isArray(attrs.silent) ? attrs.silent : []) add(id);
    } else if (cur) {
      if (n.type === "speech") add(attrs.speaker);
      const t = textOf(node).trim();
      if (t) cur.words += t.split(/\s+/).length;
    }
  }
  if (scenes.length === 0 && characters.length === 0) throw new BardoReadError("empty");
  return { title: str(meta.title), characters, scenes };
}

/** Rehearsal time from the length of the text: about three times the reading time, 15 to 180 minutes. */
export function rehearsalMinutes(words: number): number {
  return Math.max(15, Math.min(180, Math.round(((words / 140) * 3) / 5) * 5));
}

export interface ScenesAndCharacters {
  characters: Character[];
  scenes: Scene[];
}

export interface BardoMerge extends ScenesAndCharacters {
  added: { scenes: number; characters: number };
  updated: number;
  /** Scenes that are no longer in the script: kept, now as if typed by hand. */
  detached: number;
}

/**
 * Brings the scenes and characters of a script into the session. They are matched by their Bardo
 * id, not by name: reading a corrected script again keeps times, minutes and "welcome" marks.
 */
export function mergeBardo(now: ScenesAndCharacters, script: BardoScript, newId: () => string): BardoMerge {
  const characters = [...now.characters];
  const byBardo = new Map(characters.filter((c) => c.bardoId).map((c) => [c.bardoId, c.id]));
  const added = { scenes: 0, characters: 0 };
  for (const bc of script.characters) {
    const id = byBardo.get(bc.bardoId);
    if (id) {
      const i = characters.findIndex((c) => c.id === id);
      characters[i] = { ...characters[i], name: bc.name };
      continue;
    }
    // A character typed by hand with the same name is the same character.
    const same = characters.findIndex((c) => !c.bardoId && c.name.trim().toLowerCase() === bc.name.toLowerCase());
    if (same >= 0) {
      characters[same] = { ...characters[same], name: bc.name, bardoId: bc.bardoId };
      byBardo.set(bc.bardoId, characters[same].id);
      continue;
    }
    const c: Character = { id: newId(), name: bc.name, bardoId: bc.bardoId };
    characters.push(c);
    byBardo.set(bc.bardoId, c.id);
    added.characters += 1;
  }
  const inScript = new Set(script.scenes.map((s) => s.bardoId));
  let detached = 0;
  let updated = 0;
  const scenes = now.scenes.map((s) => {
    if (!s.bardoId || inScript.has(s.bardoId)) return s;
    detached += 1;
    return { ...s, bardoId: "" };
  });
  for (const bs of script.scenes) {
    const cast = bs.characterIds.map((id) => byBardo.get(id)).filter((x): x is string => !!x);
    const i = scenes.findIndex((s) => s.bardoId === bs.bardoId);
    if (i < 0) {
      scenes.push({ id: newId(), name: bs.name, act: bs.act, needed: cast, welcome: [], minutes: rehearsalMinutes(bs.words), times: 1, bardoId: bs.bardoId });
      added.scenes += 1;
      continue;
    }
    const s = scenes[i];
    const welcome = s.welcome.filter((c) => cast.includes(c));
    const needed = cast.filter((c) => !welcome.includes(c));
    if (s.name !== bs.name || s.act !== bs.act || [...s.needed].sort().join() !== [...needed].sort().join()) updated += 1;
    scenes[i] = { ...s, name: bs.name, act: bs.act, needed, welcome };
  }
  return { characters, scenes, added, updated, detached };
}
