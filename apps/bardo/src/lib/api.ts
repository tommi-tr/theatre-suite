import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface SessionStart {
  crashed: boolean;
  autosave: string | null;
  openFile: string | null;
}

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) return Promise.reject(new Error(`Not running inside Bardo (${cmd})`));
  return invoke<T>(cmd, args);
}

export const api = {
  appInfo: () => call<{ name: string; version: string; os: string }>("app_info"),
  settingsLoad: () => call<unknown>("settings_load"),
  settingsSave: (settings: unknown) => call<void>("settings_save", { settings }),
  sessionStart: () => call<SessionStart>("session_start"),
  autosaveWrite: (json: string) => call<void>("autosave_write", { json }),
  autosaveClear: () => call<void>("autosave_clear"),
  readText: (path: string) => call<string>("file_read_text", { path }),
  writeText: (path: string, text: string) => call<void>("file_write_text", { path, text }),
  readBytes: async (path: string) => new Uint8Array(await call<ArrayBuffer>("file_read_bytes", { path })),
  writeBytes: (path: string, bytes: Uint8Array) => {
    if (!isTauri) return Promise.reject(new Error("Not running inside Bardo"));
    return invoke<void>("file_write_bytes", bytes, { headers: { "x-path": encodeURIComponent(path) } });
  },
  pathExists: (path: string) => call<boolean>("path_exists", { path }),
  /** Is the launcher installed ("Torna al launcher")? In the browser demo: yes, to see the button. */
  launcherAvailable: () => (isTauri ? call<boolean>("launcher_available") : Promise.resolve(typeof location !== "undefined" && location.search.includes("demo"))),
  openLauncher: (showDir: string) => (isTauri ? call<void>("open_launcher", { showDir }) : Promise.resolve(void console.info("[demo] back to the launcher:", showDir))),
  revealInFolder: (path: string) => call<void>("reveal_in_folder", { path }),
  pdfDirectSupported: () => call<boolean>("pdf_direct_supported"),
  printPage: () => call<void>("print_page"),
  printToPdf: (path: string, page: { widthMm: number; heightMm: number }) => call<void>("print_to_pdf", { path, page }),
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

/** Families of the fonts installed on the computer (empty when unknown). */
export async function systemFonts(): Promise<string[]> {
  if (isTauri) return call<string[]>("system_fonts");
  // In a plain browser: the Local Font Access API, where available.
  const q = (window as unknown as { queryLocalFonts?: () => Promise<{ family: string }[]> }).queryLocalFonts;
  if (!q) return [];
  const list = await q.call(window);
  return [...new Set(list.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
}

/** Test stand-in for the spelling of the native side, in a plain browser. */
type SpellMock = { check: (lang: string, words: string[]) => string[]; suggest: (lang: string, word: string) => string[] };
const spellMock = () => (window as unknown as { __bardoSpell?: SpellMock }).__bardoSpell;

/** Is spelling available? (Inside Bardo, yes; in a plain browser, only with the test stand-in.) */
export const spellAvailable = () => isTauri || !!spellMock();

/** The words the dictionary of `lang` does not know. */
export async function spellCheck(lang: string, words: string[]): Promise<string[]> {
  if (isTauri) return call<string[]>("spell_check", { lang, words });
  return spellMock()?.check(lang, words) ?? [];
}

/** Corrections for a word, the most likely first. */
export async function spellSuggest(lang: string, word: string): Promise<string[]> {
  if (isTauri) return call<string[]>("spell_suggest", { lang, word });
  return spellMock()?.suggest(lang, word) ?? [];
}
