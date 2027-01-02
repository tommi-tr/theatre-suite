import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PadButton, PadSticks } from "@theatre-suite/core";
import { CLICK, KEY_WORDS, PAD_AT_REST, PAD_WORDS, type PadInput } from "@theatre-suite/light-code";
import { liveKeys } from "./liveKeys";
import { freeButtons, freeSticks, keptButtons, readPad, startLivePad } from "./livePad";

const REST: PadSticks = { lx: 0, ly: 0, rx: 0, ry: 0 };
let down: PadButton[] = [];
let sticks = REST;
const monitor = { getState: () => ({ down }), stickPositions: () => sticks, subscribe: () => () => {} } as never;
const bit = (b: string) => 1 << PAD_WORDS.indexOf(b as never);

beforeEach(() => {
  down = [];
  sticks = REST;
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

describe("the controller for the lights", () => {
  it("up is positive, a worn stick is at rest, the buttons that keep their command are not there", () => {
    sticks = { lx: 0.05, ly: -1, rx: 1, ry: 0 };
    down = ["circle", "cross", "ps"];
    expect(readPad(monitor, ["cross", null])).toEqual({ ...PAD_AT_REST, sticks: [0, 1, 1, 0, 0, 0], down: bit("circle") });
  });

  it("is sent only when it changes, and rests when it may not act", () => {
    const sent: PadInput[] = [];
    let may = true;
    down = ["square"]; // down since before: it counts from the next press
    const stop = startLivePad({ monitor, uses: () => ["circle"], may: () => may, pad: () => true, kept: () => [], keptKeys: () => [], send: (p) => sent.push(p) });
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

  describe("the keyboard and the mouse", () => {
    const press = (key: string, over = {}) => {
      const e = { key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: null, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), ...over };
      return { e, taken: () => e.stopImmediatePropagation.mock.calls.length > 0 };
    };
    const down = (key: string, over = {}) => {
      const p = press(key, over);
      liveKeys.down(p.e);
      return p.taken();
    };
    const up = (key: string) => {
      const p = press(key);
      liveKeys.up(p.e);
      return p.taken();
    };
    const keyBit = (k: string) => 1 << KEY_WORDS.indexOf(k);
    const play = (uses: string[], may = () => true) => {
      const sent: PadInput[] = [];
      const stop = startLivePad({ monitor, uses: () => uses, may, pad: () => false, kept: () => [], keptKeys: () => ["e"], send: (p) => sent.push(p) });
      return { sent, stop };
    };

    it("only the letters of the code, at once, and they do not reach the rest of the app", () => {
      expect(down("j")).toBe(false);
      const { sent, stop } = play(["circle", "j", "e"]);
      expect([down("p"), down("e"), down("j", { ctrlKey: true }), down("j", { target: { closest: () => ({}) } })]).toEqual([false, false, false, false]);
      expect(down("J")).toBe(true);
      expect(down("j", { repeat: true })).toBe(true);
      expect(sent).toEqual([{ ...PAD_AT_REST, keys: keyBit("j") }]);
      expect(up("j")).toBe(true);
      expect(up("j")).toBe(false);
      expect(sent.at(-1)).toEqual(PAD_AT_REST);
      stop();
      expect(down("j")).toBe(false);
    });

    it("the arrows are a stick, and nothing stays pressed when the window is left", () => {
      const { sent, stop } = play(["arrows"]);
      expect([down("ArrowLeft"), down("ArrowUp"), down("j")]).toEqual([true, true, false]);
      expect(sent.at(-1)?.sticks).toEqual([0, 0, 0, 0, -0.7, 0.7]);
      liveKeys.clear();
      expect(sent.at(-1)).toEqual(PAD_AT_REST);
      stop();
    });

    it("the mouse says where it is on the stage, only while its button is down", () => {
      let may = true;
      const { sent, stop } = play(["mouse"], () => may);
      liveKeys.drag({ x: 0.25, depth: 1.4, up: 0.5 });
      expect(sent.at(-1)).toEqual({ ...PAD_AT_REST, keys: 1 << CLICK, mouse: [0.25, 1, 0.5] });
      liveKeys.drag({ x: 0.3, depth: null, up: 0.5 });
      expect(sent.at(-1)?.mouse).toEqual([0.3, -1, 0.5]);
      liveKeys.drag(null);
      expect(sent.at(-1)?.keys).toBe(0);
      may = false;
      const n = sent.length;
      liveKeys.drag({ x: 0.9, depth: 0, up: 0 });
      expect(sent.slice(n).every((p) => p.keys === 0)).toBe(true);
      stop();
    });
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
