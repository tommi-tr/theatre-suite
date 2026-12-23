/**
 * Addresses of the pictures and videos of the open show, for the interface and the screens. Images are parts of the
 * `.tvideo` (or staged copies until the first save), videos are files next to it. In the browser both live in memory
 * (`memFs`) or in `public/demo/`.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { flatten, native, neededFiles, usedParts, type Show, type Step, type UrlOf } from "@theatre-suite/projection";
import { api, isTauri } from "./api";
import { memFs } from "./memFs";
import { useDoc } from "../store/doc";

interface MediaStore {
  /** `part:<name>` or `file:<path>` → address. */
  urls: Record<string, string>;
  /** Files outside the `.tvideo` (paths as written in the show) that are not there. */
  missing: string[];
  /** Files a screen could not play, as it reported. */
  broken: string[];
}

export const useMedia = create<MediaStore>(() => ({ urls: {}, missing: [], broken: [] }));

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", m4v: "video/mp4" };
export const extOf = (name: string): string => (/\.([^.\\/]+)$/.exec(name)?.[1] ?? "").toLowerCase();
export const mimeOf = (name: string): string => MIME[extOf(name)] ?? "application/octet-stream";

/** Browser only: videos added from the computer, by the path written in the show. */
export const browserFiles = new Map<string, string>();

export const partUrl = (part: string | undefined | null): string | null => (part ? (useMedia.getState().urls[`part:${part}`] ?? null) : null);
export const fileUrl = (path: string | undefined | null): string | null => (path ? (useMedia.getState().urls[`file:${path}`] ?? null) : null);

/** For the `Projector` and the previews. */
export const urlOf: UrlOf = (what) => {
  if (what === "safety") return partUrl(useDoc.getState().show?.safety.image?.part);
  return what.kind === "video" ? fileUrl(what.video?.path) : partUrl(what.image?.part);
};

/** The same as a hook: a new function when an address arrives, so what depends on it is drawn again. */
export function useStepUrl(): UrlOf {
  const urls = useMedia((s) => s.urls);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo((): UrlOf => (what) => urlOf(what), [urls]);
}

export const thumbOf = (s: Step): string | null => partUrl(s.thumb) ?? partUrl(s.image?.part);

/** Where every address came from: a saved part is asked again from the file, a staged one from its copy. */
const origin = new Map<string, string>();
let run = 0;

async function partAddress(show: string | null, staged: string | undefined, part: string): Promise<string | null> {
  if (isTauri) return staged ? native.tempUrl(staged) : show ? native.partUrl(show, part) : null;
  const bytes = staged ? memFs.stagedRead(staged) : show ? memFs.readPart(show, part) : undefined;
  return bytes ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeOf(part) })) : null;
}

async function fileAddress(show: string | null, path: string): Promise<string | null> {
  if (!isTauri) return browserFiles.get(path) ?? null;
  return show ? native.fileUrl(show, path) : null;
}

/** Asks the addresses that are not known yet. `again`: looks for the missing files once more. */
export async function syncMedia(again = false): Promise<void> {
  const { show, filePath, pending } = useDoc.getState();
  if (!show) {
    origin.clear();
    useMedia.setState({ urls: {}, missing: [], broken: [] });
    return;
  }
  const mine = ++run;
  const wanted = new Map<string, { from: string; get: () => Promise<string | null> }>();
  for (const p of usedParts(show)) wanted.set(`part:${p}`, { from: pending[p] ?? filePath ?? "", get: () => partAddress(filePath, pending[p], p) });
  const files = neededFiles(show);
  for (const f of files) wanted.set(`file:${f.path}`, { from: filePath ?? "", get: () => (f.kind === "video" ? fileAddress(filePath, f.path) : liveThere(filePath, f.path)) });
  const old = useMedia.getState();
  const urls: Record<string, string> = {};
  const missing = new Set(old.missing.filter((m) => wanted.has(`file:${m}`)));
  let changed = Object.keys(old.urls).some((k) => !wanted.has(k));
  const ask: [string, { from: string; get: () => Promise<string | null> }][] = [];
  for (const [k, w] of wanted) {
    const isMissing = k.startsWith("file:") && missing.has(k.slice(5));
    if (origin.get(k) === w.from && (old.urls[k] || isMissing) && !(again && k.startsWith("file:"))) {
      if (old.urls[k]) urls[k] = old.urls[k];
    } else {
      // The old address goes on until the new one is here: nothing blinks.
      if (old.urls[k]) urls[k] = old.urls[k];
      ask.push([k, w]);
    }
  }
  for (const [k, w] of ask) {
    const url = await w.get().catch(() => null);
    if (mine !== run) return;
    origin.set(k, w.from);
    if (url !== (old.urls[k] ?? null)) changed = true;
    if (url) urls[k] = url;
    else delete urls[k];
    if (k.startsWith("file:")) url ? missing.delete(k.slice(5)) : missing.add(k.slice(5));
  }
  if (changed || missing.size !== old.missing.length) useMedia.setState((m) => ({ urls, missing: [...missing], broken: m.broken.filter((b) => urls[`file:${b}`]) }));
}

