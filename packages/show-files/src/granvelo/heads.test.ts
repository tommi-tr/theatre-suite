import { describe, expect, it } from "vitest";
import { parse, serialize } from "./file";
import { aimHead, guessHead, aimRow, headDirection, headLooksAt, headModel, isHead, readHeadPosition, recalcTies, solveCalibration, withHeadPosition, type HeadModel } from "./heads";
import { Play, PAD_AT_REST, SILENCE, overlay } from "@theatre-suite/light-code";
import { codeRig, compileFor } from "./dynamic";
import { captureState, setMemoryBinding, stateValues } from "./memories";
import { docWith, light } from "./testkit";
import { DEFAULT_DOC_SETTINGS, type Memory, type Vec3 } from "./types";

const DEG = Math.PI / 180;
const at = (x: number, y: number, z = 0): Vec3 => ({ x, y, z });
const rot = (ax: "x" | "y" | "z", deg: number): number[] => {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return ax === "x" ? [1, 0, 0, 0, c, -s, 0, s, c] : ax === "y" ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1];
};
const mm = (a: number[], b: number[]) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
/** Angle between where the head looks and the target. */
const miss = (m: HeadModel, p: { pan: number; tilt: number }, t: Vec3) => {
  const d = headDirection(m, p);
  const v = [t.x - m.position.x, t.y - m.position.y, t.z - m.position.z];
  const l = Math.hypot(...v);
  return Math.acos(Math.min(1, (d.x * v[0] + d.y * v[1] + d.z * v[2]) / l)) / DEG;
};
const CORNERS = [at(-4, 0), at(4, 0), at(4, 6), at(-4, 6)];

const head = light("h1", "washMover", 10, { position: at(1, 3, 4), aim: at(1, 1, 0) });
const mem = (id: string, number: number, points?: Record<string, string>): Memory => ({
  id,
  number,
  label: id,
  note: "",
  state: captureState({ fixtures: [head] }, { h1: head.channels.map((c) => (c.function === "pan" || c.function === "tilt" ? 128 : 7)) }, "address"),
  scenery: [],
  transition: { fadeIn: 1, fadeOut: 1, delay: 0, autoFollow: false, moveInDark: false },
  ...(points ? { points } : {}),
});

describe("pan and tilt", () => {
  it("are read and written with 16 bits when the head has the fine channels", () => {
    const row = withHeadPosition(head, [], { pan: 0.3, tilt: 0.7 });
    const p = readHeadPosition(head, row)!;
    expect(p.pan).toBeCloseTo(0.3, 4);
    expect(p.tilt).toBeCloseTo(0.7, 4);
    expect(isHead(head)).toBe(true);
    expect(isHead(light("p", "pc", 1))).toBe(false);
  });

  it("not calibrated, the middle of the travel looks at the aim of the drawing", () => {
    const m = headModel(head, { trusses: [] });
    expect(miss(m, { pan: 0.5, tilt: 0.5 }, head.aim)).toBeLessThan(0.01);
    const p = headLooksAt(head, { trusses: [] }, withHeadPosition(head, [], { pan: 0.5, tilt: 0.5 }))!;
    expect(p.x).toBeCloseTo(1, 1);
    expect(p.y).toBeCloseTo(1, 1);
  });

  it("a point is looked at exactly, near where the head already was", () => {
    for (const t of [at(-3, 1, 1.5), at(3, 5), at(1, 3, 0), at(0, 0.2, 1)]) {
      const m = headModel(head, { trusses: [] });
      for (const near of [{ pan: 0.5, tilt: 0.5 }, { pan: 0.05, tilt: 0.2 }, { pan: 0.95, tilt: 0.9 }]) {
        const a = aimHead(m, t, near);
        expect(a.reached).toBe(true);
        expect(miss(m, a, t)).toBeLessThan(0.02);
      }
    }
    // Asking again for the same point does not move the head.
    const once = aimRow(head, { trusses: [] }, [], at(-2, 2, 1))!;
    expect(aimRow(head, { trusses: [] }, once.row, at(-2, 2, 1))!.row).toEqual(once.row);
  });

  it("a point out of the travel is said, and the nearest position is given", () => {
    const m: HeadModel = { ...headModel(head, { trusses: [] }), panRange: 90, tiltRange: 40 };
    const a = aimHead(m, at(1, 20, 6));
    expect(a.reached).toBe(false);
    expect(a.pan).toBeGreaterThanOrEqual(0);
    expect(a.tilt).toBeLessThanOrEqual(1);
  });
});

