import { create, type StoreApi, type UseBoundStore } from "zustand";
import { basename } from "@theatre-suite/core";
import { api, isTauri } from "../lib/api";
import { deckLink, type DeckLink } from "../lib/deckLink";
import { emptyLive, newDeckParams, onAir, type DeckCmd, type DeckParams, type LiveDecks, type MixerParams } from "../lib/decks";
import { FLAT_TONE, type EnvPoint, type Track } from "./types";
import { effectiveIn, effectiveOut, trackDuration, useDoc } from "./doc";
import { useSettings } from "./settings";

/** What is on a deck, as the interface prepared it. What it is doing now is in `live`. */
export interface Slot {
  path: string;
  name: string;
  /** The track of the cue list it comes from; null = a file opened here. */
  trackId: string | null;
  params: DeckParams;
  /** Where it starts. */
  cue: number;
  out: number | null;
  envelope: EnvPoint[];
  points: number[];
  /** The loop as it was loaded (live, it changes in `live`). */
  loop: [number, number] | null;
  /** True until the engine has the file. */
  loading: boolean;
}

export interface DeckStore {
  slots: (Slot | null)[];
  live: LiveDecks;
  load: (deck: number, slot: Omit<Slot, "loading">, opts?: { at?: number; play?: boolean }) => Promise<void>;
  unload: (deck: number) => void;
  send: (cmd: DeckCmd) => void;
  setParams: (deck: number, patch: Partial<DeckParams>) => void;
  setCue: (deck: number, sec: number) => void;
  setEnvelope: (deck: number, points: EnvPoint[]) => void;
}

function makeDecks(name: "console" | "player", count: number): { use: UseBoundStore<StoreApi<DeckStore>>; link: DeckLink } {
  const link = deckLink(name, count);
  const use = create<DeckStore>((set, get) => {
    const change = (deck: number, patch: Partial<Slot>) => set({ slots: get().slots.map((s, i) => (i === deck && s ? { ...s, ...patch } : s)) });
    /** The number of the last load of each deck: an old answer never touches a newer sound. */
    const turns = Array.from({ length: count }, () => 0);
    const send = (cmd: DeckCmd) => {
      link.send(cmd).catch((e) => console.error(e));
    };
    return {
      slots: Array.from({ length: count }, () => null),
      live: emptyLive(count),
      load: async (deck, slot, opts) => {
        const turn = ++turns[deck];
        set({ slots: get().slots.map((s, i) => (i === deck ? { ...slot, loading: true } : s)) });
        try {
          await link.send({
            op: "load",
            deck,
            path: slot.path,
            cue: slot.cue,
            ...(opts?.at !== undefined ? { at: opts.at } : {}),
            out: slot.out,
            loop: slot.loop,
            envelope: slot.envelope,
            points: slot.points,
            params: slot.params,
          });
        } catch (e) {
          if (turns[deck] === turn) set({ slots: get().slots.map((s, i) => (i === deck ? null : s)) });
          throw e;
        }
        if (turns[deck] !== turn) return;
        // What was changed while the file was being read.
        const now = get().slots[deck];
        if (now && now.params !== slot.params) send({ op: "params", deck, params: now.params });
        change(deck, { loading: false });
        if (opts?.play) send({ op: "play", decks: [deck] });
      },
      unload: (deck) => {
        turns[deck]++;
        set({ slots: get().slots.map((s, i) => (i === deck ? null : s)) });
        send({ op: "unload", deck });
      },
      send,
      setParams: (deck, patch) => {
        const s = get().slots[deck];
        if (!s) return;
        change(deck, { params: { ...s.params, ...patch } });
        link.sendSoon(`params${deck}`, () => ({ op: "params", deck, params: get().slots[deck]?.params ?? newDeckParams() }));
      },
      setCue: (deck, sec) => {
        change(deck, { cue: sec });
        send({ op: "cue", deck, sec });
      },
      setEnvelope: (deck, points) => {
        change(deck, { envelope: points });
        link.sendSoon(`envelope${deck}`, () => ({ op: "envelope", deck, points: get().slots[deck]?.envelope ?? [] }));
      },
    };
  });
  return { use, link };
}

const consoleDecks = makeDecks("console", 4);
const playerDecks = makeDecks("player", 12);

/** The decks of the Console. */
export const useConsole = consoleDecks.use;
/** The prepared sources of Rehearsal mode, in the order of `settings.prepared`: see `state/prepared.ts`. */
export const usePlayerDecks = playerDecks.use;

export const DECK_NAMES = ["A", "B", "C", "D"] as const;

// ---------------- From the cue list to a deck ----------------

/** A track as a deck wants it. The pan curve stays in Show mode: on a deck the pan is a knob. */
export function slotFromTrack(track: Track, duration: number | null, deck: number): Omit<Slot, "loading"> {
  const c = useSettings.getState().settings.console;
  const out = effectiveOut(track, duration);
  const cue = effectiveIn(track);
  const loop: [number, number] | null = !track.loopOn
    ? null
    : track.loop && !track.ignoreLoop
      ? [track.loop.inSec, track.loop.outSec]
      : out !== null
        ? [cue, out]
        : null;
  return {
    path: track.file!.path,
    name: track.file!.name,
    trackId: track.id,
    params: {
      ...newDeckParams(),
      volumeDb: track.volumeDb,
      pan: track.pan,
      eq: [...track.eq],
      eqFreqs: track.eqFreqs ? [...track.eqFreqs] : null,
      tone: { ...track.tone },
      side: c.sides[deck],
      output: c.outputs[deck],
      keepPitch: c.keepPitch[deck],
    },
    cue,
    out: out !== null && duration !== null && out >= duration - 0.02 ? null : out,
    envelope: track.ignoreEnvelope ? [] : track.envelope.map((p) => ({ ...p })),
    points: [...track.markers],
    loop,
  };
}

