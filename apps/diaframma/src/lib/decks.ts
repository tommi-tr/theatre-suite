import type { EnvPoint, Eq, Tone } from "../state/types";
import { FLAT_EQ, FLAT_TONE } from "../state/types";

/** What the interface says to the live decks and what they answer: `crates/audio-engine/src/deck/protocol.rs`. */

export type Side = "a" | "b" | "thru";
export type CrossLaw = "smooth" | "linear" | "full" | "cut";
export type FadeEnd = "stay" | "pause" | "stop";

export interface DeckParams {
  volumeDb: number;
  gainDb: number;
  pan: number;
  speed: number;
  keepPitch: boolean;
  side: Side;
  /** Output device; null = the main output. */
  output: string | null;
  eq: Eq;
  eqFreqs: Eq | null;
  tone: Tone;
  low: number;
  mid: number;
  high: number;
  sweep: number;
}

export const newDeckParams = (): DeckParams => ({
  volumeDb: 0,
  gainDb: 0,
  pan: 0,
  speed: 1,
  keepPitch: true,
  side: "thru",
  output: null,
  eq: [...FLAT_EQ],
  eqFreqs: null,
  tone: { ...FLAT_TONE },
  low: 0,
  mid: 0,
  high: 0,
  sweep: 0,
});

export interface MixerParams {
  mainDb: number;
  output: string | null;
  law: CrossLaw;
  prelisten: string | null;
  prelistenDb: number;
  stopAllSec: number;
}

export type DeckCmd =
  | {
      op: "load";
      deck: number;
      path: string;
      cue?: number;
      at?: number;
      out?: number | null;
      loop?: [number, number] | null;
      envelope?: EnvPoint[];
      points?: number[];
      params: DeckParams;
      play?: boolean;
    }
  | { op: "unload"; deck: number }
  | { op: "play" | "pause" | "stop"; decks: number[] }
  | { op: "seek" | "cue"; deck: number; sec: number }
  | { op: "nudge"; deck: number; by: number }
  | { op: "points"; deck: number; points: number[] }
  | { op: "params"; deck: number; params: DeckParams }
  | { op: "loop"; deck: number; points: [number, number] | null }
  | { op: "loopLast"; deck: number; sec: number }
  | { op: "envelope"; deck: number; points: EnvPoint[] }
  | { op: "prelisten"; deck: number; on: boolean }
  | { op: "fade"; deck: number; to: number; sec: number; soft: boolean; bend: number; then: FadeEnd; start?: boolean }
  | { op: "fadeEdit"; deck: number; to?: number; sec?: number; soft?: boolean; bend?: number }
  | { op: "fadeCancel"; deck: number }
  | { op: "mixer"; mixer: MixerParams }
  | { op: "cross"; value: number }
  | { op: "crossTo"; to: number; sec: number }
  | { op: "crossHold" }
  | { op: "pauseAll" }
  | { op: "stopAll"; immediate: boolean }
  | { op: "spectrum"; deck: number | null };

export interface LiveFade {
  from: number;
  to: number;
  t: number;
  sec: number;
  soft: boolean;
  bend: number;
  then: FadeEnd;
  /** Position in the file when it started. */
  start: number;
}

export interface LiveDeck {
  path: string | null;
  pos: number;
  duration: number;
  playing: boolean;
  /** Heard only in the headphones. */
  private: boolean;
  prelisten: boolean;
  waiting: boolean;
  pausedByAll: boolean;
  loop: [number, number] | null;
  level: number;
  fade: LiveFade | null;
  peak: [number, number];
  peakPre: number;
  failed: boolean;
}

export interface LiveOutput {
  name: string | null;
  prelisten: boolean;
  ready: boolean;
  device: string;
  fallback: boolean;
  error: string | null;
}

export interface LiveDecks {
  decks: LiveDeck[];
  cross: number;
  crossTo: number | null;
  crossLeft: number;
  main: [number, number];
  pausedAll: boolean;
  outputs: LiveOutput[];
  spectrum: number[] | null;
}

export const EMPTY_DECK: LiveDeck = {
  path: null,
  pos: 0,
  duration: 0,
  playing: false,
  private: false,
  prelisten: false,
  waiting: false,
  pausedByAll: false,
  loop: null,
  level: 1,
  fade: null,
  peak: [0, 0],
  peakPre: 0,
  failed: false,
};

export const emptyLive = (n: number): LiveDecks => ({
  decks: Array.from({ length: n }, () => ({ ...EMPTY_DECK })),
  cross: 0,
  crossTo: null,
  crossLeft: 0,
  main: [0, 0],
  pausedAll: false,
  outputs: [],
  spectrum: null,
});

/** Gains of the two sides of the crossfader (same as the engine). */
export function crossGains(law: CrossLaw, cross: number): [number, number] {
  const x = (Math.min(1, Math.max(-1, cross)) + 1) / 2;
  if (law === "linear") return [1 - x, x];
  if (law === "full") return [Math.min(1, 2 * (1 - x)), Math.min(1, 2 * x)];
  if (law === "cut") return [Math.min(1, (1 - x) / 0.04), Math.min(1, x / 0.04)];
  return [x >= 1 ? 0 : Math.cos((x * Math.PI) / 2), x <= 0 ? 0 : Math.sin((x * Math.PI) / 2)];
}

/** On air: heard in the room (not only in the headphones). */
export const onAir = (d: LiveDeck | undefined) => !!d && d.playing && !d.private;
