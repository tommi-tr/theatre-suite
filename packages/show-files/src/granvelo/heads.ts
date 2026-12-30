import { lightPosition } from "./stage";
import { stateValues, captureState } from "./memories";
import { valuesOf } from "./universe";
import type { Fixture, FixtureValues, GranveloDoc, HeadCalibration, HeadSample, HeadSetup, Id, StagePoint, Vec3 } from "./types";

/**
 * Moving heads in space: from pan and tilt to where the beam goes, and back (pure functions).
 *
 * In its own frame a head has its base axis down (−z of the frame): with `tilt` 0 it looks straight out of the base, and
 * `pan` turns around that axis. `HeadModel.rotation` puts that frame on the stage.
 *
 * - **Not calibrated**: the axis is vertical and the middle of both travels looks at `aim` of the light (as documented in
 *   types.ts). Good for the drawing; on the real stage only a rough guess, because nobody knows how the head was hung.
 * - **Calibrated**: the person points the head at a few known places (`solveCalibration`), and the frame, the real position
 *   and the direction of pan come out of those readings.
 */

const DEG = Math.PI / 180;
type M3 = number[];

export const DEFAULT_HEAD: Readonly<HeadSetup> = { panRange: 540, tiltRange: 270 };
export const headSetup = (f: Pick<Fixture, "head">): HeadSetup => f.head ?? DEFAULT_HEAD;

