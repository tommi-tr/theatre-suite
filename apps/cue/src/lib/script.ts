import { message, open, save } from "@tauri-apps/plugin-dialog";
import { create } from "zustand";
import { basename, type TFunc } from "@theatre-suite/core";
import { BardoReadError } from "@theatre-suite/show-files/bardo";
import { changedLines, relocateByLine, type LineChange, type LineRelocation, type ScriptLine } from "../bardo/lines";
import { buildIndex, type PageText } from "../model/anchor";
import { SCRIPT_PART, type Anchor, type BardoLink, type CueShow, type ScriptRef } from "../model/show";
import { adoptScript, readScriptBytes, useScriptDoc } from "../script/store";
import { allText, closePdf, openPdf, PdfError, pdfLines, type PDFDocumentProxy } from "../script/pdf";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { api, isTauri } from "./api";
import { memFs } from "./memFs";
import { pathRelativeToShow, readWithSha, resolveSourcePath, sha256Hex } from "./sources";

/**
 * The script of the show: "Carica il copione" (a PDF, or a Bardo script that Cue lays out in pages), "Sostituisci
 * copione" and "Aggiorna il copione" (anchors relocated, with a preview before applying) and "Esporta il PDF". The PDF
 * chosen by the user, or made from the `.bardo`, is first put in Cue's autosave folder (a pending part: it survives a
 * crash) and goes into the `.tcue` at the next save.
 */

/** The lines of the script shown now (null: a PDF that does not say them) and the text of its pages. */
export async function scriptLines(): Promise<{ lines: ScriptLine[]; pages: PageText[] } | null> {
  const s = useScriptDoc.getState();
  if (s.status !== "ready" || !s.doc) return null;
  const lines = await pdfLines(s.doc);
  return lines && { lines, pages: await allText(s.doc) };
}

interface Picked {
  fileName: string;
  staged: string;
  sha256: string;
  doc: PDFDocumentProxy;
  /** Made from a Bardo script: where it is, and its lines. */
  bardo?: BardoLink;
  lines: ScriptLine[] | null;
}

async function tell(text: string) {
  if (isTauri) await message(text, { title: "Cue", kind: "error" });
  else useUi.getState().showToast(text, "error");
}

/** The browser preview: a file input instead of the native dialog. */
function pickInBrowser(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf,.bardo";
    input.style.display = "none";
    input.dataset.cue = "script-input";
    document.body.appendChild(input);
    let done = false;
    const finish = (f: File | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(f);
    };
    input.addEventListener("change", () => finish(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => finish(null));
    input.click();
  });
}

const isBardo = (path: string) => /\.bardo$/i.test(path);

/** Asks for a script, stages it and opens it (so a file that cannot be used is refused at once). */
async function pickScript(t: TFunc, title: string): Promise<Picked | null> {
  if (!isTauri) {
    const file = await pickInBrowser();
    if (!file) return null;
    if (isBardo(file.name)) {
      const text = await file.text();
      return fromBardo(t, file.name, async () => ({ text, sha256: await sha256Hex(new TextEncoder().encode(text)) }));
    }
    return fromPdf(t, file.name, async () => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      return { bytes, sha256: await sha256Hex(bytes), path: memFs.stage(bytes, SCRIPT_PART) };
    });
  }
  const chosen = await open({
    filters: [
      { name: t("Script (PDF or Bardo)"), extensions: ["pdf", "bardo"] },
      { name: "PDF", extensions: ["pdf"] },
      { name: "Bardo", extensions: ["bardo"] },
    ],
    multiple: false,
    directory: false,
    title,
  });
  if (typeof chosen !== "string") return null;
  if (isBardo(chosen)) return fromBardo(t, chosen, () => readWithSha(chosen));
  return fromPdf(t, chosen, async () => {
    const s = await api.partStage(chosen, SCRIPT_PART);
    return { bytes: await api.stagedRead(s.path), sha256: s.sha256, path: s.path };
  });
}

