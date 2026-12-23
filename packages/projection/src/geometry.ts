import type { Look, Output, Point } from "./types";

export const SQUARE: Output["corners"] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

export const isSquare = (c: Output["corners"]): boolean => c.every((p, i) => p[0] === SQUARE[i]![0] && p[1] === SQUARE[i]![1]);

/** A quadrilateral a projector can throw: convex, corners in order. */
export function isConvex(c: Output["corners"]): boolean {
  return c.every((_, i) => {
    const [a, b, d] = [c[i]!, c[(i + 1) % 4]!, c[(i + 2) % 4]!];
    return (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]) > 1e-4;
  });
}

/**
 * The perspective that sends the unit square to four corners, as [a b c; d e f; g h 1] by rows
 * (P. Heckbert, "Fundamentals of Texture Mapping").
 */
export function homography(q: Output["corners"]): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = det ? (dx3 * dy2 - dx2 * dy3) / det : 0;
  const h = det ? (dx1 * dy3 - dx3 * dy1) / det : 0;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

/** Where a point of the picture (fractions) lands on the screen (fractions). */
export function project(q: Output["corners"], [u, v]: Point): Point {
  const m = homography(q);
  const w = m[6]! * u + m[7]! * v + 1;
  return [(m[0]! * u + m[1]! * v + m[2]!) / w, (m[3]! * u + m[4]! * v + m[5]!) / w];
}

/** The same as a CSS `matrix3d` for an element of `w` × `h` pixels with `transform-origin: 0 0`. */
export function cornerMatrix(q: Output["corners"], w: number, h: number): string {
  const [a, b, c, d, e, f, g, i] = homography(q) as [number, number, number, number, number, number, number, number];
  const n = (x: number) => +x.toFixed(9);
  // Pixels in → fractions → perspective → pixels out.
  const m = [a, (d * h) / w, 0, g / w, (b * w) / h, e, 0, i / h, 0, 0, 1, 0, c * w, f * h, 0, 1];
  return `matrix3d(${m.map(n).join(",")})`;
}

/** Part of the image that stays after the crop, and its proportions. */
export function cropBox(look: Pick<Look, "crop">, width: number, height: number): { aspect: number; w: number; h: number; left: number; top: number } {
  const { left, top, right, bottom } = look.crop;
  const cw = Math.max(0.05, 1 - left - right);
  const ch = Math.max(0.05, 1 - top - bottom);
  const aspect = width > 0 && height > 0 ? (width * cw) / (height * ch) : 16 / 9;
  return { aspect, w: 1 / cw, h: 1 / ch, left: -left / cw, top: -top / ch };
}
