import type { EnvPoint } from "../state/types";
import { bendFor, envelopeAt, fadeCourse } from "./tone";

/** Editing the volume curve with the mouse: the same rules in the cue list and on the decks. */

/** Level drawn at the top and at the bottom of a waveform (viewBox height 100). */
export const levelY = (v: number) => 8 + (1 - v) * 84;
export const yLevel = (y: number) => Math.min(1, Math.max(0, 1 - (y - 8) / 84));

/** The curve as an SVG path, 1000 wide: every stretch with its own bend. */
export function curvePath(points: EnvPoint[], dur: number, y: (v: number) => number): { line: string; area: string } {
  if (!points.length || dur <= 0) return { line: "", area: "" };
  const X = (t: number) => Math.min(1000, Math.max(0, (t / dur) * 1000));
  let d = `M0 ${y(points[0].v).toFixed(1)} L${X(points[0].t).toFixed(1)} ${y(points[0].v).toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const steps = Math.max(8, Math.min(60, Math.round((X(b.t) - X(a.t)) / 8)));
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      d += ` L${(X(a.t) + (X(b.t) - X(a.t)) * u).toFixed(1)} ${y(a.v + (b.v - a.v) * fadeCourse(u, { soft: true, bend: a.b ?? 0 })).toFixed(1)}`;
    }
  }
  d += ` L1000 ${y(points[points.length - 1].v).toFixed(1)}`;
  return { line: d, area: `${d} L1000 100 L0 100 Z` };
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Moves a point; it keeps its bend and never passes its neighbours. */
export function movePoint(points: EnvPoint[], index: number, t: number, v: number, dur: number): EnvPoint[] {
  const lo = index > 0 ? points[index - 1].t + 0.01 : 0;
  const hi = index < points.length - 1 ? points[index + 1].t - 0.01 : dur;
  return points.map((p, i) => (i === index ? { ...p, t: Math.min(hi, Math.max(lo, t)), v: round(v) } : p));
}

/** Adds a point on the curve; returns its index too. */
export function addPoint(points: EnvPoint[], t: number, v: number): { points: EnvPoint[]; index: number } {
  const i = points.findIndex((p) => p.t > t);
  const index = i < 0 ? points.length : i;
  return { points: [...points.slice(0, index), { t: round(t), v: round(v) }, ...points.slice(index)], index };
}

/** The handles between two points of different level: where they are, and what dragging them does. */
export function bendHandles(points: EnvPoint[]): { index: number; t: number; v: number }[] {
  return points.slice(0, -1).flatMap((a, index) => {
    const b = points[index + 1];
    if (Math.abs(b.v - a.v) < 0.03 || b.t - a.t < 0.05) return [];
    const t = (a.t + b.t) / 2;
    return [{ index, t, v: envelopeAt(points, t) }];
  });
}

/** Bends the stretch that starts at `index` so that it passes through the level `v` halfway. */
export function bendStretch(points: EnvPoint[], index: number, v: number): EnvPoint[] {
  const a = points[index];
  const b = points[index + 1];
  if (!a || !b || Math.abs(b.v - a.v) < 0.001) return points;
  const bend = bendFor((v - a.v) / (b.v - a.v), true);
  return points.map((p, i) => {
    if (i !== index) return p;
    const { b: _old, ...rest } = p;
    return Math.abs(bend) < 0.04 ? rest : { ...rest, b: bend };
  });
}