async function fromPdf(t: TFunc, path: string, read: () => Promise<{ bytes: Uint8Array; sha256: string; path: string }>): Promise<Picked | null> {
  let file: Awaited<ReturnType<typeof read>>;
  try {
    file = await read();
  } catch (e) {
    await tell(`${t("Could not read the PDF.")}\n${String((e as Error)?.message ?? e)}`);
    return null;
  }
  try {
    const doc = await openPdf(file.bytes);
    return { fileName: basename(path), staged: file.path, sha256: file.sha256, doc, lines: await pdfLines(doc) };
  } catch (e) {
    void api.stagedDrop([file.path]).catch(() => {});
    await tell(e instanceof PdfError && e.problem === "password" ? t("This PDF is protected by a password: Cue cannot open it.") : t("This file is not a readable PDF."));
    return null;
  }
}

/** The pages of a Bardo script. The `.bardo` is only read. */
async function fromBardo(t: TFunc, path: string, read: () => Promise<{ text: string; sha256: string }>): Promise<Picked | null> {
  try {
    const { text, sha256 } = await read();
    // The fonts and the page layout are loaded only when a Bardo script is.
    const { scriptFromBardo } = await import("../bardo/browser");
    const made = await scriptFromBardo(text);
    const staged = await api.partStageBytes(made.pdf, SCRIPT_PART);
    const doc = await openPdf(made.pdf);
    const { filePath } = useDoc.getState();
    const link = filePath ? await pathRelativeToShow(filePath, path).catch(() => null) : null;
    if (made.newer) useUi.getState().showToast(t("This script was written with a newer Bardo: something may show as plain text."));
    return { fileName: basename(path), staged: staged.path, sha256: staged.sha256 || (await sha256Hex(made.pdf)), doc, lines: made.lines, bardo: { path: link ?? path, sha256 } };
  } catch (e) {
    const reason = e instanceof BardoReadError ? (e.problem === "not-bardo" ? t("This is not a Bardo script.") : t("The file is damaged.")) : String((e as Error)?.message ?? e);
    await tell(`${t("Could not read the Bardo script.")}\n${reason}`);
    return null;
  }
}

function scriptRef(p: Picked): ScriptRef {
  return { kind: "pdf", part: SCRIPT_PART, fileName: p.fileName, sha256: p.sha256, pageCount: p.doc.numPages, ...(p.bardo ? { bardo: p.bardo } : {}) };
}

/** Puts the new script in the show (with `recipe` for the anchors). The old pending copy is no longer needed. */
async function install(p: Picked, recipe: (s: CueShow) => CueShow) {
  const old = useDoc.getState().pending[SCRIPT_PART];
  await adoptScript(p.sha256 || `${SCRIPT_PART}:${p.doc.numPages}`, p.doc);
  useDoc.getState().changeWithPart((s) => recipe({ ...s, script: scriptRef(p) }), { name: SCRIPT_PART, staged: p.staged });
  if (old && old !== p.staged) void api.stagedDrop([old]).catch(() => {});
}

/** "Carica il copione…": the first script of the show. */
export async function loadScript(t: TFunc): Promise<void> {
  if (useDoc.getState().show?.script) return replaceScript(t);
  const p = await pickScript(t, t("Load the script"));
  if (!p) return;
  await install(p, (s) => s);
  useUi.getState().showToast(t("Script loaded: {n} pages. It is saved inside the show file.", { n: p.doc.numPages }));
}

/* ------------------------------------------------------------------ */
/* Replace the script: relocate anchors, preview, apply                  */
/* ------------------------------------------------------------------ */

export type AnchorOwner = { kind: "note"; id: string } | { kind: "go"; id: string } | { kind: "zone"; id: string };

export interface ReplaceRow {
  owner: AnchorOwner;
  /** What the user recognises it by (the note text, "GO 14"). */
  label: string;
  old: Anchor;
  relocation: LineRelocation;
  /** Index of the chosen candidate (0 = best). */
  choice: number;
  checked: boolean;
}

export interface ReplacePlan {
  picked: Picked;
  oldPages: number;
  rows: ReplaceRow[];
  /** What was rewritten, added and removed (null: one of the two scripts does not say its lines). */
  changes: LineChange[] | null;
  /** "Aggiorna il copione": the same Bardo script, saved again. */
  update: boolean;
}

/** The plan shown in the preview dialog (null = no dialog). */
export const useReplacePlan = create<{ plan: ReplacePlan | null; set: (p: ReplacePlan | null) => void }>((set) => ({ plan: null, set: (plan) => set({ plan }) }));