export function slotFromFile(path: string, deck: number): Omit<Slot, "loading"> {
  const c = useSettings.getState().settings.console;
  return {
    path,
    name: basename(path),
    trackId: null,
    params: { ...newDeckParams(), tone: { ...FLAT_TONE }, side: c.sides[deck], output: c.outputs[deck], keepPitch: c.keepPitch[deck] },
    cue: 0,
    out: null,
    envelope: [],
    points: [],
    loop: null,
  };
}

/** What "Save to track" writes in the cue list: the settings that Show mode has too. */
export function trackPatch(slot: Slot, loop: [number, number] | null): Partial<Track> {
  const p = slot.params;
  return {
    volumeDb: Math.max(-40, Math.min(10, Math.round((p.volumeDb + p.gainDb) * 2) / 2)),
    pan: p.pan,
    eq: [...p.eq],
    eqFreqs: p.eqFreqs ? [...p.eqFreqs] : null,
    tone: { ...p.tone },
    inSec: slot.cue,
    ignoreCut: false,
    envelope: slot.envelope.map((x) => ({ ...x })),
    ignoreEnvelope: false,
    ...(loop ? { loopOn: true, loop: { inSec: loop[0], outSec: loop[1] }, ignoreLoop: false } : { loopOn: false }),
  };
}

/** The deck a double click loads: the first empty one, else the first that is not on air (never one that plays). */
export function freeDeck(slots: (Slot | null)[], live: LiveDecks, count: number): number | null {
  const list = Array.from({ length: count }, (_, i) => i);
  return list.find((i) => !slots[i]) ?? list.find((i) => !live.decks[i]?.playing && !live.decks[i]?.pausedByAll && !slots[i]?.loading) ?? null;
}

/** Decks that make sound in the room, or that Pause all is holding. */
export const busyDecks = (live: LiveDecks) => live.decks.flatMap((d, i) => (onAir(d) || d.pausedByAll ? [i] : []));

// ---------------- Mixer: always in step with the settings ----------------

function consoleMixer(): MixerParams {
  const s = useSettings.getState().settings;
  return { mainDb: s.mainDb, output: s.outputDevice, law: s.console.law, prelisten: s.prelistenDevice, prelistenDb: s.prelistenDb, stopAllSec: s.stopAllSec };
}

function playerMixer(): MixerParams {
  const s = useSettings.getState().settings;
  const db = s.rhMain <= 0.001 ? -60 : 20 * Math.log10(s.rhMain);
  return { mainDb: Math.max(-60, db), output: null, law: "smooth", prelisten: null, prelistenDb: 0, stopAllSec: s.stopAllSec };
}

let started = false;
/** Connects both groups of decks to the engine. Once, at start-up. */
export function startDecks(): void {
  if (started) return;
  started = true;
  const pairs: [DeckLink, typeof useConsole, () => MixerParams][] = [
    [consoleDecks.link, useConsole, consoleMixer],
    [playerDecks.link, usePlayerDecks, playerMixer],
  ];
  for (const [link, use, mixer] of pairs) {
    link.onLive((live) => use.setState({ live }));
    let last = "";
    const push = () => {
      const m = mixer();
      const key = JSON.stringify(m);
      if (key === last) return;
      last = key;
      link.sendSoon("mixer", () => ({ op: "mixer", mixer: mixer() }));
    };
    push();
    useSettings.subscribe(push);
  }
}

// ---------------- Fine waveform ----------------

export interface WaveDetail {
  peaks: ArrayLike<number>;
  /** Peaks per second of the file. */
  rate: number;
}
const details = new Map<string, Promise<WaveDetail | null>>();

/** The waveform in detail (about 100 peaks per second), for the moving view. Kept for the last files. */
export function waveDetail(path: string): Promise<WaveDetail | null> {
  const known = details.get(path);
  if (known) return known;
  const made = isTauri
    ? api.waveDetail(path).then(
        (d) => (d.rate > 0 ? { peaks: Uint8Array.from(d.peaks), rate: d.rate } : null),
        () => null,
      )
    : Promise.resolve(demoDetail(path));
  details.set(path, made);
  // A failure is tried again next time.
  void made.then((d) => d || details.delete(path));
  if (details.size > 16) details.delete(details.keys().next().value!);
  return made;
}

/** Outside the app: a believable detail made from the overview. */
function demoDetail(path: string): WaveDetail | null {
  const info = useDoc.getState().infos[path];
  if (!info || typeof info !== "object") return null;
  const rate = 100;
  const n = Math.floor(info.durationSec * rate);
  const peaks = new Uint8Array(n);
  let s = 77;
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    const beat = Math.exp(-((i % 48) / 14)) * 0.55 + 0.45;
    peaks[i] = Math.min(255, (info.peaks[Math.floor((i / n) * info.peaks.length)] ?? 0) * beat * (0.65 + (0.5 * s) / 2147483647) * 280);
  }
  return { peaks, rate };
}

export function trackLength(track: Track): number | null {
  return trackDuration(track, useDoc.getState().infos);
}
