import { describe, expect, it } from "vitest";
import { padMeaning, type PadEvent } from "@theatre-suite/core";
import { DEFAULT_PAD_MAP, needsHold, normalizePadMap, padBlock, type PadMap } from "./pad";

const meaning = (m: PadMap, e: PadEvent) => padMeaning(m, (a) => (needsHold(a) ? "hold" : "press"), e);
const press = (button: "cross" | "triangle" | "up") => ({ type: "press", button, heldMs: 0 }) as const;

describe("controller in the Show", () => {
  it("GO acts at once, Blackout only when held", () => {
    const m = DEFAULT_PAD_MAP;
    expect(meaning(m, press("cross"))).toEqual({ action: "go", what: "run" });
    expect(meaning(m, { type: "hold", button: "cross", heldMs: 1000 })).toBeNull();
    expect(meaning(m, press("triangle"))).toEqual({ action: "blackout", what: "hold" });
    expect(meaning(m, { type: "hold", button: "triangle", heldMs: 1000 })).toEqual({ action: "blackout", what: "run" });
    expect(meaning(m, { type: "release", button: "triangle", heldMs: 300 })).toEqual({ action: "blackout", what: "end" });
    expect(meaning(m, press("up"))).toBeNull();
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
