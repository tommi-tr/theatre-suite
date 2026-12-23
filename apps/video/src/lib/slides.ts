/**
 * PowerPoint and PDF. The slides are drawn by whoever can (`crates/projection`: PowerPoint itself, else LibreOffice; a
 * PDF is drawn here by pdf.js) and become images of the show; titles, notes, hidden slides and timings are read from
 * the presentation. When the file changes the group is updated slide by slide.
 */
import { basename, type TFunc } from "@theatre-suite/core";
import { isGroup, matchPages, native, newGroup, slideStep, updateSlides, type FreshSlide, type Group, type SlideInfo } from "@theatre-suite/projection";
import { create } from "zustand";
import { api, isTauri } from "./api";
import { bytesOf, busy, say, stageImage, stem, type Picked, type Staged } from "./importer";
import { absolute, canvasBytes, extOf } from "./media";
import { patchGroup } from "../model/edit";
import { useDoc } from "../store/doc";
import { useStage } from "../store/stage";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";

export const SLIDE_EXT = ["pptx", "ppt", "pptm", "ppsx", "odp", "pdf"];
export const isSlidesFile = (name: string): boolean => SLIDE_EXT.includes(extOf(name));

/** As wide as the widest projector, at least Full HD. */
function slideWidth(): number {
  const { maxImage } = useSettings.getState().settings;
  return Math.min(maxImage, Math.max(1920, ...useStage.getState().monitors.filter((m) => !m.current).map((m) => Math.max(m.width, m.height))));
}

/** Why the slides cannot be drawn, in one line. */
export function slidesError(t: TFunc, e: unknown): string {
  const code = /^([a-z][a-z-]+)/.exec(String((e as Error)?.message ?? e))?.[1];
  switch (code) {
    case "protected":
      return t("The presentation is protected by a password: save a copy without it.");
    case "missing":
      return t("The file is no longer there.");
    case "pdf-password":
      return t("The PDF is protected by a password: save a copy without it.");
    case "damaged":
    case "pdf-damaged":
    case "not-pptx":
      return t("The file is damaged and cannot be opened.");
    case "timeout":
      return t("PowerPoint did not answer. Open the presentation in PowerPoint, close any message it shows, and try again.");
    default:
      return t("The slides could not be made. Export the presentation as PDF and drop the PDF here.");
  }
}

interface Fresh {
  slides: FreshSlide[];
  animated: boolean;
}

/** Draws every slide and stages it. Throws `code: detail`. */
async function drawSlides(t: TFunc, f: Picked, parts: Staged[]): Promise<Fresh> {
  const pdfjs = () => import("./pdf");
  const progress = (n: number, total: number) => useUi.getState().setBusy({ text: t("Slide {n} of {total}…", { n, total }), progress: n / total });
  const add = async (info: SlideInfo, bytes: Uint8Array, name: string): Promise<FreshSlide> => {
    const r = await stageImage(bytes, name);
    parts.push(...r.parts);
    return { ...info, image: r.image, thumb: r.thumb };
  };
  const bare = (n: number, title = ""): SlideInfo => ({ id: n, number: n, title, notes: "", hidden: false, advanceAfter: null, animated: false });

  const pages = async (bytes: Uint8Array, infos: SlideInfo[] | null): Promise<FreshSlide[]> => {
    const { openPdf, closePdf, drawPage, pageTitle } = await pdfjs();
    const doc = await openPdf(bytes);
    try {
      const match = infos && matchPages(infos, doc.numPages);
      const out: FreshSlide[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        progress(n, doc.numPages);
        const c = await drawPage(doc, n, slideWidth());
        out.push(await add(match?.[n - 1] ?? bare(n, await pageTitle(doc, n).catch(() => "")), await canvasBytes(c, "image/png"), "slide.png"));
      }
      return out;
    } finally {
      closePdf(doc);
    }
  };

  if (extOf(f.name) === "pdf") return { slides: await pages(await bytesOf(f), null), animated: false };
  if (!f.path) throw new Error("no-renderer");
  useUi.getState().setBusy({ text: t("Preparing the slides of {name}…", { name: f.name }), progress: null });
  // The old .ppt and .odp do not tell titles and notes: the pictures are enough.
  const deck = await native.slideInfo(f.path).catch((e: unknown) => {
    if (/^(missing|protected)/.test(String(e))) throw e;
    return null;
  });
  const drawn = await native.renderSlides(f.path, slideWidth());
  try {
    const animated = deck?.slides.some((s) => s.animated) ?? false;
    if (drawn.how === "pdf") return { slides: await pages(await api.readBytes(drawn.files[0]!), deck?.slides ?? null), animated };
    const match = deck && matchPages(deck.slides, drawn.files.length);
    const slides: FreshSlide[] = [];
    for (const [i, file] of drawn.files.entries()) {
      progress(i + 1, drawn.files.length);
      slides.push(await add(match?.[i] ?? bare(i + 1), await api.readBytes(file), basename(file)));
    }
    return { slides, animated };
  } finally {
    void native.cleanupSlides(drawn.dir).catch(() => {});
  }
}

