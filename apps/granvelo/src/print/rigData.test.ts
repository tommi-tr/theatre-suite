import { describe, expect, it } from "vitest";
import { makeT } from "@theatre-suite/core";
import { DICTS } from "../i18n";
import { demoDoc } from "../model/demo";
import { RIG_HI, RIG_LO, rigChannels, rigData, spread } from "./rigData";

const t = makeT(DICTS, "it");

describe("plot by truss", () => {
  it("writes the channels as on the hand-drawn plot", () => {
    expect(rigChannels({ address: 31, channels: [{ function: "red" }, { function: "green" }, { function: "blue" }] })).toBe("31·32·33");
    expect(rigChannels({ address: 41, channels: Array.from({ length: 16 }, () => ({ function: "other" as const })) })).toBe("41–56");
    expect(rigChannels({ address: null, channels: [{ function: "dimmer" }] })).toBe("—");
  });

  it("puts every light on one line, the back of the stage on top and the house at the bottom", () => {
    const doc = demoDoc();
    const r = rigData(doc, t);
    expect(r.rows.flatMap((x) => x.lights)).toHaveLength(doc.fixtures.length);
    const trussRows = r.rows.filter((x) => x.bar);
    expect(trussRows.map((x) => x.tagBig)).toEqual(["2", "1"]);
    expect(trussRows[0].tagSmall).toBe("AMERICANA");
    expect(r.rows.at(-1)!.house).toBe(true);
    expect(r.rows.at(-1)!.y).toBeGreaterThan(r.stage!.bottom);
  });

  it("keeps the order from left to right without overlaps, inside the line", () => {
    for (const row of rigData(demoDoc(), t).rows)
      row.lights.forEach((l, i) => {
        expect(l.x - l.width / 2).toBeGreaterThanOrEqual(RIG_LO - 0.01);
        expect(l.x + l.width / 2).toBeLessThanOrEqual(RIG_HI + 0.01);
        if (i > 0) expect(l.x - row.lights[i - 1].x).toBeGreaterThanOrEqual((l.width + row.lights[i - 1].width) / 2 - 0.01);
      });
  });

  it("spreads crowded lights evenly when they do not fit", () => {
    const xs = spread(Array.from({ length: 4 }, () => ({ x: 500, width: 400 })), 0, 1000);
    expect(xs).toEqual([125, 375, 625, 875]);
  });
});