describe("calibration", () => {
  const mounts: [string, number[], 1 | -1][] = [
    ["hung, turned 40°", rot("z", 40), 1],
    ["hung, turned 200°, pan the other way", rot("z", 200), -1],
    ["hung crooked", mm(mm(rot("z", -70), rot("x", 6)), rot("y", -4)), 1],
    ["standing on the floor", mm(rot("z", 130), rot("x", 180)), -1],
    ["on a side wall", mm(rot("y", 90), rot("z", 25)), 1],
  ];
  for (const [name, rotation, panSign] of mounts)
    it(`finds a head ${name}, drawn 25 cm off, read by eye`, () => {
      const h = name.startsWith("standing") ? 0.3 : 4;
      const drawn = at(1, 3, h);
      const real: HeadModel = { position: at(1.2, 2.9, h + 0.1), rotation, panSign, tiltZero: 0, panRange: 540, tiltRange: 270 };
      const wobble = [0.15, -0.2, 0.1, -0.1];
      const samples = CORNERS.map((c, i) => {
        const a = aimHead(real, c);
        expect(a.reached).toBe(true);
        return { pan: a.pan + wobble[i] / 540, tilt: a.tilt - wobble[(i + 1) % 4] / 270, at: c };
      });
      const r = solveCalibration(samples, drawn, { panRange: 540, tiltRange: 270 })!;
      expect(r.better).toBeUndefined();
      expect(r.calibration.error).toBeLessThan(1);
      const f = { ...head, position: drawn, head: { panRange: 540, tiltRange: 270, calibration: r.calibration } };
      const m = headModel(f, { trusses: [] });
      for (const t of [at(0, 3), at(-2, 1.5), at(2.5, 4), at(0, 2, 1.6)]) expect(miss(real, aimHead(m, t), t)).toBeLessThan(2);
    });

  it("says when the head has other travels than the ones written", () => {
    const real: HeadModel = { position: at(1, 3, 4), rotation: rot("z", 75), panSign: 1, tiltZero: 0, panRange: 540, tiltRange: 180 };
    const r = solveCalibration(CORNERS.map((c) => ({ ...aimHead(real, c), at: c })), at(1, 3, 4), { panRange: 540, tiltRange: 270 })!;
    expect(r.better).toMatchObject({ panRange: 540, tiltRange: 180 });
  });

  it("needs three readings, and follows the light when it is moved in the drawing", () => {
    expect(solveCalibration([], at(0, 0, 4), { panRange: 540, tiltRange: 270 })).toBeNull();
    const real: HeadModel = { position: at(1, 3, 4), rotation: rot("z", 10), panSign: 1, tiltZero: 0, panRange: 540, tiltRange: 270 };
    const r = solveCalibration(CORNERS.slice(0, 3).map((c) => ({ ...aimHead(real, c), at: c })), at(1, 3, 4), { panRange: 540, tiltRange: 270 })!;
    const f = { ...head, position: at(2, 3, 4), head: { panRange: 540, tiltRange: 270, calibration: r.calibration } };
    expect(headModel(f, { trusses: [] }).position.x).toBeCloseTo(2, 1);
  });
});

describe("points of the stage in the memories", () => {
  const point = (id: string, p: Vec3) => ({ id, name: id, position: p });
  const start = docWith([head], { points: [point("lectern", at(-2, 1, 1.5)), point("desk", at(2, 4, 1))], memories: [mem("m1", 1, { h1: "lectern" }), mem("m2", 2), mem("m3", 3, { h1: "desk" })], sequence: ["m1", "m2", "m3"], settings: { ...DEFAULT_DOC_SETTINGS, memoryBinding: "address" } });

  for (const binding of ["address", "fixture"] as const)
    it(`only the memories tied to the point change (${binding})`, () => {
      const doc = recalcTies(setMemoryBinding(start, binding)).doc;
      const to = at(-1, 3, 1.2);
      const moved = { ...doc, points: [point("lectern", to), doc.points![1]] };
      const r = recalcTies(moved, "lectern");
      expect(r).toMatchObject({ memories: ["m1"], heads: ["h1"], missed: [] });
      expect(r.doc.memories[1]).toBe(doc.memories[1]);
      expect(r.doc.memories[2]).toBe(doc.memories[2]);
      const row = stateValues(doc, r.doc.memories[0].state).h1;
      expect(miss(headModel(head, doc), readHeadPosition(head, row)!, to)).toBeLessThan(0.05);
      // Everything but pan and tilt stays.
      expect(row[5]).toBe(7);
    });

  it("are saved in the file, and ties to what is gone are dropped", () => {
    const file = (d: typeof start) => parse(serialize(d, { name: "Granvelo", version: "0" }));
    const calibrated = { ...start, fixtures: [{ ...head, head: { panRange: 540, tiltRange: 180, calibration: solveCalibration(CORNERS.map((c) => ({ ...aimHead(headModel(head, start), c), at: c })), head.position, { panRange: 540, tiltRange: 270 })!.calibration } }] };
    expect(file(calibrated)).toEqual(calibrated);
    const gone = file({ ...start, points: [start.points![1]] });
    expect(gone.memories[0].points).toBeUndefined();
    expect(gone.memories[2].points).toEqual({ h1: "desk" });
  });
});

