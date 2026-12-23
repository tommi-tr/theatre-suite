import { describe, expect, it } from "vitest";
import { assignPad, padMeaning } from "@theatre-suite/core";
import { DEFAULT_PAD_MAP, normalizePadMap, PAD_ACTIONS, padBlock, padKindOf, padWorksIn, stickScrollPx } from "./pad";

describe("the buttons of the controller", () => {
  it("gives every button one command only", () => {
    const used = Object.values(DEFAULT_PAD_MAP).filter((b) => b !== null);
    expect(new Set(used).size).toBe(used.length);
    expect(used).not.toContain("ps");
    expect(Object.keys(DEFAULT_PAD_MAP).sort()).toEqual([...PAD_ACTIONS].sort());
  });

  it("asks to hold what changes the whole stage, never the GO", () => {
    expect(PAD_ACTIONS.filter((a) => padKindOf(a) === "hold")).toEqual(["stopAudio", "blackout", "fadeToBlack", "emergency"]);
    const e = (type: "press" | "hold" | "release", button: "cross" | "l2" | "l1") => padMeaning(DEFAULT_PAD_MAP, padKindOf, { type, button, heldMs: 0 });
    expect(e("press", "cross")).toEqual({ action: "go", what: "run" });
    expect(e("press", "l2")).toEqual({ action: "blackout", what: "hold" });
    expect(e("hold", "l2")).toEqual({ action: "blackout", what: "run" });
    // C on the keyboard: reserved for as long as the button is down.
    expect(e("press", "l1")).toEqual({ action: "reserve", what: "run" });
    expect(e("release", "l1")).toEqual({ action: "reserve", what: "end" });
  });

  it("reads the settings: what was chosen stays, a button never does two things", () => {
    expect(normalizePadMap(undefined)).toEqual(DEFAULT_PAD_MAP);
    const m = normalizePadMap({ ...DEFAULT_PAD_MAP, volumeUp: "cross", go: "r1", blank: null, unknown: "l3" });
    expect(m.go).toBe("r1");
    expect(m.volumeUp).toBe("cross");
    expect(m.blank).toBeNull();
    expect("unknown" in m).toBe(false);
    const swapped = assignPad(DEFAULT_PAD_MAP, "go", "circle");
    expect(Object.values(swapped).filter((b) => b === "circle")).toHaveLength(1);
  });
});

describe("when the controller works", () => {
  const ok = { on: true, mode: "show", dialog: false, unavailable: false, focused: true };
  it("follows the rules of the keys", () => {
    expect(padBlock(ok)).toBeNull();
    expect(padBlock({ ...ok, on: false })).toBe("off");
    expect(padBlock({ ...ok, mode: "controls" })).toBe("mode");
    expect(padBlock({ ...ok, dialog: true })).toBe("dialog");
    expect(padBlock({ ...ok, unavailable: true })).toBe("unavailable");
    expect(padBlock({ ...ok, focused: false })).toBe("background");
  });

  it("fires nothing in Prepara: only moves", () => {
    expect(PAD_ACTIONS.filter((a) => padWorksIn(a, "prepare"))).toEqual(["standbyNext", "standbyPrev", "pageNext", "pagePrev"]);
    expect(PAD_ACTIONS.every((a) => padWorksIn(a, "show"))).toBe(true);
    expect(PAD_ACTIONS.some((a) => padWorksIn(a, "controls"))).toBe(false);
  });

  it("scrolls with the time, not with the frames", () => {
    expect(stickScrollPx(1, 600, 0.05) * 2).toBeCloseTo(stickScrollPx(1, 600, 0.1));
    expect(stickScrollPx(-0.5, 600, 0.02)).toBeLessThan(0);
    // A window that was hidden for a while does not jump.
    expect(stickScrollPx(1, 600, 5)).toBe(stickScrollPx(1, 600, 0.1));
  });
});
