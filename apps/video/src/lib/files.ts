import { message, open, save } from "@tauri-apps/plugin-dialog";
import { basename, findShow, type TFunc } from "@theatre-suite/core";
import { confirmSave, confirmYesNo } from "@theatre-suite/ui";
import { native, newShow, ParseError, parseShowText, serializeShow, usedParts, type Show } from "@theatre-suite/projection";
import { api, isDemo, isTauri, type VersionEntry } from "./api";
import { APP_VERSION } from "./version";
import { outsideFiles, renameFiles } from "../model/edit";
import { historyShows, useDoc } from "../store/doc";
import { useSettings } from "../store/settings";
import { useUi, type Mode } from "../store/ui";
import { useStage } from "../store/stage";

const EXT = /\.tvideo$/i;
const FILTER = [{ name: "Video", extensions: ["tvideo"] }];
const dirname = (p: string): string => p.replace(/[\\/][^\\/]*$/, "");
const parse = (text: string): Show => parseShowText(text);

/** Errors are `code: detail`, from the native side and from the reading of the show. */
const errorText = (e: unknown): string => (e instanceof ParseError ? `${e.code}: ${e.message}` : String((e as Error)?.message ?? e));
const errorCode = (e: unknown): string => /^([a-z][a-z-]+)(:|$)/.exec(errorText(e))?.[1] ?? "";
const errorDetail = (e: unknown): string => errorText(e).replace(/^[a-z][a-z-]+:?\s*/, "").replace(errorCode(e), "").trim();

/** A sentence for the user from an error of the native side or of the model. */
export function fileErrorText(t: TFunc, e: unknown): string {
  const detail = errorDetail(e);
  switch (errorCode(e)) {
    case "not-zip":
    case "not-show":
      return t("This is not a Video show file (.tvideo).");
    case "newer":
      return t("This file was saved with a newer version of Video. Please update Video to open it.");
    case "damaged":
      return `${t("The file is damaged and cannot be opened.")}${detail ? `\n(${detail})` : ""}`;
    case "io":
      return `${t("The file cannot be read or written here.")}${detail ? `\n(${detail})` : ""}`;
    default:
      return detail || String(e);
  }
}

/** Problems are told in a window in the app, a toast in the browser preview. */
async function tell(text: string): Promise<void> {
  if (isTauri) await message(text, { title: "Video", kind: "error" });
  else useUi.getState().showToast(text, "error");
}