describe("a dynamic memory that follows a person", () => {
  const values = { h1: withHeadPosition(head, head.channels.map(() => 0), { pan: 0.5, tilt: 0.5 }) };
  const base = { ...docWith([head]), stage: { width: 10, depth: 8, height: 5 } };
  /** Where the head looks after the right stick was held for a second. */
  const after = (doc: typeof base, stick: [number, number]) => {
    const { program, messages } = compileFor(doc, values, "light(1) = follow()");
    const play = new Play(program, 0, 0);
    play.set({ ...PAD_AT_REST, sticks: [0, 0, ...stick, 0, 0] });
    for (let t = 0; t <= 1.0001; t += 0.025) play.advance(t, SILENCE);
    const out = overlay(program, 1, SILENCE, new Uint8Array(512), play);
    const row = head.channels.map((_, i) => out[doc.fixtures[0].address! - 1 + i]);
    return { looks: headLooksAt(doc.fixtures[0], doc, row)!, messages };
  };

  it("starts where the head looks, and the stick moves its spot on the floor", () => {
    expect(codeRig(base, values).lights[0].head?.looksAt?.x).toBeCloseTo(0.6, 2);
    const still = after(base, [0, 0]);
    expect(still.looks.x).toBeCloseTo(1, 1);
    expect(still.looks.y).toBeCloseTo(1, 1);
    expect(still.messages.map((m) => m.code)).toEqual(["roughHead"]);
    const { looks } = after(base, [1, 0.5]);
    expect(looks.x).toBeCloseTo(4, 1);
    expect(looks.y).toBeCloseTo(1.75, 1);
  });

  it("a calibrated head lands on the same place, however it is mounted, and its address does not matter", () => {
    const real: HeadModel = { position: at(1, 3, 4), rotation: rot("z", 40), panSign: -1, tiltZero: 0, panRange: 540, tiltRange: 270 };
    const { calibration } = solveCalibration(CORNERS.map((c) => ({ ...aimHead(real, c), at: c })), head.position, { panRange: 540, tiltRange: 270 })!;
    const f = { ...head, address: 200, head: { panRange: 540, tiltRange: 270, calibration } };
    // In the middle of its travel it looks straight down, from (1, 3).
    const { looks, messages } = after({ ...base, fixtures: [f] }, [1, 0.5]);
    expect(messages).toEqual([]);
    expect(looks.x).toBeCloseTo(4, 0);
    expect(looks.y).toBeCloseTo(3.75, 0);
  });
});

describe("a first guess, before the calibration", () => {
  const travel = { panRange: 540, tiltRange: 270 };
  const drawn = at(1, 3, 4);
  const real: HeadModel = { position: at(1.1, 2.9, 4), rotation: rot("z", 130), panSign: -1, tiltZero: 0, ...travel };
  const read = (n: number) => CORNERS.slice(0, n).map((c) => ({ ...aimHead(real, c), at: c }));

  it("after two readings the head goes near the third mark", () => {
    const m = guessHead(read(2), drawn, travel)!;
    expect(miss(real, aimHead(m, CORNERS[2]), CORNERS[2])).toBeLessThan(6);
  });
  it("with a head already done, one reading is enough, whatever way it is turned", () => {
    const m = guessHead(read(1), drawn, travel, { rotation: rot("z", 20), panSign: -1, tiltZero: 0 })!;
    expect(miss(real, aimHead(m, CORNERS[1]), CORNERS[1])).toBeLessThan(6);
  });
  it("says nothing when it does not know", () => {
    expect(guessHead([], drawn, travel)).toBeNull();
    expect(guessHead(read(1), drawn, travel)).toBeNull();
    const wrong = [{ pan: 0.5, tilt: 0.5, at: CORNERS[0] }, { pan: 0.5, tilt: 0.5, at: CORNERS[2] }];
    expect(guessHead(wrong, drawn, travel)).toBeNull();
  });
});
