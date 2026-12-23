/**
 * Adding things to the show, from a window or by dropping files on the list. Images go inside the `.tvideo` (their
 * name is their fingerprint: the same image twice takes the space of one); videos stay outside, in the folder of the
 * show; a presentation becomes a group of images. The original files are never touched.
 */
import { open } from "@tauri-apps/plugin-dialog";
import { basename, uid, type TFunc } from "@theatre-suite/core";
import { newGroup, newStep, native, type Entry, type ImageRef, type Step } from "@theatre-suite/projection";
import { api, isTauri } from "./api";
import { saveDoc } from "./files";
import { browserFiles, canvasBytes, decodeImage, extOf, makeThumb, readVideo } from "./media";
import { importSlides, isSlidesFile, SLIDE_EXT } from "./slides";
import { insert, patchSteps, placeAfter, type Place } from "../model/edit";
import { useDoc } from "../store/doc";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";

export const IMAGE_EXT = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "avif", "svg"];
export const VIDEO_EXT = ["mp4", "m4v", "mov", "webm", "mkv"];
const TEXT_EXT = ["txt"];

export interface Picked {
  name: string;
  path?: string;
  file?: File;
}
export interface Staged {
  name: string;
  staged: string;
}

export const say = (message: string, kind: "info" | "error" = "info"): void => useUi.getState().showToast(message, kind);
export const stem = (name: string): string => name.replace(/\.[^.]+$/, "");

export const bytesOf = async (f: Picked): Promise<Uint8Array> => (f.path ? api.readBytes(f.path) : new Uint8Array(await f.file!.arrayBuffer()));

/** Shows that something long is going on, and tells when it fails. */
export async function busy<T>(t: TFunc, text: string, fn: () => Promise<T>): Promise<T | null> {
  const ui = useUi.getState();
  if (ui.busy) return null;
  ui.setBusy({ text, progress: null });
  try {
    return await fn();
  } catch (e) {
    const code = /^([a-z][a-z-]+)/.exec(String((e as Error)?.message ?? e))?.[1] ?? "";
    say(code === "missing" ? t("The file is no longer there.") : t("This could not be done: {error}", { error: String((e as Error)?.message ?? e) }), "error");
    return null;
  } finally {
    ui.setBusy(null);
  }
}

/* ---------- choosing files ---------- */

function pickInBrowser(extensions: string[], multiple: boolean): Promise<Picked[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = extensions.map((e) => `.${e}`).join(",");
    input.multiple = multiple;
    input.addEventListener("change", () => resolve(Array.from(input.files ?? []).map((f) => ({ name: f.name, file: f }))));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}

export async function pickFiles(title: string, name: string, extensions: string[], multiple: boolean): Promise<Picked[]> {
  if (!isTauri) return pickInBrowser(extensions, multiple);
  const chosen = await open({ filters: [{ name, extensions }], multiple, directory: false, title });
  return (chosen === null ? [] : Array.isArray(chosen) ? chosen : [chosen]).map((p) => ({ name: basename(p), path: p }));
}

/* ---------- images ---------- */

