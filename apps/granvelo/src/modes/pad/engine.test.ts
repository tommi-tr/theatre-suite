import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAD_BUTTONS, makeT, pads, type PadButton } from "@theatre-suite/core";
import { DICTS } from "../../i18n";
import { stickColour } from "../../lib/pad";
import { captureState } from "../../model/memories";
import { headLooksAt } from "../../model/heads";
import { addPoint } from "../../model/points";
import { docWith, light } from "../../model/testkit";
import type { GranveloDoc, Memory } from "../../model/types";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { DEFAULT_SETTINGS, useSettings } from "../../store/settings";
import { useShow } from "../../store/show";
import { useUi } from "../../store/ui";
import { memoryStep, startPad, usePad } from "./engine";

/** The whole way: buttons of a (fake) controller → desk store → what goes to the lights. */

const head = light("h1", "washMover", 10, { position: { x: 1, y: 3, z: 4 }, aim: { x: 1, y: 1, z: 0 } });
const par = light("p2", "parRgb", 30, { position: { x: 2, y: 3, z: 4 } });
const pc = light("c3", "pc", 40, { position: { x: 3, y: 3, z: 4 } });

const setUniverse = vi.fn(async (_v: ArrayLike<number>) => {});
const fadeTo = vi.fn(async () => {});
const last = () => Array.from(setUniverse.mock.calls[setUniverse.mock.calls.length - 1][0]);
const desk = () => useDesk.getState();
const doc = () => useDoc.getState().doc!;
const says = () => useUi.getState().toast?.message ?? "";

let down: PadButton[] = [];
let axes = [0, 0, 0, 0];
let stop = () => {};
const run = (ms: number) => vi.advanceTimersByTime(ms);
const tap = (b: PadButton, ms = 60) => {
  down = [b];
  run(ms);
  down = [];
  run(60);
};
const stick = (a: number[], ms: number) => {
  axes = a;
  run(ms);
  axes = [0, 0, 0, 0];
  run(60);
};

