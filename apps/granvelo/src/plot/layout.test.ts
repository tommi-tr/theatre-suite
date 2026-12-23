import { describe, expect, it } from "vitest";
import { makeT } from "@theatre-suite/core";
import { DICTS } from "../i18n";
import { demoDoc } from "../model/demo";
import { docWith, light } from "../model/testkit";
import { FIXTURE_TYPES } from "../model/fixtureTypes";
import type { Fixture, GranveloDoc } from "../model/types";
import { PLOT_GLYPHS, plotGlyph } from "./glyphs";
import { nameLines, overlap, plotAddress, plotLayout, spread, type PlotLayout, type PlotOptions } from "./layout";
import { fitView, zoomAt } from "./view";

const t = makeT(DICTS, "it");
const lay = (doc: GranveloDoc, o: Partial<PlotOptions> = {}) => plotLayout(doc, t, "it", { addresses: true, names: false, labels: "side", ...o });
const on = (id: string) => ({ kind: "truss", trussId: id }) as const;

/** `n` lights on one bar, from x0 to x1. */
const hung = (n: number, truss: string, x0: number, x1: number, first = 1): Fixture[] =>
  Array.from({ length: n }, (_, i) => light(`l${first + i}`, i % 4 ? "par7" : "ledBar", 100 + i * 7, { mount: on(truss), position: { x: x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y: 0, z: 0 }, name: `Controluce ${i + 1}` }));

function noOverlaps(p: PlotLayout) {
  const bad: string[] = [];
  p.lights.forEach((a, i) => p.lights.slice(i + 1).forEach((b) => overlap(a.box, b.box) && bad.push(`${a.number}/${b.number}`)));
  expect(bad).toEqual([]);
  for (const l of p.lights) {
    expect(l.box.x0).toBeGreaterThanOrEqual(p.box.x0);
    expect(l.box.x1).toBeLessThanOrEqual(p.box.x1);
    expect(l.box.y0).toBeGreaterThanOrEqual(p.box.y0);
    expect(l.box.y1).toBeLessThanOrEqual(p.box.y1);
  }
}

describe("light plot: words", () => {
  it("writes the DMX channels", () => {
    expect(plotAddress(light("l1", "parRgb", 31))).toBe("31–33");
    expect(plotAddress(light("l1", "parRgb", 31), true)).toBe("31");
    expect(plotAddress(light("l1", "pc", 5))).toBe("5");
    expect(plotAddress(light("l1", "pc", null))).toBe("—");
  });
  it("puts long names on two lines", () => {
    expect(nameLines("Controluce sinistra")).toEqual(["Controluce", "sinistra"]);
    expect(nameLines("PC centro")).toEqual(["PC centro"]);
    expect(nameLines("Testa mobile del fondale grande")).toEqual(["Testa mobile", "del fondale…"]);
    expect(nameLines("  ")).toEqual([]);
  });
  it("has a symbol for every type of light", () => {
    for (const ty of FIXTURE_TYPES) expect(PLOT_GLYPHS[plotGlyph(ty.id)].body).toBeTruthy();
  });
});

describe("spreading along a bar", () => {
  it("leaves alone what does not touch, and parts what does on both sides", () => {
    expect(spread([{ x: 10, width: 10 }, { x: 50, width: 10 }], 0, 100)).toEqual([10, 50]);
    expect(spread([{ x: 50, width: 20 }, { x: 50, width: 20 }], 0, 100)).toEqual([40, 60]);
  });
  it("stays between the ends, and spaces evenly what cannot fit", () => {
    expect(spread([{ x: 0, width: 20 }, { x: 2, width: 20 }], 0, 100)).toEqual([10, 30]);
    expect(spread(Array.from({ length: 4 }, () => ({ x: 50, width: 40 })), 0, 100)).toEqual([12.5, 37.5, 62.5, 87.5]);
  });
});

