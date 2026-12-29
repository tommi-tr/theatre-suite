import { describe, expect, it } from "vitest";
import { aimHead, guessHead, headLooksAt, modelLooksAt, withHeadPosition } from "./heads";
import { moveModelSpot, moveSpot, type SpotMove } from "./spot";
import { docWith, light } from "./testkit";
import type { Fixture, Vec3 } from "./types";

const hung = light("h", "washMover", 1, { position: { x: 1, y: 3, z: 5 }, aim: { x: 1, y: 1, z: 0 } });
// Drawn looking the other way: pan and tilt mean the opposite, the stick must not.
const turned = light("t", "washMover", 1, { position: { x: -2, y: 1, z: 5 }, aim: { x: -2, y: 5, z: 0 } });
const doc = docWith([hung, turned]);

function push(f: Fixture, x: number, y: number, seconds: number, start = withHeadPosition(f, [], { pan: 0.5, tilt: 0.5 })) {
  let row = start;
  let move: SpotMove | undefined;
  const path: Vec3[] = [headLooksAt(f, doc, row)!];
  for (let k = 0; k < seconds * 40; k++) {
    const r = moveSpot(f, doc, row, { x: x * 0.05, y: y * 0.05 }, 0.025, move);
    row = r.row;
    move = r.move;
    path.push(headLooksAt(f, doc, row)!);
  }
  return { path, end: path[path.length - 1], row };
}

describe("the spot moved on the plan", () => {
  it("goes right, left, to the back and to the front, however the head is hung", () => {
    for (const f of [hung, turned]) {
      const a = headLooksAt(f, doc, withHeadPosition(f, [], { pan: 0.5, tilt: 0.5 }))!;
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1]]) {
        const { end } = push(f, x, y, 0.5);
        expect(end.x - a.x).toBeCloseTo(x, 1);
        expect(end.y - a.y).toBeCloseTo(y, 1);
      }
    }
  });
  it("stops a little outside the stage", () => {
    const { end } = push(hung, 1, -1, 10);
    expect(end.x).toBeCloseTo(doc.stage.width / 2 + 2, 1);
    expect(end.y).toBeCloseTo(-2, 1);
    expect(end.z).toBe(0);
  });
  it("passes under the head without losing the way", () => {
    const { path, end } = push(hung, 0, 1, 2); // from y 1 to y 5, the head is over y 3
    expect(end.y).toBeCloseTo(5, 1);
    for (const p of path) expect(Math.abs(p.x - 1)).toBeLessThan(0.15);
    for (let k = 1; k < path.length; k++) expect(path[k].y - path[k - 1].y).toBeLessThan(0.2);
  });
  it("a beam that looks up comes down on the stage, without a jump", () => {
    const up = withHeadPosition(hung, [], { pan: 0.5, tilt: 0.95 });
    expect(headLooksAt(hung, doc, up)!.z).toBeGreaterThan(1);
    const one = push(hung, 0.1, 0, 0.025, up);
    expect(headLooksAt(hung, doc, one.row)!.z).toBeGreaterThan(0.5);
    const { end } = push(hung, 0.1, 0, 2, up);
    expect(end.z).toBe(0);
    expect(Math.abs(end.x)).toBeLessThanOrEqual(doc.stage.width / 2 + 2.1);
  });
});

describe("the spot while a head is calibrated", () => {
  it("after two corners the stick goes right and to the back on the real stage too, with no borders", () => {
    // The real head hangs turned by 70°, its pan runs the other way, and it is 30 cm from where it is drawn.
    const [c, s] = [Math.cos(1.22), Math.sin(1.22)];
    const real = { position: { x: -1.7, y: 1.2, z: 5 }, rotation: [c, -s, 0, s, c, 0, 0, 0, 1], panSign: -1 as const, tiltZero: 0, panRange: 540, tiltRange: 270 };
    const { width, depth } = doc.stage;
    const at = [{ x: -width / 2, y: 0, z: 0 }, { x: width / 2, y: 0, z: 0 }];
    const samples = at.map((p) => ({ ...aimHead(real, p), at: p }));
    const m = guessHead(samples, turned.position, { panRange: 540, tiltRange: 270 })!;
    expect(m).not.toBeNull();
    let pos = { pan: samples[1].pan, tilt: samples[1].tilt };
    let move: ReturnType<typeof moveModelSpot> | undefined;
    for (let k = 0; k < 80; k++) {
      move = moveModelSpot(m, pos, { x: 0, y: depth / 80 }, 0.025, move);
      pos = { pan: move.pan, tilt: move.tilt };
    }
    const end = modelLooksAt(real, pos);
    expect(Math.hypot(end.x - width / 2, end.y - depth)).toBeLessThan(1);
    for (let k = 0; k < 80; k++) {
      move = moveModelSpot(m, pos, { x: 0.05, y: 0 }, 0.025, move);
      pos = { pan: move.pan, tilt: move.tilt };
    }
    expect(modelLooksAt(real, pos).x).toBeGreaterThan(width / 2 + 2.5);
  });
});
