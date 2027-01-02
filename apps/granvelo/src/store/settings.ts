import { create } from "zustand";
import { debounce, type Lang, type ThemePref } from "@theatre-suite/core";
import { api, isTauri, type SoundSource } from "../lib/api";
import type { PadLayout } from "@theatre-suite/core";
import type { PadLook } from "@theatre-suite/ui";
import { DEFAULT_PAD_MAP, normalizePadLayouts, normalizePadMap, type PadMap, type PadSpeed } from "../lib/pad";

/** How intensities are written in the desk: DMX steps 0–255 or percent. */
export type Units = "dmx" | "percent";
/** Family of the USB-DMX cable: recognised automatically, or chosen by hand (Connections → DMX cable). */
export type DmxType = "auto" | "pro" | "open";
/** Detail of the stage preview (10_granvelo.md, "Anteprima e computer vecchi"). */
export type PreviewDetail = "essential" | "medium" | "high" | "auto";
/** What the automatic detail measured on this computer: the level it chose, the typical time of one picture, and when. */
export interface AutoDetail {
  level: "essential" | "medium" | "high";
  /** Typical time to draw one picture of the richest preview, in milliseconds. */
  ms: number;
  at: number;
}
/** The desk under the Show: none, groups only ("Gruppi"), one fader per light, every channel packed tight ("Stretto"), every channel. */
export type ShowDesk = "none" | "mini" | "compact" | "narrow" | "extended";

/** What is written on the light plot ("Schema luci"). */
export interface PlotShow {
  addresses: boolean;
  names: boolean;
  colours: boolean;
  aim: boolean;
}

/**
 * Settings of this computer (saved in Granvelo's data folder, not in the show). What belongs to the show —
 * memories bound to addresses or lights, default crossfade, emergency memory — is saved in the `.granvelo`
 * file (`settings` of the document) and edited from the same Settings window.
 */
export interface Settings {
  version: 1;
  language: Lang;
  theme: ThemePref;
  units: Units;
  /**
   * Port of the chosen USB-DMX cable ("COM3"); null = automatic (the first cable found). With type "auto" the
   * port is only tried first; with Pro or Open DMX it is used as it is.
   */
  dmxDevice: string | null;
  dmxType: DmxType;
  previewDetail: PreviewDetail;
  /** Result of the last measurement of "Automatica" (null = never measured). */
  autoDetail: AutoDetail | null;
  /** Seconds of "Fade to black" (F in the Show), down and back up. */
  ftbSeconds: number;
  showDesk: ShowDesk;
  /** Share (0–1) of the Banco's height taken by the faders under the stage. */
  deskSplit: number;
  /** Share (0–1) of the Show's height taken by the desk; null = all the room left under the strip. */
  showSplit: number | null;
  /** Banco and Show: the group faders are shown next to the lights (not in the "Gruppi" desk, which is only them). */
  deskGroups: boolean;
  /** Banco and Show: the Grand Master ("Main") is shown next to the lights. */
  deskMain: boolean;
  /** What the light plot shows besides bars and lights. */
  plot: PlotShow;
  /** A game controller (PlayStation or another) moves the desk and gives GO, in Banco and Show. */
  gamepad: boolean;
  /** Whose names and drawing the buttons have; "auto" = recognised by the controller itself. */
  padLook: "auto" | PadLook;
  /** Which button does what (one button, one action). Before 0.8.0 it was `padButtons`, only for the Show: not read any more. */
  padMap: PadMap;
  /** How fast the right stick moves the spot of the heads. */
  padSpeed: PadSpeed;
  /** The lights blink twice when the controller saves a memory. */
  padFlicker: boolean;
  /** Controllers whose buttons were learned one by one ("Riconosci i tasti"), by their id. */
  padLayouts: Record<string, PadLayout>;
  /** A short vibration confirms the command. */
  padVibrate: boolean;
  /** How the live stage window sees the stage. */
  stageSeen: "front" | "plan" | "both" | "free";
  /** How the preview of the Banco is seen: the same choices as the live stage window. */
  deskSeen: "front" | "plan" | "both" | "free";
  /** What the lights that follow the music listen to: the sound of the computer or a microphone; `device` null = the usual one. */
  sound: SoundSource;
  /** The phone remote is on (a page on the local Wi-Fi for the technicians on stage). */
  phoneEnabled: boolean;
  recentFiles: string[];
}

