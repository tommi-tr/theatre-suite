/**
 * Diaframma without its native side, for the screenshots of the guide: the real interface, with the example show
 * *Antigone* and a simulated engine. It answers the same commands as the Rust code, with the same rules
 * (`crates/audio-engine/src/core.rs`), but makes no sound. Nothing here goes into the app: `steps.mjs` puts this
 * script in the page while it takes the pictures.
 */
import { DeckSim } from "../../../../diaframma/src/lib/deckSim";
import type { EngineConfig, EngineTrack, RhSnapshot } from "../../../../diaframma/src/lib/api";
import QR from "./qr.svg?raw";
import type { LiveState, TrackInfo } from "../../../../diaframma/src/state/types";

const DIR = "C:\\Spettacoli\\Antigone\\";

// ---------------- The sounds ----------------

type Shape = (p: number) => number;
const music: Shape = (p) => (0.42 + 0.48 * Math.sin(Math.PI * Math.min(1, p * 1.04)) ** 0.5) * (0.8 + 0.2 * Math.sin(p * 46));
const wind: Shape = (p) => 0.34 + 0.16 * Math.sin(p * 21) + 0.12 * Math.sin(p * 57);
const drums: Shape = (p) => 0.14 + 0.82 * Math.exp(-((p * 12) % 1) * 4);
const storm: Shape = (p) => [0.17, 0.43, 0.62, 0.86].reduce((s, c, k) => s + (0.75 - k * 0.08) * Math.exp(-(((p - c) / 0.035) ** 2)), 0.22 + 0.08 * Math.sin(p * 11));
const thud: Shape = (p) => 0.08 + 0.9 * Math.exp(-p * 7);
const voice: Shape = (p) => 0.1 + 0.6 * Math.max(0, Math.sin(p * 40)) * (0.6 + 0.4 * Math.sin(p * 13));

const SOUNDS: Record<string, [seconds: number, shape: Shape]> = {
  "Ingresso del coro.mp3": [195, music],
  "Vento sulla pianura.wav": [311, wind],
  "Tamburi di guerra.wav": [48, drums],
  "Voce dell'araldo.mp3": [34, voice],
  "Porta del palazzo.wav": [6, thud],
  "Temporale su Tebe.wav": [208, storm],
  "Lamento di Antigone.mp3": [142, music],
  "Flauto dei saluti.mp3": [203, music],
};

function analyse(path: string): TrackInfo {
  const name = path.split(/[\\/]/).pop()!;
  const [durationSec, shape] = SOUNDS[name] ?? [60, music];
  let seed = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7);
  let prev = 0.3;
  const peaks = Array.from({ length: 1000 }, (_, i) => {
    seed = (seed * 16807) % 2147483647;
    prev = 0.62 * shape(i / 999) * (0.35 + (0.65 * seed) / 2147483647) + 0.38 * prev;
    return Math.max(0.03, Math.min(0.96, prev));
  });
  return { durationSec, sampleRate: 48000, channels: 2, peaks, loudness: peaks.map((p) => p * p * 0.3) };
}

// ---------------- The show engine ----------------

interface Voice {
  id: string;
  pos: number;
  paused: boolean;
  byAll: boolean;
  fade: { from: number; to: number; t: number; sec: number } | null;
  looped: boolean;
  fired: boolean;
}

class ShowSim {
  tracks: EngineTrack[] = [];
  config: EngineConfig = { othersOnGo: "fadeOut", autoAdvance: true, fadeInSec: 3, fadeOutSec: 3, crossfadeSec: 4, quickFadeSec: 1.5, stopAllSec: 1.5 };
  standby: string | null = null;
  main: string | null = null;
  pausedAll = false;
  voices: Voice[] = [];
  device = "Altoparlanti (Scheda audio USB)";

  track = (id: string | null) => this.tracks.find((t) => t.id === id);
  playable = (t?: EngineTrack) => !!t && !t.hidden && !!t.path;
  private leaving = (v: Voice) => v.fade?.to === 0;
  private start = (t: EngineTrack) => (t.ignoreCut ? 0 : t.inSec);
  end(t: EngineTrack): number {
    const d = analyse(t.path!).durationSec;
    return t.outSec !== null && !t.ignoreCut ? Math.min(t.outSec, d) : d;
  }
  front = () => this.voices.findLast((v) => v.id === this.main && !this.leaving(v));