/** Every anchor of the show, with who owns it. */
export function anchorsOf(show: CueShow): { owner: AnchorOwner; label: string; anchor: Anchor }[] {
  return [
    ...show.notes.map((n) => ({ owner: { kind: "note" as const, id: n.id }, label: n.text, anchor: n.anchor })),
    ...show.gos.map((g, i) => ({ owner: { kind: "go" as const, id: g.id }, label: `GO ${i + 1}`, anchor: g.anchor })),
    ...show.speedZones.map((z) => ({ owner: { kind: "zone" as const, id: z.id }, label: "", anchor: z.from })),
  ];
}

/** Needs a look before applying: its line was rewritten or is gone, or its text was not found for sure. */
export const toCheck = (r: ReplaceRow) => r.relocation.status !== "sure" || r.relocation.why !== undefined;

/** Builds the relocation plan of every anchor in the new script: by line when both are Bardo scripts, else by text. */
export async function planReplace(show: CueShow, picked: Picked, before: ScriptLine[] | null, update = false): Promise<ReplacePlan> {
  const pages = await allText(picked.doc);
  const index = buildIndex(pages);
  const byPage = new Map<number, PageText>(pages.map((p) => [p.page, p]));
  const lines = picked.lines;
  const rows = anchorsOf(show).map(({ owner, label, anchor }): ReplaceRow => {
    const relocation = relocateByLine(anchor, lines ? before : null, lines ?? [], byPage, index);
    // Next to where a removed line was is better than the old page and height, which mean nothing in the new pages.
    return { owner, label, old: anchor, relocation, choice: 0, checked: relocation.status === "sure" || (relocation.why === "removed" && relocation.candidates.length > 0) };
  });
  return { picked, oldPages: show.script?.pageCount ?? 0, rows, changes: before && lines ? changedLines(before, lines) : null, update };
}

/** Where a row's anchor goes: the chosen candidate when checked, otherwise the old place (page kept within the new script). */
export function targetOf(row: ReplaceRow, pages: number): Anchor {
  const cand = row.relocation.candidates[row.choice];
  if (row.checked && cand) return { ...row.old, ...cand.anchor };
  return { ...row.old, page: Math.min(Math.max(1, row.old.page), Math.max(1, pages)) };
}

/** Applies a plan: the new script, every anchor moved as decided. */
export async function applyReplace(t: TFunc, plan: ReplacePlan): Promise<void> {
  const pages = plan.picked.doc.numPages;
  const by = new Map(plan.rows.map((r) => [`${r.owner.kind}:${r.owner.id}`, targetOf(r, pages)]));
  const at = (kind: string, id: string, a: Anchor) => by.get(`${kind}:${id}`) ?? a;
  useReplacePlan.getState().set(null);
  await install(plan.picked, (s) => ({
    ...s,
    notes: s.notes.map((n) => ({ ...n, anchor: at("note", n.id, n.anchor) })),
    gos: s.gos.map((g) => ({ ...g, anchor: at("go", g.id, g.anchor) })),
    speedZones: s.speedZones.map((z) => ({ ...z, from: at("zone", z.id, z.from) })),
  }));
  const moved = plan.rows.filter((r) => r.checked).length;
  useUi.getState().showToast(
    plan.update ? t("Script updated: {n} of {total} notes and GOs on their line.", { n: moved, total: plan.rows.length }) : t("Script replaced: {n} of {total} anchors moved.", { n: moved, total: plan.rows.length }),
  );
}

export function cancelReplace(plan: ReplacePlan) {
  useReplacePlan.getState().set(null);
  void api.stagedDrop([plan.picked.staged]).catch(() => {});
  closePdf(plan.picked.doc);
}

/** "Sostituisci copione…": a new edition of the script; notes and GOs are found again in it. */
export async function replaceScript(t: TFunc): Promise<void> {
  if (!useDoc.getState().show) return;
  const p = await pickScript(t, t("Replace the script"));
  if (!p) return;
  await propose(t, p, false);
}

