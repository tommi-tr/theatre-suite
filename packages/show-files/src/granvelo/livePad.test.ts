import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PadButton, PadSticks } from "@theatre-suite/core";
import { PAD_AT_REST, PAD_WORDS, type PadInput } from "@theatre-suite/light-code";
import { freeButtons, freeSticks, keptButtons, readPad, startLivePad } from "./livePad";

const REST: PadSticks = { lx: 0, ly: 0, rx: 0, ry: 0 };
let down: PadButton[] = [];
let sticks = REST;
let pull = { l2: 0, r2: 0 };
const monitor = { getState: () => ({ down }), stickPositions: () => sticks, triggers: () => pull, subscribe: () => () => {} } as never;
const bit = (b: string) => 1 << PAD_WORDS.indexOf(b as never);

beforeEach(() => {
  down = [];
  sticks = REST;
  pull = { l2: 0, r2: 0 };
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

describe("the controller for the lights", () => {
  it("up is positive, a worn stick is at rest, the buttons that keep their command are not there", () => {
    sticks = { lx: 0.05, ly: -1, rx: 1, ry: 0 };
    pull = { l2: 0.5, r2: 1 };
    down = ["circle", "cross", "ps"];
    expect(readPad(monitor, ["cross", "r2", null])).toEqual({ sticks: [0, 1, 1, 0], triggers: [0.5, 0], down: bit("circle") });
  });

  it("is sent only when it changes, and rests when it may not act", () => {
    const sent: PadInput[] = [];
    let may = true;
    down = ["square"]; // down since before: it counts from the next press
    const stop = startLivePad({ monitor, may: () => may, kept: () => [], send: (p) => sent.push(p) });
    vi.advanceTimersByTime(200);
    expect(sent).toEqual([]);
    down = ["square", "circle"];
    vi.advanceTimersByTime(200);
    expect(sent).toEqual([{ ...PAD_AT_REST, down: bit("circle") }]);
    may = false;
    vi.advanceTimersByTime(60);
    expect(sent.at(-1)).toEqual(PAD_AT_REST);
    may = true;
    vi.advanceTimersByTime(60);
    expect(sent).toHaveLength(2); // still down: it is not a new press
    down = [];
    vi.advanceTimersByTime(20);
    down = ["square"];
    vi.advanceTimersByTime(20);
    expect(sent.at(-1)?.down).toBe(bit("square"));
    stop();
    expect(sent.at(-1)).toEqual(PAD_AT_REST);
    vi.advanceTimersByTime(200);
    expect(sent).toHaveLength(4);
  });

  it("takes the buttons and the sticks its code names, never the one of the GO", () => {
    const map: Record<string, PadButton | null> = { go: "cross", group: "circle", save: "options", back: null };
    const keeps = (a: string) => a === "go";
    expect(freeButtons(map, [], keeps)).toBe(map);
    expect(freeButtons(map, ["cross", "circle", "leftStick"], keeps)).toEqual({ go: "cross", group: null, save: "options", back: null });
    expect(keptButtons(map, keeps)).toEqual(["cross"]);
    const s = { lx: 1, ly: 1, rx: 1, ry: 1 };
    expect(freeSticks(s, ["circle"])).toBe(s);
    expect(freeSticks(s, ["leftStick"])).toEqual({ lx: 0, ly: 0, rx: 1, ry: 1 });
  });
});