  sync(tracks: EngineTrack[], config: EngineConfig) {
    this.tracks = tracks;
    this.config = config;
    if (this.standby && !this.playable(this.track(this.standby))) this.standby = null;
  }
  private fadeTo(v: Voice, sec: number) {
    if (v.paused) this.voices = this.voices.filter((x) => x !== v);
    else v.fade = { from: 1, to: 0, t: 0, sec: Math.max(0.015, sec) };
  }
  private begin(t: EngineTrack, fadeSec: number) {
    this.voices.push({ id: t.id, pos: this.start(t), paused: false, byAll: false, fade: fadeSec > 0 ? { from: 0, to: 1, t: 0, sec: fadeSec } : null, looped: false, fired: false });
    this.main = t.id;
    this.pausedAll = false;
    if (this.config.autoAdvance) this.standby = this.tracks.slice(this.tracks.indexOf(t) + 1).find(this.playable)?.id ?? null;
  }
  go() {
    if (this.pausedAll) return this.pauseAll();
    const t = this.track(this.standby);
    if (!t || !this.playable(t)) return;
    const c = this.config;
    const front = this.front();
    const leaves = this.track(front?.id ?? null);
    let cross: number | null = null;
    for (const v of [...this.voices]) {
      if (v.id === t.id) this.fadeTo(v, 0.015);
      else if (this.leaving(v)) continue;
      else if (v === front && leaves?.exit) {
        const sec = leaves.exit === "next" ? 0 : (leaves.exitSec ?? (leaves.exit === "crossfade" ? c.crossfadeSec : c.fadeOutSec));
        if (leaves.exit === "crossfade") cross = sec;
        this.fadeTo(v, sec);
      } else if (c.othersOnGo !== "keep") this.fadeTo(v, c.othersOnGo === "stop" ? 0 : (c.quickFadeSec ?? 1.5));
    }
    this.begin(t, cross ?? (t.entry === "fadeIn" ? (t.entrySec ?? c.fadeInSec) : 0));
  }
  step(delta: number) {
    const list = this.tracks.filter(this.playable);
    const i = list.findIndex((t) => t.id === this.standby);
    this.standby = list[i < 0 ? (delta > 0 ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, i + delta))]?.id ?? null;
  }
  pause(id: string) {
    const v = this.voices.findLast((x) => x.id === id && !this.leaving(x));
    if (v) Object.assign(v, { paused: !v.paused, byAll: false });
  }
  pauseAll() {
    if (this.pausedAll) this.voices.forEach((v) => v.byAll && Object.assign(v, { paused: false, byAll: false }));
    else this.voices.forEach((v) => !v.paused && Object.assign(v, { paused: true, byAll: true }));
    this.pausedAll = !this.pausedAll && this.voices.some((v) => v.byAll);
  }
  stop(sec: number, id?: string) {
    for (const v of [...this.voices]) if (!id || v.id === id) this.fadeTo(v, sec);
    if (!id) this.pausedAll = false;
  }
  seek(id: string, sec: number) {
    const v = this.voices.findLast((x) => x.id === id);
    if (v) v.pos = sec;
  }
  tick(dt: number) {
    for (const v of [...this.voices]) {
      const t = this.track(v.id);
      if (v.paused || !t) continue;
      v.pos += dt;
      const gone = () => (this.voices = this.voices.filter((x) => x !== v));
      if (v.fade && (v.fade.t += dt) >= v.fade.sec) {
        if (v.fade.to === 0) {
          gone();
          continue;
        }
        v.fade = null;
      }
      const end = this.end(t);
      const cut = t.loopOn && t.loop && !t.ignoreLoop ? t.loop : null;
      if (t.loopOn) {
        const [a, b] = !cut ? [this.start(t), end] : v.looped ? [cut.inSec, cut.outSec] : [cut.inSec, end];
        if (v.pos >= b) Object.assign(v, { pos: a, looped: true });
        continue;
      }
      if (v.fired || this.leaving(v)) {
        if (v.pos >= end) gone();
        continue;
      }
      const lead = t.exit === "crossfade" ? (t.exitSec ?? this.config.crossfadeSec) : t.exit === "fadeOut" ? (t.exitSec ?? this.config.fadeOutSec) : 0;
      if (v.pos < end - lead) continue;
      v.fired = true;
      const next = this.track(this.standby);
      const starts = v === this.front() && (t.exit === "crossfade" || t.exit === "next") && this.playable(next);
      if (lead) this.fadeTo(v, lead);
      else gone();
      if (starts) this.begin(next!, lead);
    }
    if (!this.voices.length) this.main = null;
  }
  state(): LiveState {
    const front = this.front();
    const t = this.track(front?.id ?? null);
    return {
      standbyId: this.standby,
      mainId: front?.id ?? null,
      autoStart: !!t && !t.loopOn && (t.exit === "next" || t.exit === "crossfade") && this.playable(this.track(this.standby)),
      pausedAll: this.pausedAll,
      voices: this.voices.map((v) => {
        const tr = this.track(v.id);
        return {
          trackId: v.id,
          positionSec: v.pos,
          durationSec: tr?.path ? analyse(tr.path).durationSec : 0,
          paused: v.paused,
          fading: v.fade ? (v.fade.to === 0 ? "out" : "in") : null,
          looping: !!tr?.loopOn,
          inLoop: v.looped,
          main: v === front,
        };
      }),
      engine: { ready: true, device: this.device, sampleRate: 48000, error: null },
    };
  }
}

