import { create } from "zustand";
import { native, neededFiles, usedParts, type Show, type Step, type UrlOf } from "@theatre-suite/projection";
import { api, isTauri } from "./api";

/**
 * Addresses of the pictures and videos of the linked Video show, for the screens and for the lists. Images are parts
 * of the `.tvideo`, videos are files next to it. Nothing is copied: the native side serves them from where they are.
 */
interface MediaStore {
  /** `part:<name>` or `file:<path>` → address. */
  urls: Record<string, string>;
  /** Files next to the `.tvideo` (paths as written in it) that are not there. */
  missing: string[];
  /** Videos a screen could not play, as it reported. */
  broken: string[];
}

const NONE: MediaStore = { urls: {}, missing: [], broken: [] };
export const useMedia = create<MediaStore>(() => NONE);

/** The open Video show and its place on the disk. */
export interface VideoFile {
  show: Show;
  path: string;
}
let file: VideoFile | null = null;

/** Browser preview: part or file of the demo → address. */
let demo: Record<string, string> = {};
export const putDemoMedia = (urls: Record<string, string>): void => void (demo = urls);

const at = (key: string): string | null => useMedia.getState().urls[key] ?? null;

/** For the `Projector` and the previews. */
export const urlOf: UrlOf = (what) => {
  if (what === "safety") return file?.show.safety.image ? at(`part:${file.show.safety.image.part}`) : null;
  return what.kind === "video" ? at(`file:${what.video?.path}`) : at(`part:${what.image?.part}`);
};

/** The small picture of a step of the library (a part of the `.tvideo`); null while it is not there. */
export const useThumb = (part: string | null | undefined): string | null => useMedia((s) => (part ? (s.urls[`part:${part}`] ?? null) : null));

/** The place on the disk of a path written in the Video show. */
export const absolute = async (path: string): Promise<string> => (isTauri && file && (await native.resolvePath(file.path, path))) || path;

async function ask(key: string, kind: "part" | "video" | "live", name: string): Promise<string | null> {
  if (!isTauri) return demo[key] ?? null;
  if (!file) return null;
  if (kind === "part") return native.partUrl(file.path, name);
  // A live presentation has no address: it is only looked for.
  return kind === "video" ? native.fileUrl(file.path, name) : (await api.pathExists(await absolute(name))) ? "live:" : null;
}

let run = 0;

/** Follows the linked show: asks the addresses it does not know yet, and looks for the missing files again. True = something changed. */
export async function syncMedia(next: VideoFile | null): Promise<boolean> {
  const mine = ++run;
  const moved = next?.path !== file?.path;
  file = next;
  if (!next) {
    useMedia.setState(NONE);
    return true;
  }
  const old = moved ? NONE : useMedia.getState();
  const wanted = new Map<string, () => Promise<string | null>>();
  for (const p of usedParts(next.show)) wanted.set(`part:${p}`, () => ask(`part:${p}`, "part", p));
  for (const f of neededFiles(next.show)) wanted.set(`file:${f.path}`, () => ask(`file:${f.path}`, f.kind, f.path));
  const found = await Promise.all(
    [...wanted].map(async ([key, get]): Promise<[string, string | null]> => {
      // Parts never change (their name is their content); a file next to the show can go away or come back.
      const known = old.urls[key];
      return [key, known && key.startsWith("part:") ? known : await get().catch(() => null)];
    }),
  );
  if (mine !== run) return false;
  const urls = Object.fromEntries(found.filter((f): f is [string, string] => f[1] !== null));
  const missing = found.filter(([k, u]) => !u && k.startsWith("file:")).map(([k]) => k.slice(5));
  const before = useMedia.getState();
  if (JSON.stringify([urls, missing]) === JSON.stringify([before.urls, before.missing])) return false;
  useMedia.setState({ urls, missing, broken: old.broken.filter((b) => urls[`file:${b}`]) });
  return true;
}

/** A screen says it cannot play the video of a step. True the first time. */
export function markBroken(step: Step | undefined): boolean {
  const path = step?.video?.path;
  if (!path || useMedia.getState().broken.includes(path)) return false;
  useMedia.setState((s) => ({ broken: [...s.broken, path] }));
  return true;
}
