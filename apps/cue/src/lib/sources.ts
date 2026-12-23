import { invoke } from "@tauri-apps/api/core";
import type { TFunc } from "@theatre-suite/core";
import { FORMAT, FORMAT_VERSION, native } from "@theatre-suite/projection";
import { resolveRelativePath } from "@theatre-suite/show-files/diaframma";
import { api, isTauri } from "./api";
import type { CueShow } from "../model/show";
import { appForPath, failedSource, Library, newLink, parseSource, relativePath, type LoadedSource, type SourceApp, type SourceLink } from "../model/sources";

/**
 * Reading the sources of a show from disk (model/sources.ts does the parsing): resolve the path relative to the
 * `.tcue`, read the file, fingerprint it, find each track's audio file. In a plain browser (the `/?demo` preview)
 * files come from an in-memory table filled by the demo (`putDemoSourceFile`).
 */

const demoFiles = new Map<string, string>();

/** The preview's files (demo `.granvelo` / `.diaframma`, and the `show.json` of a `.tvideo`), by absolute path. */
export function putDemoSourceFile(absPath: string, text: string): void {
  demoFiles.set(absPath, text);
}

const isAbs = (p: string) => /^([a-zA-Z]:[\\/]|[\\/])/.test(p);

/** Absolute path of a link (null: relative path and the show was never saved). */
export async function resolveSourcePath(link: Pick<SourceLink, "path">, tcuePath: string | null): Promise<string | null> {
  if (!tcuePath) return isAbs(link.path) ? link.path : null;
  if (isTauri) return invoke<string | null>("files_resolve_relative", { base: tcuePath, rel: link.path });
  return isAbs(link.path) ? link.path : resolveRelativePath(tcuePath, link.path);
}

/** Path of a file relative to the show file (`/`), or null when on another drive. */
export async function pathRelativeToShow(tcuePath: string, absPath: string): Promise<string | null> {
  if (isTauri) return invoke<string | null>("files_relative_to", { base: tcuePath, path: absPath });
  return relativePath(tcuePath, absPath);
}

/**
 * The files a show points to, seen from another folder ("Salva con nome", or the first save): their paths are relative
 * to the `.tcue`, so they are written again. The same object when nothing changes.
 */
export async function movePaths(show: CueShow, from: string | null, to: string): Promise<CueShow> {
  const moved = async (path: string) => {
    const abs = await resolveSourcePath({ path }, from).catch(() => null);
    return abs ? ((await pathRelativeToShow(to, abs).catch(() => null)) ?? abs) : path;
  };
  const sources = await Promise.all(show.sources.map(async (s) => ({ ...s, path: await moved(s.path) })));
  const bardo = show.script?.bardo;
  const link = bardo && { ...bardo, path: await moved(bardo.path) };
  const same = sources.every((s, i) => s.path === show.sources[i].path) && link?.path === bardo?.path;
  return same ? show : { ...show, sources, script: show.script && link ? { ...show.script, bardo: link } : show.script };
}

type Read = { ok: true; text: string } | { ok: false; state: "missing" | "unreadable"; detail: string };

async function readText(absPath: string): Promise<Read> {
  if (!isTauri) {
    const text = demoFiles.get(absPath);
    return text === undefined ? { ok: false, state: "missing", detail: absPath } : { ok: true, text };
  }
  try {
    return { ok: true, text: await invoke<string>("files_read_text", { path: absPath }) };
  } catch (e) {
    const msg = String(e);
    return { ok: false, state: msg.startsWith("missing:") ? "missing" : "unreadable", detail: msg };
  }
}

/** The `show.json` of a `.tvideo` with the fingerprint of the file. */
async function readVideo(absPath: string): Promise<{ read: Read; sha256: string | null }> {
  if (!isTauri) return { read: await readText(absPath), sha256: null };
  try {
    const { showJson, sha256 } = await native.openShow(absPath);
    return { read: { ok: true, text: showJson }, sha256 };
  } catch (e) {
    const detail = String(e);
    // Not a Video show at all, or one of a newer version: `parseSource` says which from an empty and a future file.
    if (/^(not-zip|not-show):/.test(detail)) return { read: { ok: true, text: "{}" }, sha256: null };
    if (detail.startsWith("newer:")) return { read: { ok: true, text: JSON.stringify({ format: FORMAT, formatVersion: FORMAT_VERSION + 1 }) }, sha256: null };
    return { read: { ok: false, state: (await api.pathExists(absPath).catch(() => true)) ? "unreadable" : "missing", detail }, sha256: null };
  }
}