async function fingerprint(bytes: Uint8Array): Promise<string> {
  if (!crypto.subtle) return uid();
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const seeThrough = (ext: string) => ["png", "webp", "avif", "svg"].includes(ext);

/** An image as parts of the show: itself (smaller if it is huge, a PNG if it was an SVG) and its thumbnail. */
export async function stageImage(bytes: Uint8Array, name: string): Promise<{ image: ImageRef; thumb: string; parts: Staged[] }> {
  let ext = extOf(name);
  const img = await decodeImage(bytes, name);
  let { naturalWidth: w, naturalHeight: h } = img;
  const max = useSettings.getState().settings.maxImage;
  // An SVG may have no size of its own.
  if (ext === "svg" || !w || !h) {
    const ratio = w && h ? h / w : 9 / 16;
    w = 1920;
    h = Math.round(1920 * ratio);
  }
  const k = Math.min(1, max / Math.max(w, h));
  let data = bytes;
  if (ext === "svg" || (k < 1 && ext !== "gif")) {
    const c = document.createElement("canvas");
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    const png = seeThrough(ext);
    data = await canvasBytes(c, png ? "image/png" : "image/jpeg", 0.92);
    ext = png ? "png" : "jpg";
    w = c.width;
    h = c.height;
  }
  const id = await fingerprint(data);
  const part = `images/${id}.${ext}`;
  const thumb = `thumbs/${id}.jpg`;
  const staged = await api.partStageBytes(data, part);
  const small = await api.partStageBytes(await makeThumb(img, w, h), thumb);
  return { image: { part, width: w, height: h }, thumb, parts: [{ name: part, staged: staged.path }, { name: thumb, staged: small.path }] };
}

async function imageStep(t: TFunc, f: Picked, parts: Staged[]): Promise<Step | null> {
  try {
    const r = await stageImage(await bytesOf(f), f.name);
    parts.push(...r.parts);
    return newStep("image", stem(f.name), { image: r.image, thumb: r.thumb });
  } catch {
    say(t("{name} is not an image Video can read. Save it as JPG or PNG.", { name: f.name }), "error");
    return null;
  }
}

/* ---------- videos ---------- */

/** Videos live next to the show file: a show never saved is saved first. */
async function savedShow(t: TFunc): Promise<string | null> {
  if (!useDoc.getState().filePath) {
    say(t("First save the show: the videos are kept in a folder next to it."));
    if (!(await saveDoc(t))) return null;
  }
  return useDoc.getState().filePath;
}

async function videoStep(t: TFunc, f: Picked, show: string, parts: Staged[]): Promise<Step | null> {
  let path: string;
  let url: string;
  let sha256 = "";
  if (f.path) {
    const rel = await native.relativePath(show, f.path);
    const inside = !!rel && !rel.startsWith("..") && !/^([A-Za-z]:|[\\/])/.test(rel);
    useUi.getState().setBusy({ text: inside ? t("Reading {name}…", { name: f.name }) : t("Copying {name} next to the show…", { name: f.name }), progress: inside ? null : 0 });
    path = inside ? rel : await native.copyVideo(show, f.path);
    url = await native.fileUrl(show, path);
    useUi.getState().setBusy({ text: t("Reading {name}…", { name: f.name }), progress: null });
    sha256 = await native.sha256((await native.resolvePath(show, path)) ?? path).catch(() => "");
  } else {
    path = `video/${f.name}`;
    url = URL.createObjectURL(f.file!);
    browserFiles.set(path, url);
  }
  const facts = await readVideo(url);
  let thumb: string | undefined;
  if (facts.thumb) {
    thumb = `thumbs/${uid()}.jpg`;
    parts.push({ name: thumb, staged: (await api.partStageBytes(facts.thumb, thumb)).path });
  }
  if (!facts.plays) say(t("{name} was added, but this computer cannot show it. Open “Check everything” to see what to do.", { name: f.name }), "error");
  return newStep("video", stem(f.name), { video: { path, sha256, duration: facts.duration, width: facts.width, height: facts.height }, ...(thumb ? { thumb } : {}) });
}

/* ---------- into the list ---------- */

export function put(entries: Entry[], parts: Staged[] = [], place?: Place): void {
  const show = useDoc.getState().show;
  if (!show || !entries.length) return;
  const ui = useUi.getState();
  const at = place ?? placeAfter(show, ui.selected.at(-1), entries.some((e) => e.kind === "group"));
  useDoc.getState().changeWithParts((s) => insert(s, entries, at), parts);
  ui.select([entries.at(-1)!.id]);
}

/** Files dropped on the list or chosen in a window: each becomes what it is. */
export async function addFiles(t: TFunc, files: Picked[], place?: Place): Promise<void> {
  if (!useDoc.getState().show) return;
  const known = files.filter((f) => [...IMAGE_EXT, ...VIDEO_EXT, ...TEXT_EXT].includes(extOf(f.name)) || isSlidesFile(f.name));
  if (!known.length) {
    if (files.length) say(t("Video cannot use this file. It takes images, videos, PowerPoint and PDF."), "error");
    return;
  }
  const text = known.find((f) => TEXT_EXT.includes(extOf(f.name)));
  if (text && known.length === 1) {
    useUi.setState({ textDraft: new TextDecoder().decode(await bytesOf(text)) });
    return useUi.getState().openDialog("text");
  }
  const show = known.some((f) => VIDEO_EXT.includes(extOf(f.name))) ? await savedShow(t) : null;
  await busy(t, t("Adding…"), async () => {
    const out: Entry[] = [];
    const parts: Staged[] = [];
    for (const f of known) {
      const ext = extOf(f.name);
      if (isSlidesFile(f.name)) {
        const g = await importSlides(t, f, parts);
        if (g) out.push(g);
      } else if (VIDEO_EXT.includes(ext)) {
        const s = show && (await videoStep(t, f, show, parts));
        if (s) out.push(s);
      } else if (IMAGE_EXT.includes(ext)) {
        const s = await imageStep(t, f, parts);
        if (s) out.push(s);
      }
    }
    // A group cannot go inside a group.
    const inGroup = place?.group && out.some((e) => e.kind === "group");
    put(out, parts, inGroup ? undefined : place);
  });
}

export const addImages = async (t: TFunc) => addFiles(t, await pickFiles(t("Choose images"), t("Images"), IMAGE_EXT, true));
export const addVideos = async (t: TFunc) => addFiles(t, await pickFiles(t("Choose videos"), t("Video"), VIDEO_EXT, true));
export const addSlides = async (t: TFunc) => addFiles(t, await pickFiles(t("Choose a PowerPoint or a PDF"), t("Presentations"), isTauri ? SLIDE_EXT : ["pdf"], true));

/** Several images that turn by themselves until a GO. */
export async function addSlideshow(t: TFunc): Promise<void> {
  const files = await pickFiles(t("Choose the images of the slideshow"), t("Images"), IMAGE_EXT, true);
  if (!files.length) return;
  await busy(t, t("Adding…"), async () => {
    const parts: Staged[] = [];
    const steps: Step[] = [];
    for (const f of files) {
      const s = await imageStep(t, f, parts);
      if (s) steps.push(s);
    }
    if (steps.length) put([newGroup(t("Slideshow"), steps, { auto: 6, loop: true })], parts);
  });
}

/** PowerPoint's own slide show, with its animations. */
export async function addLive(t: TFunc): Promise<void> {
  const [f] = await pickFiles(t("Choose the PowerPoint file"), "PowerPoint", ["pptx", "ppt", "pptm", "ppsx"], false);
  if (!f?.path) return;
  const show = useDoc.getState().filePath;
  put([newStep("live", stem(f.name), { live: { path: (show && (await native.relativePath(show, f.path))) || f.path } })]);
}

/** Another image or video in the place of the one of a step; everything set on the step stays. */
export async function replaceMedia(t: TFunc, id: string, kind: "image" | "video"): Promise<void> {
  const [f] = await pickFiles(kind === "image" ? t("Choose images") : t("Choose videos"), kind === "image" ? t("Images") : t("Video"), kind === "image" ? IMAGE_EXT : VIDEO_EXT, false);
  if (!f) return;
  const show = kind === "video" ? await savedShow(t) : null;
  await busy(t, t("Adding…"), async () => {
    const parts: Staged[] = [];
    const s = kind === "image" ? await imageStep(t, f, parts) : show ? await videoStep(t, f, show, parts) : null;
    if (!s) return;
    useDoc.getState().changeWithParts((d) => patchSteps(d, [id], (o) => ({ ...o, image: s.image, video: s.video, thumb: s.thumb, ...(o.play && s.video ? { play: { ...o.play, in: 0, out: null } } : {}) })), parts);
  });
}

/** The safety image ("tappo"). */
export async function chooseSafety(t: TFunc): Promise<void> {
  const [f] = await pickFiles(t("Choose the safety image"), t("Images"), IMAGE_EXT, false);
  if (!f) return;
  await busy(t, t("Adding…"), async () => {
    const parts: Staged[] = [];
    const s = await imageStep(t, f, parts);
    if (s?.image) useDoc.getState().changeWithParts((d) => ({ ...d, safety: { ...d.safety, image: s.image!, thumb: s.thumb } }), parts);
  });
}

