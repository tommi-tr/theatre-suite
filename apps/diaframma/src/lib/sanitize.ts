import { FLAT_TONE, type Eq, type Tone } from "../state/types";
import { newDeckParams, type DeckParams } from "./decks";
import type { ToneSet } from "./tone";

/** Reading back what was saved in the settings: anything strange becomes the neutral value. */

const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export function sanitizeTone(raw: unknown): ToneSet {
  const r = obj(raw);
  const t = obj(r.tone);
  const five = (v: unknown, f: (x: unknown) => number): Eq => [0, 1, 2, 3, 4].map((i) => f(Array.isArray(v) ? v[i] : undefined)) as Eq;
  const tone: Tone = {
    lowCut: num(t.lowCut, 0, 20000, 0),
    highCut: num(t.highCut, 0, 20000, 0),
    drive: num(t.drive, 0, 1, 0),
    mono: t.mono === true,
    room: num(t.room, 0, 1, 0),
  };
  return {
    eq: five(r.eq, (x) => num(x, -24, 24, 0)),
    eqFreqs: Array.isArray(r.eqFreqs) && r.eqFreqs.length === 5 ? five(r.eqFreqs, (x) => num(x, 20, 20000, 1000)) : null,
    tone: { ...FLAT_TONE, ...tone },
  };
}

export function sanitizeParams(raw: unknown): DeckParams {
  const r = obj(raw);
  const d = newDeckParams();
  return {
    ...d,
    ...sanitizeTone(r),
    volumeDb: num(r.volumeDb, -60, 10, 0),
    gainDb: num(r.gainDb, -40, 20, 0),
    pan: num(r.pan, -1, 1, 0),
    speed: num(r.speed, 0.25, 4, 1),
    keepPitch: r.keepPitch !== false,
    output: typeof r.output === "string" ? r.output : null,
    low: num(r.low, -60, 12, 0),
    mid: num(r.mid, -60, 12, 0),
    high: num(r.high, -60, 12, 0),
    sweep: num(r.sweep, -1, 1, 0),
  };
}