/** SHA-256 of some bytes (hex); "" where the browser has no `crypto.subtle`. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return "";
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A text file and its fingerprint (of the very text that was read). Throws "missing: …" and the like. */
export async function readWithSha(absPath: string): Promise<{ text: string; sha256: string }> {
  const r = await readText(absPath);
  if (!r.ok) throw new Error(r.detail || r.state);
  return { text: r.text, sha256: (await sha256Hex(new TextEncoder().encode(r.text))) || ((await fileSha256(absPath)) ?? "") };
}

/** SHA-256 of a file (hex); null in the browser or when it cannot be read. */
export async function fileSha256(absPath: string): Promise<string | null> {
  if (!isTauri) return null;
  try {
    return await invoke<string>("files_sha256", { path: absPath });
  } catch {
    return null;
  }
}

/** Reads one source. Never throws: problems are in `status`. */
export async function loadSource(link: SourceLink, tcuePath: string | null): Promise<LoadedSource> {
  if (link.app === "bardo") return failedSource(link, "unsupported", { detail: `app ${link.app}` });
  const absPath = await resolveSourcePath(link, tcuePath).catch(() => null);
  if (!absPath) return failedSource(link, "missing", { detail: "relative path and no show file" });
  if (link.app === "video") {
    const { read, sha256 } = await readVideo(absPath);
    return read.ok ? parseSource(link, read.text, { absPath, sha256 }) : failedSource(link, read.state, { absPath, detail: read.detail });
  }
  const [read, sha256] = await Promise.all([readText(absPath), fileSha256(absPath)]);
  if (!read.ok) return failedSource(link, read.state, { absPath, detail: read.detail });
  const first = parseSource(link, read.text, { absPath, sha256 });
  if (link.app !== "diaframma" || !isTauri) return first;
  // Diaframma's order: the saved absolute path, then the path relative to the cue list; the first that exists.
  const found = new Map<string, boolean>();
  await Promise.all(first.audio.flatMap((a) => a.candidates).map(async (c) => found.set(c, await api.pathExists(c).catch(() => false))));
  return parseSource(link, read.text, { absPath, sha256, trackPath: (cands) => cands.find((c) => found.get(c)) ?? null });
}

/** Reads every source of the show into a library. */
export async function loadLibrary(links: readonly SourceLink[], tcuePath: string | null): Promise<Library> {
  return new Library(await Promise.all(links.map((l) => loadSource(l, tcuePath))));
}

/**
 * Links a file chosen by the user (`.granvelo`, `.diaframma` or `.tvideo`): path relative to the show file when
 * possible, the id of the Granvelo or Video show, the name to show and the fingerprint. Null when the file is not a source Cue reads.
 */
export async function linkSourceFile(absPath: string, tcuePath: string | null, makeId: () => string): Promise<{ link: SourceLink; loaded: LoadedSource } | null> {
  const app = appForPath(absPath);
  if (!app || app === "bardo") return null;
  const rel = tcuePath ? await pathRelativeToShow(tcuePath, absPath).catch(() => null) : null;
  let link: SourceLink = { ...newLink(app, absPath, null, makeId), path: rel ?? absPath };
  const loaded = await loadSource({ ...link, path: absPath }, null);
  if (loaded.status.state === "ok") {
    link = { ...link, name: loaded.title };
    const docId = loaded.granvelo?.id ?? loaded.video?.id;
    if (docId) link.docId = docId;
    if (loaded.sha256) link.sha256 = loaded.sha256;
  }
  return { link, loaded: { ...loaded, link } };
}

export const APP_NAMES: Record<SourceApp, string> = { granvelo: "Granvelo", diaframma: "Diaframma", video: "Video", bardo: "Bardo" };

/** What to say about a source, in the interface language ("" when all is well). */
export function sourceStatusText(t: TFunc, s: LoadedSource): string {
  const app = APP_NAMES[s.link.app];
  switch (s.status.state) {
    case "ok":
      return s.status.changed ? t("Changed since the last save: check the GOs that use it.") : "";
    case "missing":
      return t("The file is not there: {path}", { path: s.absPath ?? s.link.path });
    case "unreadable":
      return t("The file cannot be read.");
    case "wrongFormat":
      return s.link.app === "granvelo"
        ? t("This is not a Granvelo show (.granvelo).")
        : s.link.app === "video"
          ? t("This is not a Video show (.tvideo).")
          : t("This is not a Diaframma cue list (.diaframma).");
    case "newer":
      return t("Made with a newer {app}: update {app} on this computer.", { app });
    case "otherDocument":
      return t("This file now holds another show: check the GOs that use it.");
    case "unsupported":
      return t("A Bardo script is loaded as the script: File → Load the script…");
  }
}
