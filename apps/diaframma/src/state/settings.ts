import { create } from "zustand";
import type { Lang, ThemePref } from "@theatre-suite/core";
import { debounce } from "@theatre-suite/core";
import { api } from "../lib/api";
import type { OthersOnGo } from "./types";
import type { CrossLaw, DeckParams, Side } from "../lib/decks";
import { newDeckParams } from "../lib/decks";
import type { FadeShape, ToneSet } from "../lib/tone";
import { sanitizeParams, sanitizeTone } from "../lib/sanitize";

/** How the Console was left: decks on screen, outputs, times. The sounds on the decks are not kept. */
export interface ConsoleSettings {
  decks: 2 | 4;
  /** Output of every deck; null = the main output. */
  outputs: (string | null)[];
  sides: Side[];
  keepPitch: boolean[];
  law: CrossLaw;
  crossSec: number;
  loopSec: number;
  fadeSec: number;
  /** Level (0…1) of "fade to a level". */
  fadeTo: number;
  fadeShape: FadeShape;
  /** Seconds of sound seen in the moving waveform. */
  zoomSec: number;
}

/** A sound the user made with the equalizer and gave a name to. */
export interface UserTone {
  id: string;
  name: string;
  set: ToneSet;
}

/** A source prepared in Rehearsal mode. */
export interface PreparedSource {
  id: string;
  path: string;
  /** Ticked: starts together with the others. */
  group: boolean;
  loop: boolean;
  /** Volume 0…1, before the main volume. */
  level: number;
  params: DeckParams;
}

/** As many as the decks the engine keeps for Rehearsal mode. */
export const MAX_PREPARED = 12;

export interface Settings {
  version: 3;
  language: Lang;
  theme: ThemePref;
  /** After a GO, standby moves to the next track. */
  autoAdvance: boolean;
  othersOnGo: OthersOnGo;
  fadeInSec: number;
  fadeOutSec: number;
  crossfadeSec: number;
  /** Quick fade of the track in front when it has no Exit and GO starts another one. */
  quickFadeSec: number;
  stopAllSec: number;
  /** Waveform drawing: "mirror" = symmetric, "bottom" = from the baseline up. */
  waveStyle: "mirror" | "bottom";
  /** Output device name; null = Windows default. */
  outputDevice: string | null;
  recentFiles: string[];
  phoneEnabled: boolean;
  extensionBridgeEnabled: boolean;
  /** Roles of outputs in Rehearsal mode, by device name. */
  outputRoles: Record<string, "live" | "pre">;
  favorites: Favorite[];
  /** The guide was shown once at the first start. */
  guideSeen: boolean;
  /** First number of the cue list. */
  numberFrom: 0 | 1;
  /** A click on the waveform of a row moves the play position: only when the track is paused, whenever it plays, or never. */
  seekClick: "paused" | "always" | "never";
  /** Dragged points (IN, OUT, loop, curves) stick to the markers. */
  snapMarkers: boolean;
  /** Show mode: the track that plays is kept as the first row on screen. */
  followPlaying: boolean;
  /** Main volume of Show mode (dB). */
  mainDb: number;
  /** Rehearsal mode: main volume (0…1) applied on top of every source. */
  rhMain: number;
  /** Rehearsal mode: the audio files opened in Diaframma. */
  prepared: PreparedSource[];
  console: ConsoleSettings;
  /** Output for the private listening of the Console (headphones); null = not chosen. */
  prelistenDevice: string | null;
  prelistenDb: number;
  tonePresets: UserTone[];
  /** Rehearsal mode: Diaframma sets the output of every program itself (ignores the Windows default). */
  pinOutputs: boolean;
}

export interface Favorite {
  id: string;
  title: string;
  artist: string;
  source: string;
  /** ISO date-time when it was starred. */
  at: string;
  positionSec: number | null;
  link: string | null;
}

/** First start: the language of the system (Italian if it is Italian, otherwise English). */
function systemLanguage(): Lang {
  return typeof navigator !== "undefined" && /^it\b/i.test(navigator.language) ? "it" : "en";
}

