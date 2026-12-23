import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import type { Node as PMNode } from "prosemirror-model";
import { normalizeData, sanitizeContent } from "@theatre-suite/show-files/bardo/read";
import { newId } from "./defaults";
import { schema, ID_NODES } from "./schema";
import type { DocData } from "./types";

export { normalizeData, sanitizeContent };

/**
 * The .bardo file: readable JSON.
 * - `data`: title, characters, categories, format… (everything that is not running text)
 * - `content`: the text, as ProseMirror JSON
 * - `versions`: earlier versions kept inside the file, compressed (gzip + base64).
 *   They are never exported: Word and PDF copies contain only the current text.
 *
 * Compatibility, from version 0.3 on: the format only grows. New things are
 * added as new optional fields (never renamed or removed), `formatVersion`
 * stays 1, and every version opens files of newer ones, keeping the fields it
 * does not know and showing unknown elements as plain text.
 */
export const FILE_FORMAT_VERSION = 1;

export interface SavedVersion {
  number: string;
  label: string;
  savedAt: string;
  /** gzip + base64 of { data, content }. */
  gz: string;
  words: number;
}

export interface BardoFile {
  format: "bardo";
  formatVersion: number;
  app: string;
  savedAt: string;
  data: DocData;
  content: unknown[];
  versions: SavedVersion[];
}

export class BardoFileError extends Error {}

function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

function base64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Gives a fresh id to elements that lost it or share it with another one. */
export function fixIds(doc: PMNode): PMNode {
  const seen = new Set<string>();
  let changed = false;
  const blocks: PMNode[] = [];
  doc.forEach((node) => {
    if (ID_NODES.has(node.type.name)) {
      const id = node.attrs.id as string;
      if (!id || seen.has(id)) {
        changed = true;
        const prefix = { act: "act", tableau: "tab", scene: "scene", speech: "sp", direction: "dir", auto: "auto" }[node.type.name] ?? "el";
        const fresh = newId(prefix);
        seen.add(fresh);
        blocks.push(node.type.create({ ...node.attrs, id: fresh }, node.content, node.marks));
        return;
      }
      seen.add(id);
    }
    blocks.push(node);
  });
  return changed ? doc.type.create(doc.attrs, blocks) : doc;
}

export function docFromParts(data: DocData, content: unknown[]): PMNode {
  const clean = sanitizeContent(content);
  const empty = [{ type: "direction", attrs: { id: newId("dir") } }];
  try {
    const doc = schema.nodeFromJSON({ type: "doc", attrs: { data }, content: clean.length ? clean : empty });
    doc.check();
    return fixIds(doc);
  } catch {
    // One damaged element must not cost the whole script: keep every block that can be read.
    const blocks: PMNode[] = [];
    for (const b of clean) {
      try {
        const node = schema.nodeFromJSON(b);
        node.check();
        blocks.push(node);
      } catch {
        /* left out */
      }
    }
    if (!blocks.length) blocks.push(schema.nodeFromJSON(empty[0]));
    return fixIds(schema.nodes.doc.create({ data }, blocks));
  }
}

function docContent(doc: PMNode): unknown[] {
  const json = doc.toJSON() as { content?: unknown[] };
  return json.content ?? [];
}

export function serialize(doc: PMNode, versions: SavedVersion[], appName: string): string {
  const file: BardoFile = {
    format: "bardo",
    formatVersion: FILE_FORMAT_VERSION,
    app: appName,
    savedAt: new Date().toISOString(),
    data: doc.attrs.data as DocData,
    content: docContent(doc),
    versions,
  };
  return JSON.stringify(file, null, 1);
}

export interface ParsedFile {
  doc: PMNode;
  versions: SavedVersion[];
  /** Written by a newer Bardo: what this version does not know may be missing. */
  newer: boolean;
}

export function parse(text: string): ParsedFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BardoFileError("not-json");
  }
  const f = raw as Partial<BardoFile>;
  if (!f || f.format !== "bardo") throw new BardoFileError("not-bardo");
  // A file of a newer Bardo is opened anyway: what this version does not know is kept or shown as text.
  const newer = typeof f.formatVersion === "number" && f.formatVersion > FILE_FORMAT_VERSION;
  const data = normalizeData(f.data);
  let doc: PMNode;
  try {
    doc = docFromParts(data, Array.isArray(f.content) ? f.content : []);
  } catch {
    throw new BardoFileError("damaged");
  }
  const versions = Array.isArray(f.versions)
    ? f.versions.filter((v): v is SavedVersion => !!v && typeof v === "object" && typeof (v as SavedVersion).gz === "string")
    : [];
  return { doc, versions, newer };
}

/** Packs the current text as an earlier version (kept inside the file). */
export function makeVersion(doc: PMNode, number: string, label: string, words: number): SavedVersion {
  const payload = JSON.stringify({ data: doc.attrs.data, content: docContent(doc) });
  return { number, label, savedAt: new Date().toISOString(), gz: bytesToBase64(gzipSync(strToU8(payload), { level: 9 })), words };
}

export function openVersion(v: SavedVersion): PMNode {
  const payload = JSON.parse(strFromU8(gunzipSync(base64ToBytes(v.gz)))) as { data: unknown; content: unknown[] };
  return docFromParts(normalizeData(payload.data), Array.isArray(payload.content) ? payload.content : []);
}

/** Next version number: "2.3" → "2.4"; "3" → "3.1". */
export function nextVersion(v: string): string {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(v.trim());
  if (!m) return "1.0";
  const major = Number(m[1]);
  const minor = m[2] === undefined ? 0 : Number(m[2]);
  return `${major}.${minor + 1}`;
}

/** Next major version: "2.3" → "3.0". */
export function nextMajor(v: string): string {
  const m = /^(\d+)/.exec(v.trim());
  return `${m ? Number(m[1]) + 1 : 1}.0`;
}
