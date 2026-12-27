import { describe, expect, it } from "vitest";
import { DEFAULT_PAD_MAP, PAD_ACTIONS, normalizePadLayouts, normalizePadMap, padBlock, padMapOf, padPress } from "./pad";

describe("controller", () => {
  it("one button, one command", () => {
    const used = Object.values(DEFAULT_PAD_MAP).filter(Boolean);
    expect(new Set(used).size).toBe(used.length);
    expect(DEFAULT_PAD_MAP).toMatchObject({ go: "cross", solo: "triangle", group: "circle", reset: "square", save: "options" });
  });

  it("GO acts at once; what overwrites or darkens the stage must be held", () => {
    expect(padPress("go")).toBe("press");
    expect([padPress("save"), padPress("reset")]).toEqual(["short", "short"]);
    expect(padPress("blackout")).toBe("hold");
    expect([padPress("solo"), padPress("group"), padPress("faderUp")]).toEqual(["while", "while", "while"]);
  });

  it("every command belongs to exactly one of the two listeners", () => {
    const a = padMapOf(DEFAULT_PAD_MAP, false);
    const b = padMapOf(DEFAULT_PAD_MAP, true);
    for (const x of PAD_ACTIONS) expect([a[x], b[x]].filter(Boolean)).toEqual(DEFAULT_PAD_MAP[x] ? [DEFAULT_PAD_MAP[x]] : []);
  });

  it("keeps the usual buttons when nothing was saved", () => {
    expect(normalizePadMap(undefined)).toEqual(DEFAULT_PAD_MAP);
    expect(normalizePadMap({ go: "r1", lightNext: "cross" })).toMatchObject({ go: "r1", lightNext: "cross", solo: "triangle" });
    expect(normalizePadLayouts({ x: { buttons: { cross: { button: 2 } }, sticks: { lx: { axis: 0, sign: -1 } } }, y: "no" })).toEqual({ x: { buttons: { cross: { button: 2 } }, sticks: { lx: { axis: 0, sign: -1 } } } });
  });

  it("does nothing when off, with a dialog open or behind another window", () => {
    const ok = { on: true, dialog: false, focused: true };
    expect(padBlock(ok)).toBeNull();
    expect(padBlock({ ...ok, on: false })).toBe("off");
    expect(padBlock({ ...ok, dialog: true })).toBe("dialog");
    expect(padBlock({ ...ok, focused: false })).toBe("background");
  });
});