/** The program that could draw this file is not there: a window explains the PDF, a toast the rest. */
function tellError(t: TFunc, e: unknown): void {
  if (String((e as Error)?.message ?? e).startsWith("no-renderer")) useUi.getState().openDialog("slidesHelp");
  else say(slidesError(t, e), "error");
}

/** A presentation as a new group; `null` (and the reason told) when it cannot be done. */
export async function importSlides(t: TFunc, f: Picked, parts: Staged[]): Promise<Group | null> {
  try {
    const { slides, animated } = await drawSlides(t, f, parts);
    if (!slides.length) return null;
    const show = useDoc.getState().filePath;
    const path = f.path ? ((show && (await native.relativePath(show, f.path))) ?? f.path) : f.name;
    const sha256 = f.path ? await native.sha256(f.path).catch(() => "") : "";
    if (animated) say(t("The slides are still images: for the animations add the file as “Live PowerPoint”."));
    return newGroup(stem(f.name), slides.map((s) => slideStep(s, t("Slide"))), { source: { type: extOf(f.name) === "pdf" ? "pdf" : "pptx", path, sha256 } });
  } catch (e) {
    tellError(t, e);
    return null;
  }
}

/* ---------- when the presentation changes ---------- */

/** Groups whose file is different from the one the slides came from. */
export const useSlideChanges = create<{ changed: string[]; missing: string[] }>(() => ({ changed: [], missing: [] }));

async function lookForChanges(): Promise<void> {
  const { show, filePath } = useDoc.getState();
  const changed: string[] = [];
  const missing: string[] = [];
  for (const g of show?.entries ?? []) {
    if (!isGroup(g) || !g.source?.sha256) continue;
    const now = await native.sha256(await absolute(filePath, g.source.path)).catch(() => null);
    if (now === null) missing.push(g.id);
    else if (now !== g.source.sha256) changed.push(g.id);
  }
  const old = useSlideChanges.getState();
  if (old.changed.join() !== changed.join() || old.missing.join() !== missing.join()) useSlideChanges.setState({ changed, missing });
}

/** Looks at the files when a show opens and every time the window comes back in front (from PowerPoint, for example). */
export function startSlideWatch(): () => void {
  if (!isTauri) return () => {};
  const look = () => void lookForChanges();
  look();
  window.addEventListener("focus", look);
  const key = () => (useDoc.getState().show?.entries ?? []).map((e) => (isGroup(e) ? (e.source?.sha256 ?? "") : "")).join();
  let last = key();
  const off = useDoc.subscribe((s, prev) => {
    if (s.loadRev === prev.loadRev && s.show === prev.show) return;
    const k = key();
    if (k !== last || s.loadRev !== prev.loadRev) look();
    last = k;
  });
  return () => {
    window.removeEventListener("focus", look);
    off();
  };
}

/** "Update slides": from the same file, or from another one chosen by the user (`from`). */
export async function refreshSlides(t: TFunc, id: string, from?: Picked): Promise<void> {
  const group = useDoc.getState().show?.entries.find((e) => e.id === id);
  if (!group || !isGroup(group) || !group.source) return;
  const { filePath } = useDoc.getState();
  const file = from ?? { name: basename(group.source.path), path: await absolute(filePath, group.source.path) };
  await busy(t, t("Preparing the slides of {name}…", { name: file.name }), async () => {
    const parts: Staged[] = [];
    let fresh: Fresh;
    try {
      fresh = await drawSlides(t, file, parts);
    } catch (e) {
      return tellError(t, e);
    }
    const path = file.path ? ((filePath && (await native.relativePath(filePath, file.path))) ?? file.path) : file.name;
    const sha256 = file.path ? await native.sha256(file.path).catch(() => "") : "";
    const { steps, added, removed, changed } = updateSlides(group.steps, fresh.slides, t("Slide"));
    useDoc.getState().changeWithParts((s) => patchGroup(s, id, { steps, source: { type: extOf(file.name) === "pdf" ? "pdf" : "pptx", path, sha256 } }), parts);
    say(added || removed || changed ? t("Slides updated: {changed} changed, {added} new, {removed} removed.", { changed, added, removed }) : t("The slides were already up to date."));
  });
}