export interface HeadModel {
  position: Vec3;
  rotation: M3;
  panSign: 1 | -1;
  /** Degrees at the middle of the travel. */
  tiltZero: number;
  panRange: number;
  tiltRange: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
const unit = (v: Vec3): Vec3 => {
  const l = len(v);
  return l < 1e-9 ? { x: 0, y: 0, z: -1 } : { x: v.x / l, y: v.y / l, z: v.z / l };
};
const mul = (m: M3, v: Vec3): Vec3 => ({ x: m[0] * v.x + m[1] * v.y + m[2] * v.z, y: m[3] * v.x + m[4] * v.y + m[5] * v.z, z: m[6] * v.x + m[7] * v.y + m[8] * v.z });
/** Transposed = inverse of a rotation. */
const mulT = (m: M3, v: Vec3): Vec3 => ({ x: m[0] * v.x + m[3] * v.y + m[6] * v.z, y: m[1] * v.x + m[4] * v.y + m[7] * v.z, z: m[2] * v.x + m[5] * v.y + m[8] * v.z });
const mm = (a: M3, b: M3): M3 => {
  const o: M3 = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]);
  return o;
};
/** Rotation around the vector `w`, by its length (radians). */
function rotVec(wx: number, wy: number, wz: number): M3 {
  const a = Math.hypot(wx, wy, wz);
  if (a < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const x = wx / a;
  const y = wy / a;
  const z = wz / a;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}

/* ------------------------------------------------------------------ */
/* The channels                                                         */
/* ------------------------------------------------------------------ */

export interface HeadChannels {
  pan: number;
  panFine: number;
  tilt: number;
  tiltFine: number;
}

/** Positions of the channels of a moving head (−1 = missing), or null when the light has not both pan and tilt. */
export function headChannels(f: Pick<Fixture, "channels">): HeadChannels | null {
  const at = (fn: string) => f.channels.findIndex((c) => c.function === fn);
  const pan = at("pan");
  const tilt = at("tilt");
  return pan < 0 || tilt < 0 ? null : { pan, panFine: at("panFine"), tilt, tiltFine: at("tiltFine") };
}

export const isHead = (f: Pick<Fixture, "channels">): boolean => headChannels(f) !== null;

const read = (row: readonly number[], coarse: number, fine: number) => (fine < 0 ? (row[coarse] ?? 0) / 255 : ((row[coarse] ?? 0) * 256 + (row[fine] ?? 0)) / 65535);
function write(row: number[], coarse: number, fine: number, v: number) {
  const k = Math.min(1, Math.max(0, v));
  if (fine < 0) row[coarse] = Math.round(k * 255);
  else {
    const n = Math.round(k * 65535);
    row[coarse] = n >> 8;
    row[fine] = n & 255;
  }
}

/** Pan and tilt as shares (0–1) of their travel. */
export function readHeadPosition(f: Pick<Fixture, "channels">, row: readonly number[]): { pan: number; tilt: number } | null {
  const c = headChannels(f);
  return c && { pan: read(row, c.pan, c.panFine), tilt: read(row, c.tilt, c.tiltFine) };
}

/** A copy of the values with pan and tilt changed (0–1, clamped); the other channels as they are. */
export function withHeadPosition(f: Pick<Fixture, "channels">, row: readonly number[], p: { pan: number; tilt: number }): number[] {
  const out = f.channels.map((_, i) => row[i] ?? 0);
  const c = headChannels(f);
  if (!c) return out;
  write(out, c.pan, c.panFine, p.pan);
  write(out, c.tilt, c.tiltFine, p.tilt);
  return out;
}

/** Do the two rows differ in pan or tilt? */
export function headMoved(f: Pick<Fixture, "channels">, a: readonly number[], b: readonly number[]): boolean {
  const c = headChannels(f);
  return !!c && [c.pan, c.panFine, c.tilt, c.tiltFine].some((i) => i >= 0 && (a[i] ?? 0) !== (b[i] ?? 0));
}

/* ------------------------------------------------------------------ */
/* The model of one head                                                */
/* ------------------------------------------------------------------ */

export type HeadDoc = Pick<GranveloDoc, "trusses">;

export function headModel(f: Fixture, doc: HeadDoc): HeadModel {
  const { panRange, tiltRange, calibration: c } = headSetup(f);
  const drawn = lightPosition(f, doc);
  if (c) {
    const d = sub(drawn, c.drawnAt);
    return { position: { x: c.position.x + d.x, y: c.position.y + d.y, z: c.position.z + d.z }, rotation: c.rotation, panSign: c.panSign, tiltZero: c.tiltZero, panRange, tiltRange };
  }
  const u = unit(sub(f.aim, drawn));
  // Straight down (or up) the direction of pan is not known: towards the audience.
  const az = Math.hypot(u.x, u.y) < 1e-3 ? -Math.PI / 2 : Math.atan2(u.y, u.x);
  return { position: drawn, rotation: rotVec(0, 0, az), panSign: 1, tiltZero: Math.acos(Math.min(1, Math.max(-1, -u.z))) / DEG, panRange, tiltRange };
}

/** Where the head looks (unit vector on the stage) with these pan and tilt (0–1). */
export function headDirection(m: HeadModel, p: { pan: number; tilt: number }): Vec3 {
  const phi = m.panSign * (p.pan - 0.5) * m.panRange * DEG;
  const th = (m.tiltZero + (p.tilt - 0.5) * m.tiltRange) * DEG;
  return mul(m.rotation, { x: Math.sin(th) * Math.cos(phi), y: Math.sin(th) * Math.sin(phi), z: -Math.cos(th) });
}

/** How far a beam that never meets the floor is drawn (metres). */
const REACH = 9;

/** Where the beam lands: on the floor when it comes down within reach, otherwise a point along the beam. */
export function headLooksAt(f: Fixture, doc: HeadDoc, row: readonly number[]): Vec3 | null {
  const p = readHeadPosition(f, row);
  if (!p) return null;
  return modelLooksAt(headModel(f, doc), p);
}

/** The same for a head known only by its model (while it is calibrated). */
export function modelLooksAt(m: HeadModel, p: { pan: number; tilt: number }): Vec3 {
  const d = headDirection(m, p);
  const o = m.position;
  let k = REACH;
  if (d.z < -0.05 && o.z > 0.05) k = Math.min(20, o.z / -d.z);
  return { x: o.x + d.x * k, y: o.y + d.y * k, z: Math.max(0, o.z + d.z * k) };
}

export interface HeadAim {
  pan: number;
  tilt: number;
  /** False: the point is outside the travel of the head; pan and tilt are the nearest it can do. */
  reached: boolean;
}

/**
 * Pan and tilt that look at `target`. There are usually several ways (half a turn of pan with the tilt over the top, a
 * whole turn more): the one that moves the head least from `near` is chosen, so it never swings around for nothing.
 */
export function aimHead(m: HeadModel, target: Vec3, near: { pan: number; tilt: number } = { pan: 0.5, tilt: 0.5 }): HeadAim {
  const u = mulT(m.rotation, unit(sub(target, m.position)));
  const th = Math.acos(Math.min(1, Math.max(-1, -u.z))) / DEG;
  const straight = Math.hypot(u.x, u.y) < 1e-4;
  const phi = straight ? null : (m.panSign * Math.atan2(u.y, u.x)) / DEG;
  let best: { aim: HeadAim; over: number; move: number } | null = null;
  const consider = (panDeg: number, tiltDeg: number) => {
    const pan = panDeg / m.panRange + 0.5;
    const tilt = (tiltDeg - m.tiltZero) / m.tiltRange + 0.5;
    const over = Math.max(0, -pan, pan - 1) * m.panRange + Math.max(0, -tilt, tilt - 1) * m.tiltRange;
    const move = Math.abs(pan - near.pan) * m.panRange + Math.abs(tilt - near.tilt) * m.tiltRange;
    const clear = over < 1e-6;
    if (best && (over > best.over + 1e-6 || (Math.abs(over - best.over) <= 1e-6 && move >= best.move))) return;
    best = { aim: { pan: Math.min(1, Math.max(0, pan)), tilt: Math.min(1, Math.max(0, tilt)), reached: clear }, over, move };
  };
  for (const [side, tilt] of [
    [0, th],
    [180, -th],
  ])
    for (const turn of [-720, -360, 0, 360, 720])
      for (const t of [tilt - 360, tilt, tilt + 360]) consider(phi === null ? (near.pan - 0.5) * m.panRange : phi + side + turn, t);
  return best!.aim;
}

/** The values of a light with pan and tilt on `target` (null: not a moving head). */
export function aimRow(f: Fixture, doc: HeadDoc, row: readonly number[], target: Vec3): { row: number[]; reached: boolean } | null {
  const near = readHeadPosition(f, row);
  if (!near) return null;
  const a = aimHead(headModel(f, doc), target, near);
  return { row: withHeadPosition(f, row, a), reached: a.reached };
}

/* ------------------------------------------------------------------ */
/* Heads tied to points, in the values of the desk and in the memories  */
/* ------------------------------------------------------------------ */

export type Ties = Record<Id, Id>;

export const pointOf = (doc: Pick<GranveloDoc, "points">, id: Id | undefined): StagePoint | undefined => (id ? doc.points?.find((p) => p.id === id) : undefined);

/** Points again every tied head (all, or only the ones tied to `only`). Returns `values` itself when nothing changes. */
export function aimTied(doc: Pick<GranveloDoc, "fixtures" | "trusses" | "points">, values: FixtureValues, ties: Ties | undefined, only?: Id): { values: FixtureValues; missed: Id[] } {
  let out = values;
  const missed: Id[] = [];
  for (const f of doc.fixtures) {
    const point = pointOf(doc, ties?.[f.id]);
    if (!point || (only && point.id !== only)) continue;
    const now = valuesOf(f, out);
    const r = aimRow(f, doc, now, point.position);
    if (!r) continue;
    if (!r.reached) missed.push(f.id);
    if (headMoved(f, now, r.row)) out = { ...out, [f.id]: r.row };
  }
  return { values: out, missed };
}

export interface RecalcReport {
  doc: GranveloDoc;
  /** Memories with a tied head (concerned, whether or not a value really changed). */
  memories: Id[];
  heads: Id[];
  /** Heads that cannot reach their point. */
  missed: Id[];
}

/** Recalculates the tied heads in every memory (all the points, or only `only`). */
export function recalcTies(doc: GranveloDoc, only?: Id): RecalcReport {
  const memories: Id[] = [];
  const heads = new Set<Id>();
  const missed = new Set<Id>();
  let changed = false;
  const next = doc.memories.map((m) => {
    const mine = Object.entries(m.points ?? {}).filter(([, p]) => !only || p === only);
    if (!mine.length) return m;
    memories.push(m.id);
    for (const [f] of mine) heads.add(f);
    const values = stateValues(doc, m.state);
    const r = aimTied(doc, values, m.points, only);
    for (const f of r.missed) missed.add(f);
    if (r.values === values) return m;
    changed = true;
    return { ...m, state: captureState(doc, r.values, doc.settings.memoryBinding, m.state) };
  });
  return { doc: changed ? { ...doc, memories: next } : doc, memories, heads: [...heads], missed: [...missed] };
}

/* ------------------------------------------------------------------ */
/* Calibration                                                          */
/* ------------------------------------------------------------------ */

export interface CalibrationResult {
  calibration: HeadCalibration;
  /** Other travels (degrees) that explain the readings much better than the ones given: the head is probably of that kind. */
  better?: { panRange: number; tiltRange: number; error: number };
}

export const MIN_SAMPLES = 3;
/** Above this error (degrees) the calibration is not to be trusted: a wrong place, or the wrong travels. */
export const POOR_ERROR = 2.5;

interface Fit {
  position: Vec3;
  rotation: M3;
  panSign: 1 | -1;
  tiltZero: number;
  cost: number;
  error: number;
}

/** How much the drawing is trusted (metres), and how far the middle of the tilt may be from the axis (degrees). */
const SIGMA_POS = 0.4;
const SIGMA_TILT = 2;
/** Readings by eye are good to about a degree. */
const SIGMA_DIR = 1 * DEG;

/** Solves the small square system `a·x = b` (Gauss, pivoting); null when it cannot. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j];
    }
  }
  return m.map((r, i) => r[n] / r[i]);
}

function fitFrom(samples: readonly HeadSample[], drawn: Vec3, panRange: number, tiltRange: number, start: M3, panSign: 1 | -1, steps: number, from?: Fit): Fit {
  let R = from?.rotation ?? start;
  let pos = from?.position ?? drawn;
  let tz = from?.tiltZero ?? 0;
  const residuals = (rot: M3, p: Vec3, z: number): number[] => {
    const m: HeadModel = { position: p, rotation: rot, panSign, tiltZero: z, panRange, tiltRange };
    const out: number[] = [];
    for (const s of samples) {
      const d = headDirection(m, s);
      const u = unit(sub(s.at, p));
      out.push((d.x - u.x) / SIGMA_DIR, (d.y - u.y) / SIGMA_DIR, (d.z - u.z) / SIGMA_DIR);
    }
    out.push((p.x - drawn.x) / SIGMA_POS, (p.y - drawn.y) / SIGMA_POS, (p.z - drawn.z) / SIGMA_POS, z / SIGMA_TILT);
    return out;
  };
  const cost = (r: number[]) => r.reduce((n, x) => n + x * x, 0);
  const moved = (d: number[]) => ({ R: mm(rotVec(d[0], d[1], d[2]), R), pos: { x: pos.x + d[3], y: pos.y + d[4], z: pos.z + d[5] }, tz: tz + d[6] });
  let r = residuals(R, pos, tz);
  let c = cost(r);
  let lambda = 1e-2;
  const h = [1e-5, 1e-5, 1e-5, 1e-4, 1e-4, 1e-4, 1e-3];
  for (let it = 0; it < steps; it++) {
    const J = h.map((e, i) => {
      const d = [0, 0, 0, 0, 0, 0, 0];
      d[i] = e;
      const q = moved(d);
      return residuals(q.R, q.pos, q.tz).map((x, k) => (x - r[k]) / e);
    });
    const A = J.map((a) => J.map((b) => a.reduce((n, x, k) => n + x * b[k], 0)));
    const g = J.map((a) => -a.reduce((n, x, k) => n + x * r[k], 0));
    let better = false;
    for (let tries = 0; tries < 8; tries++) {
      const d = solve(
        A.map((row, i) => row.map((x, j) => (i === j ? x * (1 + lambda) + 1e-9 : x))),
        g,
      );
      if (d) {
        const q = moved(d);
        const r2 = residuals(q.R, q.pos, q.tz);
        const c2 = cost(r2);
        if (c2 < c) {
          better = c - c2 > 1e-9 * (1 + c);
          R = q.R;
          pos = q.pos;
          tz = q.tz;
          r = r2;
          c = c2;
          lambda = Math.max(1e-9, lambda / 5);
          break;
        }
      }
      lambda *= 6;
    }
    if (!better) break;
  }
  const m: HeadModel = { position: pos, rotation: R, panSign, tiltZero: tz, panRange, tiltRange };
  const off = samples.map((s) => {
    const d = headDirection(m, s);
    const u = unit(sub(s.at, pos));
    return Math.acos(Math.min(1, Math.max(-1, d.x * u.x + d.y * u.y + d.z * u.z))) / DEG;
  });
  return { position: pos, rotation: R, panSign, tiltZero: tz, cost: c, error: Math.sqrt(off.reduce((n, x) => n + x * x, 0) / off.length) };
}

/** The base of a head may be anywhere: hung, standing, on a wall; turned any way around. */
const STARTS: M3[] = [
  [0, 0, 0],
  [Math.PI, 0, 0],
  [Math.PI / 2, 0, 0],
  [-Math.PI / 2, 0, 0],
  [0, Math.PI / 2, 0],
  [0, -Math.PI / 2, 0],
].flatMap(([x, y, z]) => [0, 60, 120, 180, 240, 300].map((yaw) => mm(rotVec(x, y, z), rotVec(0, 0, yaw * DEG))));

function bestFit(samples: readonly HeadSample[], drawn: Vec3, panRange: number, tiltRange: number): Fit {
  const rough = STARTS.flatMap((s) => ([1, -1] as const).map((sign) => fitFrom(samples, drawn, panRange, tiltRange, s, sign, 6)));
  rough.sort((a, b) => a.cost - b.cost);
  const done = rough.slice(0, 6).map((f) => fitFrom(samples, drawn, panRange, tiltRange, f.rotation, f.panSign, 60, f));
  return done.reduce((a, b) => (b.cost < a.cost ? b : a));
}

/** Travels found on the heads one meets. */
const PANS = [540, 630, 360, 530, 450];
const TILTS = [270, 180, 210, 220, 265, 300];

/**
 * How the real head is mounted, from the readings (`MIN_SAMPLES` or more, not all on one line). The position of the drawing
 * is the starting point and is corrected a little. Null with too few readings.
 */
export function solveCalibration(samples: readonly HeadSample[], drawn: Vec3, setup: Pick<HeadSetup, "panRange" | "tiltRange">): CalibrationResult | null {
  if (samples.length < MIN_SAMPLES) return null;
  const f = bestFit(samples, drawn, setup.panRange, setup.tiltRange);
  const round = (v: number, k: number) => Math.round(v * k) / k;
  const calibration: HeadCalibration = {
    samples: samples.map((s) => ({ pan: s.pan, tilt: s.tilt, at: { ...s.at } })),
    drawnAt: { ...drawn },
    position: { x: round(f.position.x, 1e4), y: round(f.position.y, 1e4), z: round(f.position.z, 1e4) },
    rotation: f.rotation.map((x) => round(x, 1e8)),
    panSign: f.panSign,
    tiltZero: round(f.tiltZero, 1e4),
    error: round(f.error, 100),
  };
  // The cost, not the error alone: wrong travels may fit by moving the head far from where it is drawn.
  const poor = (x: Fit) => x.cost / samples.length > 6;
  if (!poor(f)) return { calibration };
  let better: CalibrationResult["better"];
  let low = f.cost / 4;
  for (const p of PANS)
    for (const t of TILTS) {
      if (p === setup.panRange && t === setup.tiltRange) continue;
      const x = bestFit(samples, drawn, p, t);
      if (x.cost < low && !poor(x)) {
        low = x.cost;
        better = { panRange: p, tiltRange: t, error: round(x.error, 100) };
      }
    }
  return better ? { calibration, better } : { calibration };
}

/**
 * A first idea of how a head is mounted, to bring it near the next place by itself before it can be calibrated (fewer than
 * `MIN_SAMPLES` readings). `like` is a head already done: heads of a show are usually hung the same way. Null when nothing
 * can be said, or when the readings do not fit: better no movement than a wrong one.
 */
export function guessHead(samples: readonly HeadSample[], drawn: Vec3, setup: Pick<HeadSetup, "panRange" | "tiltRange">, like?: Pick<HeadCalibration, "rotation" | "panSign" | "tiltZero">): HeadModel | null {
  const model = (rotation: M3, panSign: 1 | -1, tiltZero: number): HeadModel => ({ position: drawn, rotation, panSign, tiltZero, panRange: setup.panRange, tiltRange: setup.tiltRange });
  if (!samples.length) return like ? model(like.rotation, like.panSign, like.tiltZero) : null;
  if (samples.length === 1 && !like) return null;
  const upright = rotVec(drawn.z < 1.5 ? Math.PI : 0, 0, 0);
  const bases: HeadModel[] = [...(like ? [model(like.rotation, like.panSign, like.tiltZero)] : []), ...(samples.length > 1 ? [model(upright, 1, 0), model(upright, -1, 0)] : [])];
  let best: { m: HeadModel; off: number } | null = null;
  for (const b of bases)
    for (let yaw = 0; yaw < 360; yaw += 2) {
      const m = { ...b, rotation: mm(rotVec(0, 0, yaw * DEG), b.rotation) };
      const off = Math.max(
        ...samples.map((s) => {
          const d = headDirection(m, s);
          const u = unit(sub(s.at, drawn));
          return Math.acos(Math.min(1, Math.max(-1, d.x * u.x + d.y * u.y + d.z * u.z))) / DEG;
        }),
      );
      if (!best || off < best.off - 1e-6) best = { m, off };
    }
  return best && best.off < 15 ? best.m : null;
}