/** Applies at once when there is nothing to look at, otherwise opens the preview. */
async function propose(t: TFunc, p: Picked, update: boolean): Promise<void> {
  const show = useDoc.getState().show!;
  const old = useScriptDoc.getState();
  const before = old.status === "ready" && old.doc ? await pdfLines(old.doc) : null;
  const plan = await planReplace(show, p, before, update);
  const quiet = update && plan.changes?.length === 0 && !plan.rows.some(toCheck);
  if (!plan.rows.length || quiet) {
    await applyReplace(t, plan);
    useUi.getState().showToast(quiet ? t("Script updated: no line changed.") : t("Script replaced: {n} pages.", { n: p.doc.numPages }));
    return;
  }
  useReplacePlan.getState().set(plan);
}

/* ------------------------------------------------------------------ */
/* The Bardo script changed                                             */
/* ------------------------------------------------------------------ */

/** The fingerprint on disk of the `.bardo` of the show, when it is not the one of the pages; `later`: put off by the user. */
export const useBardoNews = create<{ sha256: string | null; later: string | null }>(() => ({ sha256: null, later: null }));

/** Looks at the `.bardo` on disk (quietly: a missing file is not a problem, the pages are in the show). */
export async function checkBardo(): Promise<void> {
  const { show, filePath } = useDoc.getState();
  const link = show?.script?.bardo;
  const path = link ? await resolveSourcePath(link, filePath).catch(() => null) : null;
  const sha256 = path ? await readWithSha(path).then((r) => r.sha256, () => null) : null;
  if (useDoc.getState().show?.script?.bardo !== link) return;
  useBardoNews.setState({ sha256: link && sha256 && sha256 !== link.sha256 ? sha256 : null });
}

export function startBardoWatch(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const soon = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void checkBardo(), 300);
  };
  soon();
  const unsub = useDoc.subscribe((s, prev) => {
    if (s.show?.script?.bardo !== prev.show?.script?.bardo || s.filePath !== prev.filePath || s.loadRev !== prev.loadRev) soon();
  });
  window.addEventListener("focus", soon);
  return () => {
    unsub();
    if (timer) clearTimeout(timer);
    window.removeEventListener("focus", soon);
  };
}

/** "Aggiorna il copione da Bardo": the same file again; if it is not there any more, asks where it is. */
export async function updateScript(t: TFunc): Promise<void> {
  const { show, filePath } = useDoc.getState();
  const link = show?.script?.bardo;
  if (!link) return;
  const path = await resolveSourcePath(link, filePath).catch(() => null);
  const file = path ? await readWithSha(path).catch(() => null) : null;
  if (!path || !file) {
    useUi.getState().showToast(t("The Bardo script is not where it was: choose it."));
    return replaceScript(t);
  }
  if (file.sha256 && file.sha256 === link.sha256) {
    useUi.getState().showToast(t("The script is already up to date."));
    return;
  }
  const p = await fromBardo(t, path, async () => file);
  if (p) await propose(t, p, true);
}

/* ------------------------------------------------------------------ */
/* Export                                                               */
/* ------------------------------------------------------------------ */

/** "Esporta il PDF…": the PDF inside the show, unchanged, to a file the user chooses. */
export async function exportScript(t: TFunc): Promise<void> {
  const { show, filePath, pending } = useDoc.getState();
  if (!show?.script || show.script.kind !== "pdf") return;
  const part = show.script.part || SCRIPT_PART;
  const name = (show.script.fileName || "script.pdf").replace(/\.bardo$/i, ".pdf");
  try {
    if (isTauri) {
      const dest = await save({ filters: [{ name: "PDF", extensions: ["pdf"] }], defaultPath: name, title: t("Export the PDF") });
      if (!dest) return;
      await api.partExport({ path: filePath, name: part, staged: pending[part] ?? null, dest: /\.pdf$/i.test(dest) ? dest : `${dest}.pdf` });
      useUi.getState().showToast(t("PDF exported: {name}", { name: basename(dest) }));
    } else {
      const bytes = await readScriptBytes();
      if (!bytes) return;
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  } catch (e) {
    await tell(`${t("Could not export the PDF.")}\n${String((e as Error)?.message ?? e)}`);
  }
}

/** Is a script loaded and shown? (menu items) */
export const scriptReady = () => useScriptDoc.getState().status === "ready";