describe("light plot: where everything goes", () => {
  it("draws the demo: every light once, bars from the back to the audience, at their real depth", () => {
    const doc = demoDoc();
    const p = lay(doc);
    expect(p.lights).toHaveLength(doc.fixtures.length);
    expect(p.rows.map((r) => r.name)).toEqual(["2ª americana", "1ª americana", "In sala"]);
    expect(p.rows[0].detail).toEqual(["a 4 m dal bordo", "alta 4,6 m"]);
    const [second, first] = p.rows;
    const depth = p.stage.front - p.stage.back;
    expect((p.stage.front - second.y) / depth).toBeCloseTo(4 / 6, 2);
    expect((p.stage.front - first.y) / depth).toBeCloseTo(1.2 / 6, 2);
    expect(p.rows[2].y).toBeGreaterThan(p.stage.front);
    expect(p.cut).not.toBeNull();
    expect(p.lights.filter((l) => l.stand === "bar" && l.from)).toEqual([]);
    expect(p.marks.floor).toBe(true);
    noOverlaps(p);
  });

  it("turns every light where it points", () => {
    const p = lay(demoDoc());
    const rot = (n: number) => p.lights.find((l) => l.number === n)!.rotate;
    expect(rot(10)).toBe(90);
    expect(rot(11)).toBe(-90);
    expect(Math.abs(rot(6))).toBeGreaterThan(90);
  });

  it("keeps many lights on one bar apart, in every way of writing them", () => {
    for (const n of [12, 18, 30])
      for (const names of [false, true])
        for (const labels of ["side", "above"] as const) {
          const doc = docWith(hung(n, "a", -4, 4), { trusses: [{ id: "a", name: null, y: 2, z: 4 }] });
          const p = lay(doc, { names, labels });
          noOverlaps(p);
          expect([...p.lights].sort((a, b) => a.x - b.x).map((l) => l.number)).toEqual(p.lights.map((l) => l.number));
        }
  });

  it("parts lights bunched at one point and says where they really are", () => {
    const doc = docWith(hung(6, "a", 0, 0.3), { trusses: [{ id: "a", name: null, y: 2, z: 4 }] });
    const p = lay(doc);
    noOverlaps(p);
    expect(p.lights.filter((l) => l.from).length).toBeGreaterThan(3);
  });

  it("moves apart bars that are too close, also at the same depth", () => {
    const trusses = [
      { id: "a", name: null, y: 2, z: 4 },
      { id: "b", name: null, y: 2.2, z: 4 },
      { id: "c", name: null, y: 2.2, z: 5 },
    ];
    const doc = docWith([...hung(5, "a", -3, 3), ...hung(5, "b", -3, 3, 11), ...hung(5, "c", -3, 3, 21)], { trusses });
    const p = lay(doc, { names: true });
    noOverlaps(p);
    expect(new Set(p.rows.map((r) => r.y)).size).toBe(3);
  });

  it("finds room for lights on the floor, never on a bar or on another light", () => {
    const floor = Array.from({ length: 9 }, (_, i) => light(`f${50 + i}`, "profile", 300 + i, { mount: { kind: "floor" }, position: { x: i % 3, y: 2, z: 0 } }));
    const stand = Array.from({ length: 3 }, (_, i) => light(`s${70 + i}`, "pc", 400 + i, { mount: { kind: "floor" }, position: { x: -4.8, y: 2, z: 0.5 + i } }));
    const doc = docWith([...hung(10, "a", -4, 4), ...floor, ...stand], { trusses: [{ id: "a", name: null, y: 2, z: 4 }] });
    const p = lay(doc);
    noOverlaps(p);
    const bar = p.rows[0];
    for (const l of p.lights.filter((x) => x.stand === "floor")) expect(overlap(l.box, { x0: bar.x0, x1: bar.x1, y0: bar.y - 5, y1: bar.y + 5 })).toBe(false);
    // Three lights on one stand in the wings: one above the other, the highest on top.
    expect(p.poles).toHaveLength(1);
    const tower = p.lights.filter((l) => l.number >= 70).sort((a, b) => a.y - b.y);
    expect(tower.map((l) => l.number)).toEqual([72, 71, 70]);
    expect(new Set(tower.map((l) => l.x)).size).toBe(1);
  });

  it("draws the stage even with no lights at all", () => {
    const p = lay(docWith([]));
    expect(p.lights).toEqual([]);
    expect(p.box.x1).toBeGreaterThan(p.box.x0);
    expect(Object.values(p.box).every(Number.isFinite)).toBe(true);
  });

  it("moves the words of the stage away from a light on them", () => {
    const doc = docWith([light("l1", "pc", 1, { mount: { kind: "floor" }, position: { x: 0, y: -0.35, z: 0 } })]);
    const p = lay(doc);
    const l = p.lights[0].box;
    expect(p.audienceY - 10 >= l.y1 || p.audienceY <= l.y0).toBe(true);
  });
});

describe("the view", () => {
  const box = { x0: -100, y0: -50, x1: 100, y1: 50 };
  it("fits the drawing in the middle and does not blow up a tiny one", () => {
    const v = fitView(box, 228, 400, 14);
    expect(v).toEqual({ k: 1, x: 114, y: 200 });
    expect(fitView(box, 4000, 4000).k).toBe(1.6);
  });
  it("zooms around the pointer, never smaller than the whole", () => {
    const v = zoomAt({ k: 1, x: 0, y: 0 }, 2, 50, 50, 1);
    expect(v).toEqual({ k: 2, x: -50, y: -50 });
    expect(zoomAt(v, 0.01, 0, 0, 1).k).toBe(1);
  });
});
