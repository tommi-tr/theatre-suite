import { describe, expect, it } from "vitest";
import { DEFAULT_PAD_MAP, normalizePadMap, padBlock, padMeaning, type PadMap } from "./pad";

const press = (button: "cross" | "triangle" | "up") => ({ type: "press", button, heldMs: 0 }) as const;

describe("controller in the Show", () => {
  it("GO acts at once, Blackout only when held", () => {
    const m = DEFAULT_PAD_MAP;
    expect(padMeaning(m, press("cross"))).toEqual({ action: "go", what: "run" });
    expect(padMeaning(m, { type: "hold", button: "cross", heldMs: 1000 })).toBeNull();
    expect(padMeaning(m, press("triangle"))).toEqual({ action: "blackout", what: "hold" });
    expect(padMeaning(m, { type: "hold", button: "triangle", heldMs: 1000 })).toEqual({ action: "blackout", what: "run" });
    expect(padMeaning(m, { type: "release", button: "triangle", heldMs: 300 })).toEqual({ action: "blackout", what: "end" });
    expect(padMeaning(m, press("up"))).toBeNull();
  });

  it("keeps the usual buttons when nothing was saved", () => {
    expect(normalizePadMap(undefined)).toEqual<PadMap>(DEFAULT_PAD_MAP);
    expect(normalizePadMap({ go: "r1", emergency: "cross" })).toMatchObject({ go: "r1", emergency: "cross", back: "circle" });
  });

  it("does nothing when off, with a dialog open, with Lock on or behind another window", () => {
    const ok = { on: true, dialog: false, locked: false, focused: true };
    expect(padBlock(ok)).toBeNull();
    expect(padBlock({ ...ok, on: false })).toBe("off");
    expect(padBlock({ ...ok, dialog: true })).toBe("dialog");
    expect(padBlock({ ...ok, locked: true })).toBe("lock");
    expect(padBlock({ ...ok, focused: false })).toBe("background");
  });
});