/** A live presentation has no address: it is only looked for. */
const liveThere = async (show: string | null, path: string): Promise<string | null> => ((await api.pathExists(await absolute(show, path))) ? "live:" : null);

/** The place on the disk of a path of the show. */
export const absolute = async (show: string | null, path: string): Promise<string> => (isTauri && show && (await native.resolvePath(show, path))) || path;

const wants = (s: Show | null) => (s ? [...usedParts(s), ...flatten(s).map((f) => f.step.video?.path ?? f.step.live?.path ?? "")].join("|") : "");

/** Keeps the addresses in step with the show; missing files are looked for again when the window is used again. */
export function startMedia(): () => void {
  let key = "";
  const check = () => {
    const { show, filePath, pending, loadRev } = useDoc.getState();
    const k = `${loadRev}#${filePath}#${Object.keys(pending).join("|")}#${wants(show)}`;
    if (k === key) return;
    key = k;
    void syncMedia();
  };
  check();
  const stop = useDoc.subscribe(check);
  const onFocus = () => useMedia.getState().missing.length && void syncMedia(true);
  window.addEventListener("focus", onFocus);
  return () => {
    stop();
    window.removeEventListener("focus", onFocus);
  };
}

/** A JPEG picture for the lists (320 × 180, the whole image on black). */
export async function makeThumb(source: CanvasImageSource, w: number, h: number): Promise<Uint8Array> {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 180;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 320, 180);
  const k = Math.min(320 / w, 180 / h);
  g.imageSmoothingQuality = "high";
  g.drawImage(source, (320 - w * k) / 2, (180 - h * k) / 2, w * k, h * k);
  return canvasBytes(c, "image/jpeg", 0.82);
}

export async function canvasBytes(c: HTMLCanvasElement, type: string, quality?: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, type, quality));
  if (!blob) throw new Error("io: canvas");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Decodes an image the way the screens do (an `<img>`: SVG included). */
export async function decodeImage(bytes: Uint8Array, name: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeOf(name) }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // The decoded picture stays in the element.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export interface VideoFacts {
  /** The system can play it here. */
  plays: boolean;
  duration: number;
  width: number;
  height: number;
  thumb: Uint8Array | null;
}

/** Size, length and a picture of a video, read by loading it muted the same way the screens do. */
export async function readVideo(url: string): Promise<VideoFacts> {
  const v = document.createElement("video");
  v.muted = true;
  v.preload = "auto";
  v.crossOrigin = "anonymous";
  v.src = url;
  const wait = (event: string, ms: number) =>
    new Promise<void>((ok, bad) => {
      const timer = setTimeout(() => bad(new Error("timeout")), ms);
      v.addEventListener(event, () => (clearTimeout(timer), ok()), { once: true });
      v.addEventListener("error", () => (clearTimeout(timer), bad(new Error("unreadable"))), { once: true });
    });
  try {
    await wait("loadeddata", 15_000);
    // A sound with no picture (or a codec the system cannot draw) has no size.
    if (!v.videoWidth) return { plays: false, duration: v.duration || 0, width: 0, height: 0, thumb: null };
    const duration = Number.isFinite(v.duration) ? v.duration : 0;
    const seeked = wait("seeked", 5000).catch(() => {});
    v.currentTime = Math.min(3, duration * 0.2);
    await seeked;
    const thumb = await makeThumb(v, v.videoWidth, v.videoHeight).catch(() => null);
    return { plays: true, duration: Math.round(duration * 1000) / 1000, width: v.videoWidth, height: v.videoHeight, thumb };
  } catch {
    return { plays: false, duration: 0, width: 0, height: 0, thumb: null };
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}
