import { describe, expect, it } from "vitest";
import { addPoint, bendHandles, bendStretch, curvePath, levelY, movePoint, yLevel } from "./curve";
import { envelopeAt } from "./tone";

const pts = [{ t: 0, v: 0 }, { t: 10, v: 1, b: 0.5 }, { t: 20, v: 0.2 }];

describe("volume curve", () => {
  it("moves a point without passing its neighbours and keeps its bend", () => {
    const m = movePoint(pts, 1, 25, 0.8, 30);
    expect(m[1].t).toBeCloseTo(19.99, 5);
    expect(m[1]).toMatchObject({ v: 0.8, b: 0.5 });
    expect(movePoint(pts, 0, -4, 0.3, 30)[0].t).toBe(0);
  });

  it("adds a point in its place", () => {
    const r = addPoint(pts, 15, 0.4);
    expect(r.index).toBe(2);
    expect(r.points.map((p) => p.t)).toEqual([0, 10, 15, 20]);
    expect(addPoint([], 3, 1)).toEqual({ points: [{ t: 3, v: 1 }], index: 0 });
  });

  it("bends a stretch through the mouse", () => {
    const b = bendStretch(pts, 0, 0.8);
    expect(envelopeAt(b, 5)).toBeCloseTo(0.8, 1);
    // Back to the middle: no bend is written in the file.
    expect("b" in bendStretch(b, 0, 0.5)[0]).toBe(false);
    expect(bendHandles(pts).map((h) => h.index)).toEqual([0, 1]);
    expect(bendHandles([{ t: 0, v: 1 }, { t: 5, v: 1 }])).toEqual([]);
  });

  it("is drawn from side to side", () => {
    expect(curvePath(pts, 30, levelY).line).toMatch(/^M0 92\.0.* L1000 /);
    expect(yLevel(levelY(0.35))).toBeCloseTo(0.35, 6);
  });
});