export const DEFAULT_CONSOLE: ConsoleSettings = {
  decks: 2,
  outputs: [null, null, null, null],
  sides: ["a", "b", "a", "b"],
  keepPitch: [true, true, true, true],
  law: "smooth",
  crossSec: 4,
  loopSec: 4,
  fadeSec: 4,
  fadeTo: 0.5,
  fadeShape: { soft: true, bend: 0 },
  zoomSec: 12,
};

export const DEFAULT_SETTINGS: Settings = {
  version: 3,
  language: systemLanguage(),
  theme: "dark",
  autoAdvance: true,
  othersOnGo: "fadeOut",
  fadeInSec: 3,
  fadeOutSec: 3,
  crossfadeSec: 4,
  quickFadeSec: 1.5,
  stopAllSec: 1.5,
  waveStyle: "mirror",
  outputDevice: null,
  recentFiles: [],
  phoneEnabled: false,
  extensionBridgeEnabled: false,
  outputRoles: {},
  favorites: [],
  guideSeen: false,
  numberFrom: 1,
  seekClick: "paused",
  snapMarkers: false,
  followPlaying: false,
  mainDb: 0,
  rhMain: 1,
  prepared: [],
  console: DEFAULT_CONSOLE,
  prelistenDevice: null,
  prelistenDb: 0,
  tonePresets: [],
  pinOutputs: true,
};

function sanitizeConsole(raw: unknown): ConsoleSettings {
  const d = DEFAULT_CONSOLE;
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
  const four = <T>(v: unknown, ok: (x: unknown) => x is T, def: T[]): T[] => def.map((x, i) => (Array.isArray(v) && ok(v[i]) ? (v[i] as T) : x));
  const shape = (r.fadeShape ?? {}) as Record<string, unknown>;
  return {
    decks: r.decks === 4 ? 4 : 2,
    outputs: four(r.outputs, (x): x is string | null => x === null || typeof x === "string", d.outputs),
    sides: four(r.sides, (x): x is Side => x === "a" || x === "b" || x === "thru", d.sides),
    keepPitch: four(r.keepPitch, (x): x is boolean => typeof x === "boolean", d.keepPitch),
    law: r.law === "linear" || r.law === "full" || r.law === "cut" ? r.law : "smooth",
    crossSec: num(r.crossSec, 0.1, 60, d.crossSec),
    loopSec: num(r.loopSec, 0.1, 60, d.loopSec),
    fadeSec: num(r.fadeSec, 0.1, 120, d.fadeSec),
    fadeTo: num(r.fadeTo, 0, 1, d.fadeTo),
    fadeShape: { soft: shape.soft !== false, bend: num(shape.bend, -1, 1, 0) },
    zoomSec: num(r.zoomSec, 4, 60, d.zoomSec),
  };
}

function sanitizePrepared(raw: unknown): PreparedSource[] {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as Record<string, unknown>).path === "string")
    .map((x, i) => ({
      id: typeof x.id === "string" && x.id ? x.id : `prepared-${i}`,
      path: x.path as string,
      group: x.group !== false,
      loop: x.loop === true,
      level: typeof x.level === "number" ? Math.min(1, Math.max(0, x.level)) : 1,
      params: x.params ? sanitizeParams(x.params) : newDeckParams(),
    }))
    .slice(0, MAX_PREPARED);
}

