import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface SessionStart {
  crashed: boolean;
  autosave: string | null;
  openFile: string | null;
}

/** A saved version of a lighting file (a copy in the `.versions` folder next to it). */
export interface VersionEntry {
  path: string;
  name: string;
  modifiedMs: number;
  bytes: number;
}

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) return Promise.reject(new Error(`Not running inside Granvelo (${cmd})`));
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
  pathExists: (path: string) => call<boolean>("path_exists", { path }),
  /** The Bluetooth page of the system settings, to pair a controller. */
  openBluetooth: () => call<void>("open_bluetooth"),
  revealInFolder: (path: string) => call<void>("reveal_in_folder", { path }),
  versionsList: (dir: string) => call<VersionEntry[]>("versions_list", { dir }),
  versionDelete: (path: string) => call<void>("version_delete", { path }),
  soundDevices: () => (isTauri ? call<SoundDevices>("sound_devices") : Promise.resolve<SoundDevices>({ outputs: [], microphones: [] })),
  soundSetSource: (source: SoundSource) => (isTauri ? call<void>("sound_set_source", { source }) : Promise.resolve()),
  /** What is heard now; asking opens the ear for a few seconds. */
  soundHeard: () => (isTauri ? call<SoundHeard>("sound_heard") : Promise.resolve<SoundHeard>({ listening: true, device: null, error: null, level: 0.5 + 0.4 * Math.sin(performance.now() / 300), beats: 0 })),
  phoneEnable: (on: boolean) => call<PhoneInfo>("phone_enable", { on }),
  phoneInfo: () => call<PhoneInfo>("phone_info"),
  phoneNewCode: () => call<PhoneInfo>("phone_new_code"),
  phoneUpdate: (view: string) => call<void>("phone_update", { view }),
  phonePad: (html: string) => call<void>("phone_pad", { html }),
  phonePlot: (html: string) => call<void>("phone_plot", { html }),
  /** Is the launcher installed ("Torna al launcher")? In the browser demo: yes, to see the button. */
  launcherAvailable: () => (isTauri ? call<boolean>("launcher_available") : Promise.resolve(typeof location !== "undefined" && location.search.includes("demo"))),
  openLauncher: (showDir: string) => (isTauri ? call<void>("open_launcher", { showDir }) : Promise.resolve(void console.info("[demo] back to the launcher:", showDir))),
};

/** What the lights that follow the music listen to (src-tauri/src/sound.rs). */
export interface SoundSource {
  microphone: boolean;
  /** null = the usual one of the computer. */
  device: string | null;
}
export interface SoundDevices {
  outputs: string[];
  microphones: string[];
}
export interface SoundHeard {
  listening: boolean;
  device: string | null;
  error: string | null;
  /** 0–1. */
  level: number;
  beats: number;
}

/** The phone remote (see lib/phone.ts and src-tauri/src/remote). */
export interface PhoneInfo {
  enabled: boolean;
  url: string;
  code: string;
  qrSvg: string;
  error: string | null;
}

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
