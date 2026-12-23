import type { Box } from "./layout";

/** How the plot sits in its area: scale, and where the origin of the drawing falls (px). */
export interface PlotView {
  k: number;
  x: number;
  y: number;
}

/** Symbols never get larger than this when a small rig is fitted to a large window. */
const FIT_MAX = 1.6;
const MAX = 6;

export function fitView(box: Box, w: number, h: number, margin = 14): PlotView {
  const bw = Math.max(1, box.x1 - box.x0);
  const bh = Math.max(1, box.y1 - box.y0);
  const k = Math.max(0.05, Math.min(FIT_MAX, (w - 2 * margin) / bw, (h - 2 * margin) / bh));
  return { k, x: (w - bw * k) / 2 - box.x0 * k, y: (h - bh * k) / 2 - box.y0 * k };
}

/** Zoomed by `f` keeping what is at (px, py) still; never smaller than the whole drawing (`min`). */
export function zoomAt(v: PlotView, f: number, px: number, py: number, min: number): PlotView {
  const k = Math.min(Math.max(MAX, min), Math.max(min, v.k * f));
  const r = k / v.k;
  return { k, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
}