function systemLanguage(): Lang {
  return typeof navigator !== "undefined" && /^it\b/i.test(navigator.language) ? "it" : "en";
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  language: systemLanguage(),
  // Stage app: dark by default (02_design.md).
  theme: "dark",
  units: "dmx",
  dmxDevice: null,
  dmxType: "auto",
  previewDetail: "medium",
  autoDetail: null,
  ftbSeconds: 5,
  showDesk: "compact",
  deskSplit: 0.62,
  showSplit: null,
  deskGroups: true,
  deskMain: true,
  plot: { addresses: true, names: false, colours: true, aim: false },
  gamepad: false,
  padLook: "auto",
  padMap: DEFAULT_PAD_MAP,
  padSpeed: "normal",
  padFlicker: true,
  padLayouts: {},
  padVibrate: false,
  stageSeen: "both",
  deskSeen: "both",
  sound: { microphone: false, device: null },
  phoneEnabled: false,
  recentFiles: [],
};

const LOCAL_KEY = "granvelo.settings";

const pick = <T extends string>(v: unknown, allowed: readonly T[], def: T): T => (allowed.includes(v as T) ? (v as T) : def);

function readAutoDetail(v: unknown): AutoDetail | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const level = pick<AutoDetail["level"]>(o.level, ["essential", "medium", "high"], "medium");
  if (typeof o.ms !== "number" || !Number.isFinite(o.ms) || o.ms < 0 || typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
  return { level, ms: Math.round(o.ms * 10) / 10, at: o.at };
}

const share = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(0.9, Math.max(0.1, v)) * 1000) / 1000 : null);

function readPlotShow(v: unknown): PlotShow {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS.plot;
  const bit = (k: keyof PlotShow) => (typeof o[k] === "boolean" ? (o[k] as boolean) : d[k]);
  return { addresses: bit("addresses"), names: bit("names"), colours: bit("colours"), aim: bit("aim") };
}

function readSound(v: unknown): SoundSource {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { microphone: o.microphone === true, device: typeof o.device === "string" && o.device ? o.device.slice(0, 300) : null };
}

export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    version: 1,
    language: pick<Lang>(r.language, ["it", "en"], DEFAULT_SETTINGS.language),
    theme: pick<ThemePref>(r.theme, ["dark", "light", "system"], "dark"),
    units: pick<Units>(r.units, ["dmx", "percent"], "dmx"),
    dmxDevice: typeof r.dmxDevice === "string" && r.dmxDevice ? r.dmxDevice.slice(0, 200) : null,
    dmxType: pick<DmxType>(r.dmxType, ["auto", "pro", "open"], "auto"),
    previewDetail: pick<PreviewDetail>(r.previewDetail, ["essential", "medium", "high", "auto"], "medium"),
    autoDetail: readAutoDetail(r.autoDetail),
    ftbSeconds: typeof r.ftbSeconds === "number" && Number.isFinite(r.ftbSeconds) ? Math.round(Math.min(60, Math.max(0, r.ftbSeconds)) * 10) / 10 : DEFAULT_SETTINGS.ftbSeconds,
    showDesk: pick<ShowDesk>(r.showDesk, ["none", "mini", "compact", "narrow", "extended"], "compact"),
    deskSplit: share(r.deskSplit) ?? DEFAULT_SETTINGS.deskSplit,
    showSplit: share(r.showSplit),
    deskGroups: r.deskGroups !== false,
    deskMain: r.deskMain !== false,
    plot: readPlotShow(r.plot),
    gamepad: r.gamepad === true,
    padLook: pick<Settings["padLook"]>(r.padLook, ["auto", "playstation", "xbox", "nintendo"], "auto"),
    padMap: normalizePadMap(r.padMap),
    padSpeed: pick<PadSpeed>(r.padSpeed, ["slow", "normal", "fast"], "normal"),
    padFlicker: r.padFlicker !== false,
    padLayouts: normalizePadLayouts(r.padLayouts),
    padVibrate: r.padVibrate === true,
    stageSeen: pick<Settings["stageSeen"]>(r.stageSeen, ["front", "plan", "both", "free"], "both"),
    deskSeen: pick<Settings["deskSeen"]>(r.deskSeen, ["front", "plan", "both", "free"], "both"),
    sound: readSound(r.sound),
    phoneEnabled: r.phoneEnabled === true,
    recentFiles: Array.isArray(r.recentFiles) ? r.recentFiles.filter((x): x is string => typeof x === "string").slice(0, 10) : [],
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