function makeDoc(): GranveloDoc {
  const d = docWith([head, par, pc], { groups: [{ id: "g", name: "G", fixtureIds: ["p2", "c3"], level: 255 }] });
  const mem = (id: string, number: number, v: Record<string, number[]>): Memory => ({ id, number, label: id, note: "", state: captureState(d, v, "address"), scenery: [], transition: { fadeIn: 1, fadeOut: 1, delay: 0, autoFollow: false, moveInDark: false } });
  const look = head.channels.map((c) => (c.function === "pan" || c.function === "tilt" ? 128 : 0));
  return { ...d, memories: [mem("m1", 1, { h1: look, p2: [10, 20, 30], c3: [100] }), mem("m2", 2, { h1: look, p2: [0, 0, 200], c3: [0] })], sequence: ["m1", "m2"] };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  down = [];
  axes = [0, 0, 0, 0];
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [{ id: "DualSense (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)", index: 0, connected: true, mapping: "standard", axes, buttons: PAD_BUTTONS.map((b) => ({ pressed: down.includes(b), touched: false, value: 0 })) }] });
  setUniverse.mockClear();
  fadeTo.mockClear();
  const live = useOutput.getState().live;
  useOutput.setState({ setUniverse, fadeTo, setGrandMaster: vi.fn(async () => {}), live: { ...live, fade: { ...live.fade, active: false } } } as never);
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS, gamepad: true }, loaded: true });
  useDoc.getState().load(makeDoc(), { filePath: null, dirty: false });
  useDesk.setState({ active: false });
  desk().activate();
  desk().loadMemory("m1");
  useShow.getState().setLocked(false);
  useUi.setState({ mode: "desk", dialog: null, toast: null });
  useUi.getState().selectFixture("p2");
  usePad.setState({ stop: null, fine: false, hold: null, look: null });
  stop = startPad(makeT(DICTS, "en"));
  window.dispatchEvent(new Event("gamepadconnected"));
  run(100);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the controller on the desk", () => {
  it("△ held: only this light, white; released, everything as before", () => {
    const before = last();
    down = ["triangle"];
    run(60);
    expect(last().slice(29, 32)).toEqual([255, 255, 255]);
    expect(last()[39]).toBe(0);
    down = [];
    run(60);
    expect(last()).toEqual(before);
    expect(desk().modified).toBe(false);
  });

  it("△ held follows R1 to the next light", () => {
    down = ["triangle"];
    run(60);
    down = ["triangle", "r1"];
    run(60);
    expect(useUi.getState().fixtureId).toBe("c3");
    expect(last()[39]).toBe(255);
    expect(last().slice(29, 32)).toEqual([0, 0, 0]);
  });

  it("○ held: only the group; a light in no group says so", () => {
    useDesk.getState().apply((_, v) => ({ ...v, h1: head.channels.map((c) => (c.function === "dimmer" ? 200 : 128)) }));
    run(60);
    const before = last();
    const main = 9 + head.channels.findIndex((c) => c.function === "dimmer");
    expect(before[main]).toBe(200);
    down = ["circle"];
    run(60);
    expect(last().slice(29, 32)).toEqual([255, 255, 255]);
    expect(last()[39]).toBe(255);
    expect(last()[main]).toBe(0);
    down = [];
    run(60);
    expect(last()).toEqual(before);
    useUi.getState().selectFixture("h1");
    tap("circle");
    expect(says()).toMatch(/not in any group/);
  });

  it("losing the window while △ is held gives the stage back", () => {
    const before = last();
    down = ["triangle"];
    run(60);
    vi.mocked(document.hasFocus).mockReturnValue(false);
    run(60);
    expect(last()).toEqual(before);
  });

  it("← → choose the fader, ↑ moves it, □ held brings it to the minimum, and from there to the maximum", () => {
    useUi.getState().selectFixture("c3");
    tap("up");
    expect(desk().values.c3).toEqual([105]);
    down = ["up"];
    run(3000);
    down = [];
    run(60);
    expect(desk().values.c3).toEqual([255]);
    tap("square", 200);
    expect(desk().values.c3).toEqual([255]);
    tap("square", 700);
    expect(desk().values.c3).toEqual([0]);
    tap("square", 700);
    expect(desk().values.c3).toEqual([255]);
    tap("down");
    tap("square", 700); // from halfway: down
    expect(desk().values.c3).toEqual([0]);
    useDesk.getState().apply((_, v) => ({ ...v, p2: [100, 50, 0] }));
    useUi.getState().selectFixture("p2");
    tap("square", 700);
    expect(desk().values.p2).toEqual([0, 0, 0]);
    tap("square", 700); // the colour comes back, at full
    expect(desk().values.p2).toEqual([255, 128, 0]);
    useDesk.getState().apply((_, v) => ({ ...v, p2: [10, 20, 30] }));
    useUi.getState().selectFixture("p2");
    tap("right"); // from the intensity to red
    tap("right"); // green
    tap("down");
    expect(desk().values.p2).toEqual([10, 15, 30]);
  });

  it("the left stick gives a colour that stays when it is let go; its click gives the whites", () => {
    stick([0, -1, 0, 0], 400);
    const [r, g, b] = desk().values.p2;
    expect(r).toBeGreaterThan(0);
    expect([g, b]).toEqual([0, 0]);
    tap("l3");
    const v = desk().values.p2;
    expect(v[0]).toBe(v[1]);
    expect(says()).toMatch(/Optical/);
    tap("l3");
    expect(says()).toMatch(/Neutral/);
  });

  it("the right stick moves the spot as on the plan, unties the head from its point, and R3 slows it down", () => {
    const p = addPoint(doc(), "Leggio", { x: -2, y: 3, z: 0 });
    useDoc.getState().change(() => p.doc);
    useUi.getState().selectFixture("h1");
    usePad.setState({ stop: { kind: "point" } });
    tap("up");
    expect(desk().ties).toEqual({ h1: p.id });
    const spot = () => headLooksAt(head, doc(), desk().values.h1)!;
    const a = spot();
    expect(a.x).toBeCloseTo(-2, 1);
    stick([0, 0, 1, 1], 500); // down on the right
    const b = spot();
    expect(b.x - a.x).toBeGreaterThan(0.6);
    expect(a.y - b.y).toBeGreaterThan(0.6);
    expect(b.x - a.x).toBeLessThan(1.2);
    expect(desk()).toMatchObject({ ties: {}, loose: { h1: p.id } });
    expect(says()).toMatch(/untied from “Leggio”/);
    tap("r3");
    stick([0, 0, -1, 0], 500);
    expect(b.x - spot().x).toBeLessThan(0.2);
    expect(b.x - spot().x).toBeGreaterThan(0.02);
    // ↑ on the point ties it to the same one again; □ frees it where it is.
    tap("up");
    expect(desk().ties).toEqual({ h1: p.id });
    const tied = desk().values.h1;
    tap("square", 700);
    expect(desk().ties).toEqual({});
    expect(desk().values.h1).toEqual(tied);
  });

  it("Options held saves and blinks; a touch does nothing", () => {
    tap("up");
    tap("options", 100);
    expect(desk().modified).toBe(true);
    setUniverse.mockClear();
    tap("options", 600);
    run(1000);
    expect(desk().modified).toBe(false);
    expect(says()).toMatch(/Saved: 1/);
    expect(setUniverse.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it("R2 goes to the next memory (twice with changes), after the last starts a new one that Options creates", () => {
    tap("up");
    tap("r2");
    expect(desk().liveMemoryId).toBe("m1");
    expect(says()).toMatch(/not saved/);
    tap("r2");
    expect(desk().liveMemoryId).toBe("m2");
    tap("r2");
    expect(desk().liveMemoryId).toBeNull();
    expect(desk().values.p2).toEqual([0, 0, 200]);
    tap("options", 600);
    expect(doc().memories).toHaveLength(3);
    expect(desk().liveMemoryId).toBe(doc().memories[2].id);
    tap("l2");
    expect(desk().liveMemoryId).toBe("m2");
  });

  it("✕ is GO also in Banco, from the memory on stage", () => {
    tap("cross");
    expect(fadeTo).toHaveBeenCalledTimes(1);
    expect(desk().liveMemoryId).toBe("m2");
  });
});

describe("the lights with R1", () => {
  it("go in the order of their numbers, whatever the order in the file or on the trusses", () => {
    useDoc.getState().change((d) => ({ ...d, fixtures: [...d.fixtures].reverse() }));
    const numbers = doc().fixtures.map((f) => f.number).sort((a, b) => a - b);
    useUi.getState().selectFixture(doc().fixtures.find((f) => f.number === numbers[0])!.id);
    const seen = numbers.map(() => {
      const n = doc().fixtures.find((f) => f.id === useUi.getState().fixtureId)!.number;
      tap("r1");
      return n;
    });
    expect(seen).toEqual(numbers);
  });
});

describe("the controller in the Show", () => {
  it("GO plays the memory that was made ready, from the button chosen for it, also one that was not learned", () => {
    useUi.setState({ mode: "show" });
    useShow.getState().dispatch({ type: "onStage", id: "m2" });
    useShow.getState().dispatch({ type: "setReady", id: "m1" });
    useSettings.getState().update({ padMap: { ...useSettings.getState().settings.padMap, go: "touchpad" } });
    const id = pads.getState().pad!.id;
    pads.setLayouts({ [id]: { buttons: { cross: { button: 0 }, circle: { button: 1 } }, sticks: {} } });
    run(100);
    tap("touchpad");
    pads.setLayouts({});
    expect(fadeTo).toHaveBeenCalledTimes(1);
    expect(desk().liveMemoryId).toBe("m1");
  });

  it("R2 only chooses what ✕ will play", () => {
    useUi.setState({ mode: "show" });
    useShow.getState().dispatch({ type: "onStage", id: "m1" });
    const n = setUniverse.mock.calls.length;
    expect(useShow.getState().show.readyId).toBe("m2");
    tap("l2");
    expect(useShow.getState().show.readyId).toBe("m1");
    expect(setUniverse.mock.calls.length).toBe(n);
  });

  it("Lock stops everything but GO", () => {
    useUi.setState({ mode: "show" });
    useShow.getState().setLocked(true);
    const v = desk().values;
    const n = setUniverse.mock.calls.length;
    for (const b of ["triangle", "circle", "up", "r2", "l3"] as const) tap(b);
    for (const b of ["square", "options"] as const) tap(b, 700);
    stick([1, 0, 1, 0], 300);
    expect(desk().values).toEqual(v);
    expect(setUniverse.mock.calls.length).toBe(n);
    tap("cross");
    expect(fadeTo).toHaveBeenCalledTimes(1);
  });
});

describe("a dynamic memory that uses the controller", () => {
  const pad = vi.fn(async (_p: unknown) => {});
  beforeEach(() => {
    pad.mockClear();
    useOutput.setState({ pad, padUses: ["circle", "leftStick", "cross"] } as never);
    run(40);
  });
  afterEach(() => useOutput.setState({ padUses: [] }));

  it("its buttons and sticks go to the lights and lose their command; the others keep it", () => {
    const before = setUniverse.mock.calls.length;
    down = ["circle"];
    run(60);
    expect(pad).toHaveBeenLastCalledWith({ sticks: [0, 0, 0, 0, 0, 0], down: 2, keys: 0, mouse: [0, -1, 0] });
    expect(usePad.getState().look).toBeNull();
    down = [];
    run(60);
    stick([0, -1, 0, 0], 400);
    expect(pad.mock.calls).toContainEqual([{ sticks: [0, 1, 0, 0, 0, 0], down: 0, keys: 0, mouse: [0, -1, 0] }]);
    expect(setUniverse.mock.calls.length).toBe(before); // the colour of the light did not change
    tap("r1");
    expect(useUi.getState().fixtureId).toBe("c3");
  });

  it("GO keeps its button, and the code does not get it", () => {
    useDesk.getState().loadMemory("m1");
    useOutput.setState({ padUses: ["cross"] });
    run(40);
    pad.mockClear();
    tap("cross");
    expect(fadeTo).toHaveBeenCalledTimes(1);
    expect(pad).not.toHaveBeenCalled();
  });

  it("works while its code is written, not under another window", () => {
    useUi.setState({ dialog: "code" });
    down = ["circle"];
    run(60);
    expect(pad).toHaveBeenLastCalledWith(expect.objectContaining({ down: 2 }));
    useUi.setState({ dialog: "settings" });
    run(60);
    expect(pad).toHaveBeenLastCalledWith(expect.objectContaining({ down: 0 }));
  });
});

describe("small rules", () => {
  it("the stick is a colour wheel: up red, right towards green, nothing near the centre", () => {
    expect(stickColour(0.1, 0.1)).toBeNull();
    expect(stickColour(0, -1)).toEqual({ hue: 0, sat: 1 });
    expect(stickColour(1, 0)!.hue).toBeCloseTo(0.25);
  });
  it("where L2 and R2 lead", () => {
    const l = makeDoc().memories;
    expect(memoryStep(l, "m1", false, -1)).toBeNull();
    expect(memoryStep(l, "m2", false, 1)).toBe("new");
    expect(memoryStep(l, null, false, 1)).toBe(l[0]);
    expect(memoryStep(l, null, true, 1)).toBeNull();
    expect(memoryStep(l, null, true, -1)).toBe(l[1]);
  });
});
