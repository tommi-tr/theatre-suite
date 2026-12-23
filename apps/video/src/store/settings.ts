import { create } from "zustand";
import { debounce, type Lang, type ThemePref } from "@theatre-suite/core";
import { api, isTauri } from "../lib/api";

/** Settings of this computer (saved in Video's data folder, not in the show). */
export interface Settings {
  version: 1;
  language: Lang;
  theme: ThemePref;
  recentFiles: string[];
  /** Entering Show opens the screens by itself. */
  openOnShow: boolean;
  /** Pictures wider than this are made smaller when they are added. */
  maxImage: 1920 | 3840;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  language: "it",
  // Stage app: dark by default (02_design.md).
  theme: "dark",
  recentFiles: [],
  openOnShow: true,
  maxImage: 3840,
};

const LOCAL_KEY = "video.settings";

const pick = <T extends string>(v: unknown, allowed: readonly T[], def: T): T => (allowed.includes(v as T) ? (v as T) : def);

export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    version: 1,
    language: pick<Lang>(r.language, ["it", "en"], DEFAULT_SETTINGS.language),
    theme: pick<ThemePref>(r.theme, ["dark", "light", "system"], "dark"),
    recentFiles: Array.isArray(r.recentFiles) ? r.recentFiles.filter((x): x is string => typeof x === "string").slice(0, 10) : [],
    openOnShow: typeof r.openOnShow === "boolean" ? r.openOnShow : DEFAULT_SETTINGS.openOnShow,
    maxImage: r.maxImage === 1920 ? 1920 : 3840,
  };
}

const persist = debounce((s: Settings) => {
  if (isTauri) api.settingsSave(s).catch((e) => console.error("settings not saved", e));
  else {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
    } catch {
      /* preview without storage */
    }
  }
}, 400);

interface SettingsStore {
  settings: Settings;
  loaded: boolean;
  load: () => Promise<void>;
  update: (patch: Partial<Settings>) => void;
  addRecent: (path: string) => void;
  removeRecent: (path: string) => void;
}

export const useSettings = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    let raw: unknown = {};
    try {
      raw = isTauri ? await api.settingsLoad() : JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "{}");
    } catch {
      raw = {};
    }
    set({ settings: normalizeSettings(raw), loaded: true });
  },
  update: (patch) => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    persist(settings);
  },
  addRecent: (path) => {
    const list = [path, ...get().settings.recentFiles.filter((p) => p !== path)].slice(0, 10);
    get().update({ recentFiles: list });
  },
  removeRecent: (path) => get().update({ recentFiles: get().settings.recentFiles.filter((p) => p !== path) }),
}));