export function sanitize(raw: unknown): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, console: { ...DEFAULT_CONSOLE } };
  if (!raw || typeof raw !== "object") return s;
  const r = raw as Record<string, unknown>;
  const num = (k: keyof Settings, lo: number, hi: number) => {
    const v = r[k];
    if (typeof v === "number" && Number.isFinite(v)) (s as unknown as Record<string, unknown>)[k] = Math.min(hi, Math.max(lo, v));
  };
  if (r.language === "en" || r.language === "it") s.language = r.language;
  if (r.theme === "dark" || r.theme === "light" || r.theme === "system") s.theme = r.theme;
  if (typeof r.autoAdvance === "boolean") s.autoAdvance = r.autoAdvance;
  if (r.othersOnGo === "fadeOut" || r.othersOnGo === "keep" || r.othersOnGo === "stop") s.othersOnGo = r.othersOnGo;
  if (r.waveStyle === "mirror" || r.waveStyle === "bottom") s.waveStyle = r.waveStyle;
  if (r.numberFrom === 0 || r.numberFrom === 1) s.numberFrom = r.numberFrom;
  if (r.seekClick === "paused" || r.seekClick === "always" || r.seekClick === "never") s.seekClick = r.seekClick;
  if (typeof r.snapMarkers === "boolean") s.snapMarkers = r.snapMarkers;
  if (typeof r.followPlaying === "boolean") s.followPlaying = r.followPlaying;
  if (typeof r.pinOutputs === "boolean") s.pinOutputs = r.pinOutputs;
  num("mainDb", -60, 10);
  num("rhMain", 0, 1);
  num("prelistenDb", -60, 10);
  if (typeof r.prelistenDevice === "string") s.prelistenDevice = r.prelistenDevice;
  s.console = sanitizeConsole(r.console);
  s.prepared = sanitizePrepared(r.prepared);
  if (Array.isArray(r.tonePresets))
    s.tonePresets = (r.tonePresets as unknown[])
      .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as Record<string, unknown>).name === "string")
      .map((x, i) => ({ id: typeof x.id === "string" ? x.id : `tone-${i}`, name: (x.name as string).slice(0, 40), set: sanitizeTone(x.set) }))
      .slice(0, 60);

  num("fadeInSec", 0, 60);
  num("fadeOutSec", 0, 60);
  num("crossfadeSec", 0, 60);
  num("quickFadeSec", 0.05, 30);
  num("stopAllSec", 0, 30);
  if (typeof r.outputDevice === "string" || r.outputDevice === null) s.outputDevice = r.outputDevice as string | null;
  if (Array.isArray(r.recentFiles)) s.recentFiles = r.recentFiles.filter((x): x is string => typeof x === "string").slice(0, 10);
  if (typeof r.phoneEnabled === "boolean") s.phoneEnabled = r.phoneEnabled;
  if (typeof r.guideSeen === "boolean") s.guideSeen = r.guideSeen;
  if (typeof r.extensionBridgeEnabled === "boolean") s.extensionBridgeEnabled = r.extensionBridgeEnabled;
  if (r.outputRoles && typeof r.outputRoles === "object") {
    const roles: Record<string, "live" | "pre"> = {};
    for (const [k, v] of Object.entries(r.outputRoles as Record<string, unknown>)) if (v === "live" || v === "pre") roles[k] = v;
    s.outputRoles = roles;
  }
  if (Array.isArray(r.favorites)) {
    s.favorites = (r.favorites as unknown[])
      .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
      .filter((f) => typeof f.id === "string" && typeof f.title === "string")
      .map((f) => ({
        id: f.id as string,
        title: f.title as string,
        artist: typeof f.artist === "string" ? f.artist : "",
        source: typeof f.source === "string" ? f.source : "",
        at: typeof f.at === "string" ? f.at : new Date().toISOString(),
        positionSec: typeof f.positionSec === "number" ? f.positionSec : null,
        link: typeof f.link === "string" ? f.link : null,
      }))
      .slice(0, 500);
  }
  return s;
}

interface SettingsStore {
  settings: Settings;
  loaded: boolean;
  load: () => Promise<void>;
  update: (patch: Partial<Settings>) => void;
  addRecent: (path: string) => void;
}

const persist = debounce((s: Settings) => {
  api.settingsSave(s).catch((e) => console.error("settings save failed", e));
}, 400);

export const useSettings = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    try {
      const raw = await api.settingsLoad();
      set({ settings: sanitize(raw), loaded: true });
    } catch {
      set({ settings: DEFAULT_SETTINGS, loaded: true });
    }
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
}));
