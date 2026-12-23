import { EQ_BANDS, FLAT_EQ, FLAT_TONE, type Eq, type EnvPoint, type Tone } from "../state/types";

/**
 * The tone of a track as the interface sees it: the curve drawn on screen, the ready-made sounds and the shapes of the
 * fades. The sound itself is made by the engine (`crates/audio-engine/src/tone.rs`) with the same formulas.
 */

/** Everything the equalizer panel changes. Same names as in a track and in a deck. */
export interface ToneSet {
  eq: Eq;
  eqFreqs: Eq | null;
  tone: Tone;
}

export const EQ_MAX_DB = 18;
export const FREQ_MIN = 20;
export const FREQ_MAX = 20000;

export const flatTone = (): ToneSet => ({ eq: [...FLAT_EQ], eqFreqs: null, tone: { ...FLAT_TONE } });

export const freqsOf = (s: Pick<ToneSet, "eqFreqs">): Eq => s.eqFreqs ?? ([...EQ_BANDS] as Eq);

export function isFlat(s: ToneSet): boolean {
  return s.eq.every((g) => Math.abs(g) < 0.05) && s.tone.lowCut <= 0 && s.tone.highCut <= 0 && s.tone.drive <= 0 && !s.tone.mono && s.tone.room <= 0;
}

/** Same sound: used to show which preset is on. */
export function sameTone(a: ToneSet, b: ToneSet): boolean {
  const near = (x: number, y: number, by: number) => Math.abs(x - y) <= by;
  const fa = freqsOf(a);
  const fb = freqsOf(b);
  return (
    a.eq.every((g, i) => near(g, b.eq[i], 0.05) && (Math.abs(g) < 0.05 || near(fa[i], fb[i], fb[i] * 0.005))) &&
    near(a.tone.lowCut, b.tone.lowCut, 0.5) &&
    near(a.tone.highCut, b.tone.highCut, 0.5) &&
    near(a.tone.drive, b.tone.drive, 0.005) &&
    near(a.tone.room, b.tone.room, 0.005) &&
    a.tone.mono === b.tone.mono
  );
}

// ---------------- The curve ----------------

const RATE = 48000;
const Q = [0.707, 0.9, 0.9, 0.9, 0.707];

/** |H|² of (n2·s² + n1·s + n0) / (d2·s² + d1·s + d0) at s = j·x. */
function mag2(x: number, n2: number, n1: number, n0: number, d2: number, d1: number, d0: number): number {
  const re = n0 - n2 * x * x;
  const im = n1 * x;
  const dr = d0 - d2 * x * x;
  const di = d1 * x;
  return (re * re + im * im) / (dr * dr + di * di);
}

const warp = (f: number) => Math.tan((Math.PI * Math.min(f, RATE * 0.47)) / RATE);

/** Level in dB of the whole tone at a frequency (the room and the distortion do not change the curve). */
export function responseDb(s: ToneSet, hz: number): number {
  const f = freqsOf(s);
  const w = warp(hz);
  let m = 1;
  for (let i = 0; i < 5; i++) {
    const gain = s.eq[i];
    if (Math.abs(gain) < 0.02) continue;
    const a = 10 ** (gain / 40);
    const x = w / warp(f[i]);
    const r = Math.sqrt(a) / Q[i];
    if (i === 0) m *= a * a * mag2(x, 1, r, a, a, r, 1);
    else if (i === 4) m *= a * a * mag2(x, a, r, 1, 1, r, a);
    else m *= mag2(x, 1, a / Q[i], 1, 1, 1 / (a * Q[i]), 1);
  }
  for (const q of [0.5412, 1.3066]) {
    if (s.tone.lowCut > 0) m *= mag2(w / warp(s.tone.lowCut), 1, 0, 0, 1, 1 / q, 1);
    if (s.tone.highCut > 0) m *= mag2(w / warp(s.tone.highCut), 0, 0, 1, 1, 1 / q, 1);
  }
  return 10 * Math.log10(Math.max(m, 1e-9));
}

/** Position 0…1 on the drawing (logarithmic) ↔ frequency. */
export const freqToX = (f: number) => Math.log(f / FREQ_MIN) / Math.log(FREQ_MAX / FREQ_MIN);
export const xToFreq = (x: number) => FREQ_MIN * (FREQ_MAX / FREQ_MIN) ** Math.min(1, Math.max(0, x));

/** 87 Hz · 1,2 kHz */
export function freqText(f: number): string {
  if (f < 1000) return `${Math.round(f)} Hz`;
  const k = f / 1000;
  return `${(k < 10 ? Math.round(k * 10) / 10 : Math.round(k)).toString().replace(".", ",")} kHz`;
}

/** The filter knob (-1 closes the highs … +1 closes the lows) as cuts, like the engine's `sweep_cuts`. */
export function sweepCuts(v: number): { lowCut: number; highCut: number } {
  if (Math.abs(v) < 0.02) return { lowCut: 0, highCut: 0 };
  if (v < 0) return { lowCut: 0, highCut: 18000 * (120 / 18000) ** -v };
  return { lowCut: 25 * (6000 / 25) ** v, highCut: 0 };
}

// ---------------- Ready-made sounds ----------------