// ---------------- The computer: files, outputs, other programs ----------------

const files = new Map<string, { text: string; at: number }>();
const lost = new Set<string>();
/** What the next windows of the system answer, in order. */
const answers: unknown[] = [];
let settings: unknown = null;
const OUTPUTS = ["Altoparlanti (Scheda audio USB)", "Altoparlanti (Realtek Audio)", "Cuffie (Realtek Audio)"];

const base = { thumb: null, canSpeed: false, speed: null, peak: 0.3, pids: [1], positionSec: null, durationSec: null, artist: "" };
const rehearsal: RhSnapshot = {
  supported: true,
  routingAvailable: true,
  pendingRestore: 0,
  notice: null,
  outputs: [
    { id: "usb", name: OUTPUTS[0], description: "Altoparlanti", kind: "speakers", connected: true, volume: 0.8, isDefault: true, peakL: 0.5, peakR: 0.46 },
    { id: "hp", name: OUTPUTS[2], description: "Cuffie", kind: "headphones", connected: true, volume: 0.6, isDefault: false, peakL: 0.3, peakR: 0.28 },
  ],
  sources: [
    { ...base, id: "m:spotify", app: "Spotify", exe: "spotify.exe", kind: "spotify", title: "Gymnopédie No. 1", artist: "Erik Satie", status: "playing", canToggle: true, canNext: true, canPrev: true, volume: 0.8, outputId: "usb", positionSec: 61, durationSec: 196 },
  ],
};
const phone = { enabled: false, url: "http://192.168.1.20:47812/?k=7KQ4M2PX", code: "7KQ4M2PX", qrSvg: QR, error: null as string | null };

// ---------------- The bridge ----------------

const callbacks = new Map<number, (payload: unknown) => void>();
const listeners = new Map<string, number[]>();
let nextId = 1;
const emit = (event: string, payload: unknown) => (listeners.get(event) ?? []).forEach((id) => callbacks.get(id)?.({ event, id, payload }));

const known = (path: string) => {
  const f = analyse(path);
  return { duration: f.durationSec, peaks: f.peaks };
};
const show = new ShowSim();
const decks = { console: new DeckSim(4, known), player: new DeckSim(12, known) };

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
type Args = Record<string, any>;
const everything = (immediate: boolean) => Object.values(decks).forEach((d) => d.send({ op: "stopAll", immediate }));

