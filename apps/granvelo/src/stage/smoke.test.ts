import { describe, expect, it } from "vitest";
import { docWith, light } from "../model/testkit";
import { stageLights } from "./scene";
import { smokePuffs } from "./smoke";

const from = { x: 0, y: 5, z: 0 };
const aim = { x: 0, y: 1, z: 0 };
const far = (fan: number) => Math.max(...smokePuffs(from, aim, { level: 1, fan }).map((p) => from.y - p.at.y));

describe("the smoke of the preview", () => {
  it("nothing with the machine off; more smoke is thicker; more fan goes further, towards the aim, and rises", () => {
    expect(smokePuffs(from, aim, { level: 0, fan: 1 })).toEqual([]);
    const thick = (level: number) => smokePuffs(from, aim, { level, fan: 0.5 }).reduce((n, p) => n + p.a, 0);
    expect(thick(1)).toBeGreaterThan(thick(0.2) * 1.5);
    expect(far(1)).toBeGreaterThan(far(0) * 2);
    for (const p of smokePuffs(from, aim, { level: 1, fan: 0.5 }, 3)) expect(p.at.z).toBeGreaterThan(0);
  });
  it("comes from the channels of the machine", () => {
    const doc = docWith([light("s", "smoke", 40), light("p", "parRgb", 1)]);
    const u = new Uint8Array(512);
    u[39] = 255;
    u[40] = 51;
    const [s, p] = stageLights(doc, u);
    expect(s.smoke).toEqual({ level: 1, fan: 0.2 });
    expect(s.light).toBeNull();
    expect(p.smoke).toBeNull();
    expect(stageLights(doc, new Uint8Array(512))[0].smoke).toBeNull();
    expect(stageLights(doc, undefined)[0].smoke).toBeNull();
  });
});