/** Suggested name: the title of the show (or of the launcher's show). */
export function suggestedName(t: TFunc): string {
  const { band, show } = useDoc.getState();
  const base = show?.title.trim() || band?.title || t("New show");
  return `${base}.tvideo`.replace(/[\\/:*?"<>|]/g, "-");
}

/** The show of the launcher: its index next to the file (in the demo, La locandiera). */
export async function detectShow(path: string | null): Promise<void> {
  if (!isTauri) {
    if (isDemo && path) {
      const { DEMO_BAND, DEMO_PATH } = await import("./demo");
      useDoc.getState().setBand(path === DEMO_PATH ? DEMO_BAND : null);
    }
    return;
  }
  if (!path) return useDoc.getState().setBand(null);
  const band = await findShow(path, { exists: api.pathExists, read: api.readText });
  if (useDoc.getState().filePath === path) useDoc.getState().setBand(band);
}

function afterLoad() {
  const ui = useUi.getState();
  ui.setMode("prepare");
  ui.select([]);
}

/** A save in progress: a second Ctrl+S (or a key held down) waits for it instead of writing at the same time. */
let saving: Promise<boolean> | null = null;

export async function saveDoc(t: TFunc, saveAs = false): Promise<boolean> {
  if (saving) {
    // A plain save while another one runs: that one already writes the show (edits made meanwhile stay unsaved).
    if (!saveAs) return saving;
    await saving.catch(() => false);
  }
  saving = doSave(t, saveAs);
  try {
    return await saving;
  } finally {
    saving = null;
  }
}

/** The show goes to another folder: its videos go with it, the presentations are found again where they are. */
async function bringFiles(t: TFunc, from: string, to: string): Promise<void> {
  const show = useDoc.getState().show;
  if (!isTauri || !show || dirname(from) === dirname(to)) return;
  const { videos, originals } = outsideFiles(show);
  const moved = new Map<string, string>();
  const ui = useUi.getState();
  const own = !ui.busy;
  try {
    for (const rel of videos) {
      const path = await native.resolvePath(from, rel);
      // A video already missing stays missing: "Check everything" tells it.
      if (!path || !(await api.pathExists(path))) continue;
      if (own) ui.setBusy({ text: t("Copying {name} next to the show…", { name: basename(rel) }), progress: 0 });
      moved.set(rel, await native.copyVideo(to, path));
    }
    for (const rel of originals) {
      const path = await native.resolvePath(from, rel);
      if (path) moved.set(rel, (await native.relativePath(to, path)) ?? path);
    }
  } finally {
    if (own) ui.setBusy(null);
  }
  if ([...moved].some(([a, b]) => a !== b)) useDoc.getState().change((s) => renameFiles(s, moved));
}

async function doSave(t: TFunc, saveAs: boolean): Promise<boolean> {
  const st = useDoc.getState();
  if (!st.show) return false;
  let path = st.filePath;
  if (!path || saveAs) {
    if (!isTauri) {
      useUi.getState().showToast(t("In this preview files are not saved: install Video to save."));
      return false;
    }
    const chosen = await save({ filters: FILTER, defaultPath: path ?? suggestedName(t), title: t("Save the show") });
    if (!chosen) return false;
    path = EXT.test(chosen) ? chosen : `${chosen}.tvideo`;
  }
  try {
    if (path === st.filePath) await keepOldContentOnce(t, path);
    else if (st.filePath) await bringFiles(t, st.filePath, path);
    // What is written: the show and the pending parts as they are now (edits made during the save stay dirty).
    const { show, pending, filePath } = useDoc.getState();
    if (!show) return false;
    // Unchanged parts come from the file the show was opened from (also for Save as); none for a new show.
    const source = filePath && (await api.pathExists(filePath)) ? filePath : null;
    // Pictures no step uses any more (not even one undo could bring back) leave the file.
    const used = new Set([show, ...historyShows()].flatMap((x) => [...usedParts(x)]));
    const drop = new Set([...useDoc.getState().parts.map((p) => p.name), ...Object.keys(pending)].filter((n) => !used.has(n)));
    const addParts = Object.entries(pending)
      .filter(([name]) => !drop.has(name))
      .map(([name, fromPath]) => ({ name, fromPath }));
    const removeParts = source ? [...drop].filter((n) => useDoc.getState().parts.some((p) => p.name === n)) : [];
    const saved = await api.showSave({ path, sourcePath: source, showJson: serializeShow(show, APP_VERSION), addParts, removeParts });
    useDoc.getState().markSaved(path, saved.parts, saved.sha256, show, pending);
    useSettings.getState().addRecent(path);
    writeAutosaveNow();
    // The staged copies are in the file now.
    const done = Object.values(pending).filter((p) => !Object.values(useDoc.getState().pending).includes(p));
    if (done.length) void api.stagedDrop(done).catch(() => {});
    void detectShow(path);
    if (!isTauri) useUi.getState().showToast(t("Saved in this preview only: nothing is written on the disk."));
    return true;
  } catch (e) {
    await tell(`${t("Could not save the file.")}\n${fileErrorText(t, e)}`);
    return false;
  }
}

/** Asks what to do with unsaved changes. False if the user cancelled. */
export async function confirmDiscard(t: TFunc): Promise<boolean> {
  if (!useDoc.getState().dirty || !useDoc.getState().show) return true;
  const choice = await confirmSave({
    title: t("Unsaved changes"),
    message: t("There are unsaved changes. Save them first?"),
    cancel: t("Cancel"),
    discard: t("Don't save"),
    save: t("Save"),
    close: t("Close"),
  });
  if (choice === "save") return saveDoc(t);
  return choice === "discard";
}

export async function openDocPath(t: TFunc, path: string): Promise<boolean> {
  try {
    const opened = await api.showOpen(path);
    const show = parse(opened.showJson);
    useDoc.getState().load(show, { filePath: path, dirty: false, parts: opened.parts, sha256: opened.sha256 });
    useSettings.getState().addRecent(path);
    afterLoad();
    void detectShow(path);
    return true;
  } catch (e) {
    await tell(`${t("Could not open {name}.", { name: basename(path) })}\n${fileErrorText(t, e)}`);
    return false;
  }
}

export async function openDocDialog(t: TFunc): Promise<void> {
  if (!isTauri) {
    useUi.getState().showToast(t("In this preview files cannot be opened: try the demo show."));
    return;
  }
  if (!(await confirmDiscard(t))) return;
  const chosen = await open({ filters: FILTER, multiple: false, directory: false, title: t("Open a show") });
  if (typeof chosen === "string") await openDocPath(t, chosen);
}

/** Opens a recent file, or says it is gone and drops it from the list. */
export async function openRecent(t: TFunc, path: string): Promise<void> {
  if (!(await confirmDiscard(t))) return;
  if (!(await api.pathExists(path))) {
    useSettings.getState().removeRecent(path);
    useUi.getState().showToast(t("{name} is no longer there: removed from the list.", { name: basename(path) }), "error");
    return;
  }
  await openDocPath(t, path);
}

/** "New show": asks about unsaved changes, then the title. */
export async function newDocDialog(t: TFunc): Promise<void> {
  if (!(await confirmDiscard(t))) return;
  useUi.getState().openDialog("newShow");
}

/** Creates the new show in memory (the unsaved changes were already dealt with); saved with the first Save. */
export function createDoc(title: string): void {
  useDoc.getState().load(newShow(title), { filePath: null, dirty: false });
  afterLoad();
}

/** The demo show (browser preview): La locandiera / Proiezioni.tvideo, in memory. */
export async function openDemo(): Promise<void> {
  const { DEMO_PATH, putDemoFile } = await import("./demo");
  await putDemoFile();
  const opened = await api.showOpen(DEMO_PATH);
  useDoc.getState().load(parse(opened.showJson), { filePath: DEMO_PATH, dirty: false, parts: opened.parts, sha256: opened.sha256 });
  afterLoad();
  await detectShow(DEMO_PATH);
}

/* ------------------------------------------------------------------ */
/* Versions (`Proiezioni.tvideo` → `Proiezioni.versions/`) */
/* ------------------------------------------------------------------ */
//
// Named versions are made by the user and are never removed by Video. Automatic ones (`…_auto.tvideo`) are made
// before the first save of a session over an existing file and before going back to a version; the newest 30
// are kept. A version is a whole copy of the file (images included), parts copied raw.

const AUTO_KEEP = 30;
const autoDone = new Set<string>();

export const versionsDirOf = (filePath: string) => filePath.replace(EXT, "") + ".versions";
const two = (n: number) => String(n).padStart(2, "0");
const stampOf = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;

export async function writeVersion(filePath: string, kind: "named" | "auto", note: string): Promise<string> {
  const path = await api.versionSave(filePath, `${stampOf()}${kind === "auto" ? "_auto" : ""}.tvideo`, kind, note);
  if (kind === "auto") {
    const all = await api.versionsList(filePath).catch(() => [] as VersionEntry[]);
    for (const old of all.filter((v) => v.kind === "auto").slice(AUTO_KEEP)) await api.versionDelete(old.path).catch(() => {});
  }
  return path;
}

async function keepOldContentOnce(t: TFunc, path: string): Promise<void> {
  if (autoDone.has(path)) return;
  autoDone.add(path);
  try {
    if (await api.pathExists(path)) await writeVersion(path, "auto", t("Before the first save of this session"));
  } catch {
    // A version that cannot be kept must never stop the save.
  }
}

export async function saveNamedVersion(t: TFunc, note: string): Promise<boolean> {
  if (!(await saveDoc(t))) return false;
  const st = useDoc.getState();
  if (!st.filePath) return false;
  try {
    await writeVersion(st.filePath, "named", note.trim());
    return true;
  } catch (e) {
    await tell(`${t("Could not save the version.")}\n${fileErrorText(t, e)}`);
    return false;
  }
}

/** Goes back to a version: the file as it is now is kept as an automatic version, then the version replaces it. */
export async function restoreVersion(t: TFunc, v: VersionEntry): Promise<boolean> {
  if (!(await confirmDiscard(t))) return false;
  const st = useDoc.getState();
  if (!st.filePath) return false;
  const path = st.filePath;
  try {
    await writeVersion(path, "auto", t("Before going back to another version"));
    await api.versionRestore(path, v.path);
    return openDocPath(t, path);
  } catch (e) {
    await tell(`${t("Could not open {name}.", { name: v.name })}\n${fileErrorText(t, e)}`);
    return false;
  }
}

function confirmBox(t: TFunc, text: string, okLabel: string): Promise<boolean> {
  return confirmYesNo({ title: t("Please confirm"), message: text, cancel: t("Cancel"), confirm: okLabel, danger: true, close: t("Close") });
}

export const confirmRestoreVersion = (t: TFunc) =>
  confirmBox(t, t("Go back to this version? The file as it is now is kept as an automatic version first."), t("Go back"));

export const confirmDeleteVersion = (t: TFunc) => confirmBox(t, t("Delete this version? It cannot be brought back."), t("Delete"));

/* ------------------------------------------------------------------ */
/* Autosave and crash recovery                                          */
/* ------------------------------------------------------------------ */
//
// The autosave keeps show.json and the path of the file in Video's data folder. Saved parts are in the file on disk;
// parts added since the last save are staged copies in the autosave folder, listed in `pendingParts`. After a crash
// Video offers to recover it all; nothing goes to the screens by itself.

interface AutosaveData {
  savedAt: string;
  filePath: string | null;
  dirty: boolean;
  showJson: string;
  /** Part name → staged copy (see store/doc `pending`). */
  pendingParts?: Record<string, string>;
  /** Where the show was: recovery waits on the same step. */
  standby?: string | null;
  mode?: Mode;
}

function snapshot(show: Show): string {
  const st = useDoc.getState();
  const data: AutosaveData = { savedAt: new Date().toISOString(), filePath: st.filePath, dirty: st.dirty, showJson: serializeShow(show, APP_VERSION), pendingParts: st.pending, standby: useStage.getState().play?.standby ?? null, mode: useUi.getState().mode };
  return JSON.stringify(data);
}

/** The autosave being written, so a clear can wait for it (the order of two calls is not guaranteed). */
let autosaveWriting: Promise<void> = Promise.resolve();
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

function writeAutosaveNow() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = null;
  if (!isTauri) return;
  const show = useDoc.getState().show;
  const text = show ? snapshot(show) : null;
  autosaveWriting = autosaveWriting.then(() => (text ? api.autosaveWrite(text) : api.autosaveClear())).catch((e) => console.error("autosave failed", e));
}

function autosaveSoon() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(writeAutosaveNow, 1500);
}