const COMMANDS: Record<string, (a: Args) => unknown> = {
  app_info: () => ({ name: "Diaframma", version: "", os: "windows" }),
  settings_load: () => settings,
  settings_save: (a) => void (settings = a.settings),
  session_start: () => ({ crashed: false, autosave: null, openFile: files.has(`${DIR}Antigone.diaframma`) ? `${DIR}Antigone.diaframma` : null }),
  file_read_text: (a) => {
    const f = files.get(a.path);
    if (!f) throw new Error("File not found");
    return f.text;
  },
  file_write_text: (a) => void files.set(a.path, { text: a.text, at: Date.now() }),
  versions_list: (a) =>
    [...files]
      .filter(([p]) => p.startsWith(`${a.dir}\\`))
      .map(([path, f]) => ({ path, name: path.split("\\").pop()!, modifiedMs: f.at, bytes: f.text.length }))
      .sort((x, y) => y.modifiedMs - x.modifiedMs),
  version_delete: (a) => void files.delete(a.path),
  paths_exist: (a) => a.paths.map((p: string) => (/\.diaframma$/.test(p) ? files.has(p) : !!p && !lost.has(p))),
  find_files: (a) => a.names.map((n: string) => `${a.dir}\\${n}`),
  make_relative: (a) => a.target.split("\\").pop(),
  resolve_relative: () => null,
  launcher_available: () => false,
  engine_devices: () => OUTPUTS,
  engine_set_device: (a) => void (show.device = a.name ?? OUTPUTS[0]),
  engine_sync: (a) => show.sync(a.tracks, a.config),
  engine_set_standby: (a) => void (show.standby = a.trackId),
  engine_standby_step: (a) => show.step(a.delta),
  engine_go: () => show.go(),
  engine_pause: (a) => show.pause(a.trackId),
  engine_seek: (a) => show.seek(a.trackId, a.sec),
  engine_stop_track: (a) => show.stop(a.sec ?? 0, a.trackId),
  engine_analyze: (a) => analyse(a.path),
  engine_state: () => show.state(),
  pause_all_sound: () => (show.pauseAll(), Object.values(decks).forEach((d) => d.send({ op: "pauseAll" }))),
  stop_all_sound: (a) => (show.stop(a.immediate ? 0 : show.config.stopAllSec), everything(a.immediate)),
  wave_detail: (a) => {
    const f = analyse(a.path);
    const n = Math.floor(f.durationSec * 100);
    return { rate: 100, peaks: Array.from({ length: n }, (_, i) => Math.min(255, Math.round(f.peaks[Math.floor((i / n) * 1000)] * (0.5 + 0.5 * Math.exp(-((i % 48) / 14))) * 280))) };
  },
  console_cmd: (a) => decks.console.send(a.cmd),
  player_cmd: (a) => decks.player.send(a.cmd),
  console_state: () => clone(decks.console.live),
  player_state: () => clone(decks.player.live),
  rh_snapshot: () => clone(rehearsal),
  rh_media: (a) => {
    const s = rehearsal.sources.find((x) => x.id === a.id);
    if (s && a.action !== "next" && a.action !== "prev") s.status = s.status === "playing" ? "paused" : "playing";
  },
  rh_set_volume: (a) => rehearsal.sources.forEach((s) => a.ids.includes(s.id) && (s.volume = a.volume)),
  rh_route: (a) => rehearsal.sources.forEach((s) => s.id === a.id && (s.outputId = a.outputId)),
  rh_pause_all: () => rehearsal.sources.forEach((s) => (s.status = "paused")),
  rh_set_output_volume: (a) => rehearsal.outputs.forEach((o) => o.id === a.id && (o.volume = a.volume)),
  ext_tabs: () => ({ enabled: false, connected: false, tabs: [] }),
  phone_enable: (a) => ((phone.enabled = a.on), phone),
  phone_info: () => phone,
  phone_new_code: () => phone,
  selftest_run: (a) => {
    const list = (a.tracks as EngineTrack[]).filter(show.playable);
    const row = (run: number, step: number, t: EngineTrack, code: string, seconds: number | null = null) => ({
      run, step, code, ok: true, seconds, exit: t.exit ?? "none", number: list.indexOf(t) + 1, name: t.path!.split("\\").pop()!,
    });
    const steps = Array.from({ length: a.runs }, (_, r) => [...list.map((t, i) => row(r + 1, i, t, "file_ok")), ...list.map((t, i) => row(r + 1, list.length + i, t, "go_ok", 0.01))]).flat();
    return { runs: a.runs, steps, errors: 0, identical: true, seconds: 4.2 };
  },
  "plugin:dialog|open": () => answers.shift() ?? null,
  "plugin:dialog|save": () => answers.shift() ?? null,
  "plugin:dialog|message": () => "Ok",
  "plugin:event|listen": (a) => (listeners.set(a.event, [...(listeners.get(a.event) ?? []), a.handler]), a.handler),
  "plugin:event|unlisten": (a) => void listeners.set(a.event, (listeners.get(a.event) ?? []).filter((x) => x !== a.eventId)),
  "plugin:window|is_maximized": () => true,
};

Object.assign(window, {
  __TAURI_INTERNALS__: {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback: (cb: (p: unknown) => void) => (callbacks.set(nextId, cb), nextId++),
    unregisterCallback: (id: number) => callbacks.delete(id),
    invoke: async (cmd: string, args: Args = {}) => {
      const out = COMMANDS[cmd]?.(args);
      return out === undefined ? null : clone(out);
    },
  },
  __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
  /** What the script of the screenshots can move. */
  __native: { DIR, files, lost, answers, phone, rehearsal, show, decks, emit, paths: (...names: string[]) => names.map((n) => DIR + n) },
});

const start = (window as unknown as { __start?: { settings?: object; cueList?: string; versions?: [string, string, number][] } }).__start;
settings = { language: "it", theme: "dark", guideSeen: true, ...start?.settings };
if (start?.cueList) files.set(`${DIR}Antigone.diaframma`, { text: start.cueList, at: Date.now() });
for (const [name, text, at] of start?.versions ?? []) files.set(`${DIR}Antigone.versions\\${name}`, { text, at });

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(1, (now - last) / 1000);
  last = now;
  show.tick(dt);
  emit("engine-state", show.state());
  emit("console-state", clone(decks.console.tick(dt)));
  emit("player-state", clone(decks.player.tick(dt)));
}, 50);
