import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppsView, Preferences, RecentFile } from "./types";
import { demo } from "./demo";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) return demo(cmd, args) as Promise<T>;
  return invoke<T>(cmd, args);
}

export const api = {
  appInfo: () => call<{ version: string; os: string }>("app_info"),
  settingsLoad: () => call<Preferences>("settings_load"),
  settingsSave: (preferences: Preferences) => call<void>("settings_save", { preferences }),

  appsStatus: () => call<AppsView>("apps_status"),
  appLaunch: (appId: string) => call<void>("app_launch", { appId }),
  recentFiles: () => call<RecentFile[]>("recent_files"),
  appOpenRecent: (appId: string, path: string) => call<void>("app_open_recent", { appId, path }),
  recentShowInFolder: (appId: string, path: string) => call<void>("recent_show_in_folder", { appId, path }),
  appInstall: (appId: string, version: string, keep: boolean) => call<AppsView>("app_install", { appId, version, keep }),
  appUninstall: (appId: string) => call<AppsView>("app_uninstall", { appId }),
  appHold: (appId: string, keep: boolean) => call<AppsView>("app_hold", { appId, keep }),
  updatesCheck: () => call<AppsView>("updates_check"),
  updatesCheckIfDue: () => call<AppsView | null>("updates_check_if_due"),
};

export function appWindow() {
  return isTauri ? getCurrentWindow() : null;
}

export function onEvent<T>(name: string, cb: (payload: T) => void): Promise<UnlistenFn> {
  if (!isTauri) return Promise.resolve(() => {});
  return listen<T>(name, (e) => cb(e.payload));
}

/** Opens a web address (https only) in the person's own browser. */
export async function openLink(url: string): Promise<void> {
  if (!url.startsWith("https://")) return;
  if (!isTauri) {
    window.open(url, "_blank", "noopener");
    return;
  }
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  await openUrl(url);
}