/** Every change is copied to Video's data folder within ~1.5 s. */
export function startAutosave(): () => void {
  const a = useDoc.subscribe((s, prev) => {
    if (s.show !== prev.show || s.filePath !== prev.filePath || s.dirty !== prev.dirty || s.pending !== prev.pending) autosaveSoon();
  });
  // Every GO changes where the show is: kept at once (a crash restarts from there).
  const b = useStage.subscribe((s, prev) => {
    if (s.play?.standby !== prev.play?.standby) writeAutosaveNow();
  });
  return () => {
    a();
    b();
  };
}

/** Drops a planned autosave and waits for one being written: after this, clearing the autosave is final. */
export async function cancelAutosave(): Promise<void> {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = null;
  await autosaveWriting;
}

export async function restoreAutosave(text: string): Promise<boolean> {
  try {
    const a = JSON.parse(text) as AutosaveData;
    const show = parse(a.showJson);
    let parts = undefined;
    let sha256 = null;
    if (a.filePath && (await api.pathExists(a.filePath))) {
      const opened = await api.showOpen(a.filePath).catch(() => null);
      parts = opened?.parts;
      sha256 = opened?.sha256 ?? null;
    }
    // Pending parts come back if their staged copy is still there.
    const pending: Record<string, string> = {};
    for (const [name, path] of Object.entries(a.pendingParts ?? {})) if (typeof path === "string" && (await api.stagedExists(path))) pending[name] = path;
    useDoc.getState().load(show, { filePath: a.filePath, dirty: a.dirty || Object.keys(pending).length > 0, parts, sha256, pending });
    afterLoad();
    if (a.mode === "show") {
      useUi.getState().setMode("show");
      if (a.standby) useStage.getState().projector?.standby(a.standby);
    }
    void detectShow(a.filePath);
    return true;
  } catch {
    return false;
  }
}

/** Closes the show and goes back to the first screen. */
export async function closeDoc(t: TFunc): Promise<void> {
  if (!(await confirmDiscard(t))) return;
  useDoc.getState().close();
  await cancelAutosave();
  if (isTauri) await api.autosaveClear().catch(() => {});
}