export interface TonePreset {
  id: string;
  /** English text (key of the dictionary) for the built-in ones; the user's own name for the others. */
  name: string;
  hint?: string;
  set: ToneSet;
}

const make = (eq: Eq, tone: Partial<Tone> = {}, eqFreqs: Eq | null = null): ToneSet => ({ eq, eqFreqs, tone: { ...FLAT_TONE, ...tone } });

/** Named after what one hears on stage, not after the technique. */
export const PRESETS: TonePreset[] = [
  { id: "voice", name: "Clear voice", hint: "Less rumble, words stand out", set: make([0, -3, 0, 4, 1], { lowCut: 90 }, [60, 250, 910, 3200, 12000]) },
  { id: "lessBass", name: "Less bass", hint: "For small rooms and boomy speakers", set: make([-8, -3, 0, 0, 0], {}, [110, 230, 910, 4000, 14000]) },
  { id: "phone", name: "Phone", hint: "A voice at the other end of the line", set: make([0, 0, 5, 3, 0], { lowCut: 380, highCut: 3300, drive: 0.25, mono: true }, [60, 500, 1500, 2600, 14000]) },
  { id: "radio", name: "Old radio", hint: "Thin, slightly distorted, no stereo", set: make([0, 0, 6, 2, 0], { lowCut: 220, highCut: 4200, drive: 0.45, mono: true }, [60, 300, 1100, 2800, 14000]) },
  { id: "nextRoom", name: "Next room", hint: "Heard through a wall", set: make([3, 1, -4, -10, -12], { highCut: 700, mono: true, room: 0.18 }, [110, 230, 600, 2500, 8000]) },
  { id: "outdoors", name: "Outdoors", hint: "Far away, in the open air", set: make([-9, -4, 0, -3, -7], { lowCut: 130, highCut: 7000, room: 0.08 }, [140, 300, 910, 4000, 9000]) },
  { id: "underWater", name: "Under water", hint: "Dark and muffled", set: make([6, 2, -8, -14, -16], { highCut: 380, room: 0.3 }, [90, 200, 500, 1500, 5000]) },
  { id: "hall", name: "Hall", hint: "The echo of a large room", set: make([0, 0, 0, -1, -2], { room: 0.45 }) },
];

// ---------------- Fades ----------------

export type FadeShapeId = "soft" | "linear" | "fastStart" | "fastEnd";
export interface FadeShape {
  soft: boolean;
  bend: number;
}

export const FADE_SHAPES: { id: FadeShapeId; name: string; shape: FadeShape }[] = [
  { id: "soft", name: "Soft", shape: { soft: true, bend: 0 } },
  { id: "linear", name: "Straight", shape: { soft: false, bend: 0 } },
  { id: "fastStart", name: "Fast at the start", shape: { soft: false, bend: 0.6 } },
  { id: "fastEnd", name: "Fast at the end", shape: { soft: false, bend: -0.6 } },
];

export const shapeId = (s: FadeShape): FadeShapeId | null => FADE_SHAPES.find((x) => x.shape.soft === s.soft && Math.abs(x.shape.bend - s.bend) < 0.02)?.id ?? null;

const bent = (u: number, b: number) => (b ? u ** (4 ** -Math.min(1, Math.max(-1, b))) : u);

/** How far a fade has gone (0…1) at the fraction `u` of its time. Same as the engine. */
export function fadeCourse(u: number, s: FadeShape): number {
  const x = bent(Math.min(1, Math.max(0, u)), s.bend);
  return s.soft ? x * x * (3 - 2 * x) : x;
}

/** The bend that brings a fade to `course` halfway through its time. */
export function bendFor(course: number, soft: boolean): number {
  const c = Math.min(0.98, Math.max(0.02, course));
  // Undo the S shape first.
  let x = c;
  if (soft) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      x = (lo + hi) / 2;
      if (x * x * (3 - 2 * x) < c) lo = x;
      else hi = x;
    }
  }
  // 0.5 ^ (4 ^ -b) = x
  const b = -Math.log(Math.log(x) / Math.log(0.5)) / Math.log(4);
  return Math.round(Math.min(1, Math.max(-1, b)) * 100) / 100;
}

/** Level of a volume curve (0…1) at a time of the file; 1 without a curve. */
export function envelopeAt(points: EnvPoint[], t: number, empty = 1): number {
  if (!points.length) return empty;
  if (t <= points[0].t) return points[0].v;
  const last = points[points.length - 1];
  if (t >= last.t) return last.v;
  const i = points.findIndex((p) => p.t > t);
  const a = points[i - 1];
  const b = points[i];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return a.v + (b.v - a.v) * fadeCourse(u, { soft: true, bend: a.b ?? 0 });
}

// ---------------- Decibels ----------------

/** Fader position (0…100) ↔ dB, -60 = silence. */
export const posToDb = (p: number) => (p <= 0 ? -60 : Math.round(((p / 100) * 70 - 60) * 2) / 2);
export const dbToPos = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 70) * 100));
export const dbLabel = (db: number) => (db <= -60 ? "−∞" : `${db > 0 ? "+" : db < 0 ? "−" : ""}${Math.abs(db).toFixed(1).replace(".", ",")}`);
export const dbGain = (db: number) => (db <= -60 ? 0 : 10 ** (db / 20));
