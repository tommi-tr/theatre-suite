import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Lang } from "@theatre-suite/core";
import { memFs } from "./memFs";

export interface SessionStart {
  crashed: boolean;
  autosave: string | null;
  openFile: string | null;
}

/** One entry of the `.tvideo` zip other than `show.json`. */
export interface PartInfo {
  name: string;
  size: number;
}

export interface ShowOpened {
  showJson: string;
  parts: PartInfo[];
  sha256: string;
}

export interface ShowSaved {
  parts: PartInfo[];
  sha256: string;
}

/** A part to add or replace: bytes in base64 (`data`) or a file on disk copied by the native side (`fromPath`). */
export interface AddPart {
  name: string;
  data?: string;
  fromPath?: string;
}

export interface ShowSaveArgs {
  path: string;
  /** Where unchanged parts come from (Save as). */
  sourcePath?: string | null;
  /** New show.json; null keeps the one in the file. */
  showJson: string | null;
  addParts?: AddPart[];
  removeParts?: string[];
}

/** A part copied to Video's autosave folder until the next save (survives a crash). */
export interface StagedPart {
  path: string;
  sha256: string;
  size: number;
}

/** A saved version of a show file (a copy in the `.versions` folder next to it). */
export interface VersionEntry {
  path: string;
  name: string;
  modifiedMs: number;
  bytes: number;
  kind: "named" | "auto";
  note: string;
  appVersion: string;
  damaged: boolean;
}

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const isDemo = !isTauri && typeof location !== "undefined" && new URLSearchParams(location.search).has("demo");

/**
 * The commands of the app. In a plain browser (the `/?demo` preview) every call has a stand-in: show files live in
 * memory (`memFs`), settings in localStorage (store/settings), the rest answers harmlessly. The projection commands
 * are in `lib/projection.ts`.
 */
export const api = {
  setLanguage: (lang: Lang) => (isTauri ? invoke<void>("set_language", { lang }) : Promise.resolve()),
  settingsLoad: () => (isTauri ? invoke<unknown>("settings_load") : Promise.resolve({})),
  settingsSave: (settings: unknown) => (isTauri ? invoke<void>("settings_save", { settings }) : Promise.resolve()),
  sessionStart: () => (isTauri ? invoke<SessionStart>("session_start") : Promise.resolve<SessionStart>({ crashed: false, autosave: null, openFile: null })),
  autosaveWrite: (json: string) => (isTauri ? invoke<void>("autosave_write", { json }) : Promise.resolve()),
  autosaveClear: () => (isTauri ? invoke<void>("autosave_clear") : Promise.resolve()),
  readText: (path: string) => (isTauri ? invoke<string>("file_read_text", { path }) : Promise.reject(new Error(`io: ${path}`))),
  /** Any file the user chose (an image, a PDF of slides), as bytes. */
  readBytes: async (path: string): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await invoke<ArrayBuffer>("file_read_bytes", { path })),
  pathExists: (path: string) => (isTauri ? invoke<boolean>("path_exists", { path }) : Promise.resolve(memFs.exists(path))),
  revealInFolder: (path: string) => (isTauri ? invoke<void>("reveal_in_folder", { path }) : Promise.resolve()),
  showOpen: (path: string) => (isTauri ? invoke<ShowOpened>("plugin:projection|show_open", { path }) : memFs.open(path)),
  showSave: (a: ShowSaveArgs) =>
    isTauri
      ? invoke<ShowSaved>("show_save", { path: a.path, sourcePath: a.sourcePath ?? null, showJson: a.showJson, addParts: a.addParts ?? [], removeParts: a.removeParts ?? [] })
      : memFs.save(a),
  /** Stages bytes made by the interface (an image, a thumbnail, a slide) as a pending part. */
  partStageBytes: async (bytes: Uint8Array, name: string): Promise<StagedPart> =>
    isTauri ? invoke<StagedPart>("part_stage_bytes", bytes, { headers: { name } }) : { path: memFs.stage(bytes, name), sha256: "", size: bytes.length },
  stagedExists: (path: string) => (isTauri ? invoke<boolean>("path_exists", { path }) : Promise.resolve(memFs.stagedExists(path))),
  stagedDrop: (paths: string[]) => (isTauri ? invoke<void>("staged_drop", { paths }) : Promise.resolve(memFs.stagedDrop(paths))),
  versionsList: (path: string) => (isTauri ? invoke<VersionEntry[]>("versions_list", { path }) : memFs.versionsList(path)),
  versionSave: (path: string, name: string, kind: "named" | "auto", note: string) =>
    isTauri ? invoke<string>("version_save", { path, name, kind, note }) : memFs.versionSave(path, name, kind, note),
  versionRestore: (path: string, version: string) => (isTauri ? invoke<ShowSaved>("version_restore", { path, version }) : memFs.versionRestore(path, version)),
  versionDelete: (path: string) => (isTauri ? invoke<void>("version_delete", { path }) : memFs.versionDelete(path)),
  /** Is the launcher installed ("Torna al launcher")? In the browser demo: yes, to see the button. */
  launcherAvailable: () => (isTauri ? invoke<boolean>("launcher_available") : Promise.resolve(isDemo)),
  openLauncher: (showDir: string) => (isTauri ? invoke<void>("open_launcher", { showDir }) : Promise.resolve()),
};

/** The app window (a harmless stand-in when the interface runs in a plain browser). */
export const appWindow: ReturnType<typeof getCurrentWindow> = isTauri
  ? getCurrentWindow()
  : ({
      minimize: async () => {},
      toggleMaximize: async () => {},
      close: async () => window.close(),
      destroy: async () => window.close(),
      isMaximized: async () => false,
      onResized: async () => () => {},
      onCloseRequested: async () => () => {},
    } as unknown as ReturnType<typeof getCurrentWindow>);

export async function onEvent<T>(name: string, fn: (payload: T) => void): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  return listen<T>(name, (e) => fn(e.payload));
}
