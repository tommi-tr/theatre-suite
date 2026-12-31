import { describe, expect, it, vi } from "vitest";
import { PAD_BUTTONS, assignPad, createPadMonitor, createPadTracker, isPlayStation, padAction, padCommands, stickCurve, padButtonName, padKind, padName, readPadMap, type PadButton, type PadEvent, type PadSource, applyPadLayout, createPadLearner, readPadLayout, type PadInput, type PadRaw } from "./gamepad";

const SENSE = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)";
const XBOX = "Xbox 360 Controller (XInput STANDARD GAMEPAD)";
const downs = (...b: PadButton[]) => PAD_BUTTONS.map((x) => b.includes(x));
const say = (es: PadEvent[]) => es.map((e) => `${e.type} ${e.button}`);

describe("which controller", () => {
  it("knows Sony controllers by name", () => {
    expect(isPlayStation(SENSE)).toBe(true);
    expect(isPlayStation("Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)")).toBe(true);
    expect(isPlayStation(XBOX)).toBe(false);
    expect(isPlayStation("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)")).toBe(false);
    expect(isPlayStation("8BitDo Wireless Controller")).toBe(false);
  });
  it("gives a short name", () => {
    expect(padName(SENSE)).toBe("DualSense");
    expect(padName("Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)")).toBe("DualShock 4");
    expect(padName("Logitech F310 (Vendor: 046d)")).toBe("Logitech F310");
    expect(padName("046d-c216-Logitech Dual Action")).toBe("Logitech Dual Action");
    expect(padKind("something")).toBe("generic");
  });
  it("names the buttons as they are written on the pad", () => {
    expect(padButtonName("cross")).toBe("✕");
    expect(padButtonName("cross", "xbox")).toBe("A");
    expect(padButtonName("up", "xbox")).toBe("↑");
  });
});

describe("press, hold, release", () => {
  it("fires a button once when it goes down", () => {
    const t = createPadTracker();
    t.read([], 0);
    expect(say(t.read(downs("cross"), 20))).toEqual(["press cross"]);
    expect(t.read(downs("cross"), 40)).toEqual([]);
    expect(say(t.read(downs("square"), 60))).toEqual(["release cross", "press square"]);
  });
  it("gives hold once, after the time asked", () => {
    const t = createPadTracker(800);
    t.read([], 0);
    t.read(downs("triangle"), 100);
    expect(t.read(downs("triangle"), 899)).toEqual([]);
    expect(t.read(downs("triangle"), 900)).toEqual([{ type: "hold", button: "triangle", heldMs: 800 }]);
    expect(t.read(downs("triangle"), 3000)).toEqual([]);
    expect(say(t.read([], 3100))).toEqual(["release triangle"]);
  });
  it("ignores what is already down at the first reading, or was muted, until it is released", () => {
    const t = createPadTracker(500);
    expect(t.read(downs("cross"), 0)).toEqual([]);
    expect(t.read(downs("cross"), 900)).toEqual([]);
    expect(t.read([], 920)).toEqual([]);
    expect(say(t.read(downs("cross"), 940))).toEqual(["press cross"]);
    t.mute();
    expect(t.read(downs("cross"), 2000)).toEqual([]);
    expect(t.read([], 2020)).toEqual([]);
  });
});

function bench() {
  let list: (Gamepad | null)[] = [];
  let time = 0;
  let tick: (() => void) | null = null;
  let conn = () => {};
  const src: PadSource = {
    pads: () => list,
    now: () => time,
    every: (_ms, fn) => {
      tick = fn;
      return () => (tick = null);
    },
    onConnection: (fn) => {
      conn = fn;
      return () => (conn = () => {});
    },
  };
  const pad = (id: string, b: PadButton[], extra: object = {}) => ({ id, index: 0, connected: true, mapping: "standard", buttons: PAD_BUTTONS.map((x) => ({ pressed: b.includes(x), touched: false, value: 0 })), ...extra }) as unknown as Gamepad;
  return {
    src,
    polling: () => tick !== null,
    connect: (id: string, extra?: object) => {
      list = [pad(id, [], extra)];
      conn();
    },
    press: (id: string, ms: number, ...b: PadButton[]) => {
      list = [pad(id, b)];
      time += ms;
      tick?.();
    },
    tilt: (id: string, ms: number, axes: number[], extra: object = {}) => {
      list = [pad(id, [], { axes, ...extra })];
      time += ms;
      tick?.();
    },
    /** Two controllers at once: what each has down, for `ms`. */
    both: (ms: number, a: [string, PadButton[]], b: [string, PadButton[]]) => {
      list = [pad(a[0], a[1]), pad(b[0], b[1], { index: 1 })];
      if (!tick) conn();
      for (let k = 0; k < ms; k += 20) {
        time += 20;
        tick?.();
      }
    },
    unplug: () => {
      list = [null];
      conn();
    },
  };
}

describe("the monitor", () => {
  it("polls only with a controller there, and says when it comes and goes", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    const seen = vi.fn();
    const stop = m.subscribe(seen);
    expect(b.polling()).toBe(false);
    b.connect(SENSE);
    expect(b.polling()).toBe(true);
    expect(m.getState().pad).toMatchObject({ name: "DualSense", playstation: true, standard: true, canVibrate: false });
    b.press(SENSE, 20, "r1");
    expect(m.getState()).toMatchObject({ down: ["r1"], last: "r1" });
    b.press(SENSE, 20);
    expect(m.getState()).toMatchObject({ down: [], last: "r1" });
    const calls = seen.mock.calls.length;
    b.press(SENSE, 20);
    expect(seen.mock.calls.length).toBe(calls);
    b.unplug();
    expect(m.getState().pad).toBeNull();
    expect(b.polling()).toBe(false);
    stop();
  });

  it("never acts for a button pressed while the listener is not enabled", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    let on = false;
    const got: string[] = [];
    m.listen({ enabled: () => on, holdMs: 500, onEvent: (e) => got.push(`${e.type} ${e.button}`) });
    b.connect(SENSE);
    b.press(SENSE, 20, "triangle");
    on = true;
    b.press(SENSE, 600, "triangle");
    b.press(SENSE, 20);
    expect(got).toEqual([]);
    b.press(SENSE, 20, "triangle");
    b.press(SENSE, 600, "triangle");
    expect(got).toEqual(["press triangle", "hold triangle"]);
  });

  it("does not let a hold go through when the door closes meanwhile", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    let on = true;
    const got: string[] = [];
    m.listen({ enabled: () => on, holdMs: 500, onEvent: (e) => got.push(`${e.type} ${e.button}`) });
    b.connect(SENSE);
    b.press(SENSE, 20, "triangle");
    on = false;
    b.press(SENSE, 100, "triangle");
    on = true;
    b.press(SENSE, 600, "triangle");
    expect(got).toEqual(["press triangle"]);
  });

  it("with two controllers listed, uses the one in the hand", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    const got: string[] = [];
    m.listen({ enabled: () => true, onEvent: (e) => e.type === "press" && got.push(e.button) });
    b.both(100, ["Phantom", []], ["Real one", []]);
    expect(m.getState().pad?.name).toBe("Phantom");
    b.both(200, ["Phantom", []], ["Real one", ["cross"]]);
    expect(m.getState().pad?.name).toBe("Real one");
    b.both(100, ["Phantom", []], ["Real one", []]);
    b.both(60, ["Phantom", []], ["Real one", ["circle"]]);
    expect(got).toEqual(["circle"]);
    // The same controller listed twice (a program that imitates another one): no going back and forth.
    b.both(400, ["Phantom", ["cross"]], ["Real one", ["cross"]]);
    expect(m.getState().pad?.name).toBe("Real one");
  });
  it("a controller with a button stuck down never takes the place of another", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    m.subscribe(() => {});
    b.both(600, ["Good", []], ["Broken", ["r2"]]);
    expect(m.getState().pad?.name).toBe("Good");
  });

  it("vibrates only where it can", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    m.vibrate();
    const playEffect = vi.fn(() => Promise.resolve("complete"));
    b.connect(SENSE, { vibrationActuator: { playEffect } });
    m.vibrate({ ms: 80 });
    expect(playEffect).toHaveBeenCalledWith("dual-rumble", expect.objectContaining({ duration: 80 }));
  });
});

describe("which button does what", () => {
  const map = { go: "cross", back: "circle", blackout: null } as Record<"go" | "back" | "blackout", PadButton | null>;
  it("moves a button from one action to another", () => {
    expect(assignPad(map, "blackout", "cross")).toEqual({ go: null, back: "circle", blackout: "cross" });
    expect(padAction(map, "circle")).toBe("back");
    expect(padAction(map, "up")).toBeNull();
  });
  it("reads what was saved, whatever it is", () => {
    expect(readPadMap(null, map)).toEqual(map);
    expect(readPadMap({ go: "circle", back: "banana", blackout: "up" }, map)).toEqual({ go: "circle", back: null, blackout: "up" });
    expect(readPadMap({ go: null }, map)).toEqual({ go: null, back: "circle", blackout: null });
  });
});

describe("the sticks", () => {
  it("rest inside the dead zone, start gently and arrive at full speed", () => {
    expect(stickCurve(0.1)).toBe(0);
    expect(stickCurve(NaN)).toBe(0);
    expect(stickCurve(0.4)).toBeGreaterThan(0);
    expect(stickCurve(0.4)).toBeLessThan(0.2);
    expect(stickCurve(-1)).toBe(-1);
    expect(stickCurve(1.02)).toBe(1);
  });
  it("tells the movement, and always that it ended", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    let on = true;
    const got: number[] = [];
    m.listen({ enabled: () => on, onEvent: () => {}, onSticks: (s) => got.push(s.ly) });
    b.connect(SENSE);
    b.tilt(SENSE, 20, [0, 1, 0, 0]);
    b.tilt(SENSE, 20, [0, 1, 0, 0]);
    expect(got).toEqual([1]);
    b.tilt(SENSE, 20, [0, 0.05, 0, 0]);
    expect(got).toEqual([1, 0]);
    b.tilt(SENSE, 20, [0, -1, 0, 0]);
    on = false;
    b.tilt(SENSE, 20, [0, -1, 0, 0]);
    expect(got).toEqual([1, 0, -1, 0]);
    on = true;
    b.tilt(SENSE, 20, [0, -1, 0, 0]);
    b.unplug();
    expect(got).toEqual([1, 0, -1, 0, -1, 0]);
  });
  it("trusts only the first stick of an unknown layout", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    m.listen({ enabled: () => true, onEvent: () => {} });
    b.connect("odd pad");
    b.tilt("odd pad", 20, [0, 1, -1, -1], { mapping: "" });
    expect(m.sticks()).toEqual({ lx: 0, ly: 1, rx: 0, ry: 0 });
  });
});

describe("from buttons to commands", () => {
  type A = "go" | "blackout" | "reserve";
  const setup = () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    const log: string[] = [];
    const s = { on: true, map: { go: "cross", blackout: "l2", reserve: "l1" } as Record<A, PadButton | null> };
    const stop = padCommands<A>({ enabled: () => s.on, map: () => s.map, kind: (a) => (a === "go" ? "press" : a === "blackout" ? "hold" : "while"), run: (a) => log.push(a), end: (a) => log.push(`end ${a}`), onHold: (h) => log.push(h ? `hold ${h.action}` : "hold no") }, m);
    b.connect(SENSE);
    return { b, s, log, stop };
  };
  it("GO at once, Blackout after a second, the reservation while it is held", () => {
    const { b, log } = setup();
    b.press(SENSE, 20, "cross");
    b.press(SENSE, 20);
    expect(log.splice(0)).toEqual(["go"]);
    b.press(SENSE, 20, "l2");
    b.press(SENSE, 300);
    expect(log.splice(0)).toEqual(["hold blackout", "hold no"]);
    b.press(SENSE, 20, "l2");
    b.press(SENSE, 1000, "l2");
    b.press(SENSE, 20);
    expect(log.splice(0)).toEqual(["hold blackout", "hold no", "blackout"]);
    b.press(SENSE, 20, "l1");
    b.press(SENSE, 5000, "l1", "cross");
    b.press(SENSE, 20, "l1");
    b.press(SENSE, 20);
    expect(log).toEqual(["reserve", "go", "end reserve"]);
  });
  it("lets the reservation go when a dialog opens, the controller goes away, or nobody listens any more", () => {
    const { b, s, log, stop } = setup();
    b.press(SENSE, 20, "l1");
    s.on = false;
    b.press(SENSE, 20, "l1");
    s.on = true;
    b.press(SENSE, 20, "l1");
    b.press(SENSE, 20);
    expect(log.splice(0)).toEqual(["reserve", "end reserve"]);
    b.press(SENSE, 20, "l1");
    b.unplug();
    expect(log.splice(0)).toEqual(["reserve", "end reserve"]);
    b.connect(SENSE);
    b.press(SENSE, 20, "l1");
    stop();
    expect(log).toEqual(["reserve", "end reserve"]);
  });
  it("ends what the button started, even with another map", () => {
    const { b, s, log } = setup();
    b.press(SENSE, 20, "l1");
    s.map = { go: "l1", blackout: null, reserve: null };
    b.press(SENSE, 20);
    expect(log).toEqual(["reserve", "end reserve"]);
  });
});

describe("a controller whose layout is not known", () => {
  const rest = { buttons: [false, false, false], axes: [0, 0, -1, 3.28] };
  /** Plays readings to a learner, one every 20 ms; what it gives, in order. */
  const learn = (steps: [ms: number, raw: PadRaw][], what: "button" | "stick" = "button") => {
    const l = createPadLearner();
    const got: PadInput[] = [];
    let at = 0;
    for (const [ms, raw] of steps)
      for (let k = 0; k < ms; k += 20) {
        const r = l.read(raw, (at += 20), what);
        if (!r.got) continue;
        got.push(r.got);
        l.next();
      }
    return got;
  };
  const press = (...b: number[]): PadRaw => ({ ...rest, buttons: rest.buttons.map((_, i) => b.includes(i)) });
  const at = (...axes: number[]): PadRaw => ({ ...rest, axes });

  it("is learned from what moves: buttons, triggers on an axis, arrows on a hat", () => {
    expect(learn([[2000, rest]])).toEqual([]);
    expect(learn([[300, rest], [200, press(1)]])).toEqual([{ button: 1 }]);
    expect(learn([[300, rest], [200, at(0, 0, 1, 3.28)]])).toEqual([{ axis: 2, value: 1 }]);
    expect(learn([[300, rest], [200, at(0, 0, -1, -0.43)]])).toEqual([{ axis: 3, value: -0.43 }]);
    expect(learn([[300, rest], [200, at(1, 0, -1, 3.28)]], "stick")).toEqual([{ axis: 0, value: 1 }]);
  });
  it("quick taps count, one after the other, and a button held counts once", () => {
    expect(learn([[300, rest], [40, press(0)], [200, rest], [40, press(1)], [200, rest], [40, at(0, 0, 0.98, 3.28)], [200, rest]])).toEqual([{ button: 0 }, { button: 1 }, { axis: 2, value: 0.98 }]);
    expect(learn([[300, rest], [700, press(2)], [200, rest]])).toEqual([{ button: 2 }]);
  });
  it("a trigger that is both an axis and a button is the button, also when the axis moves first", () => {
    expect(learn([[300, rest], [20, at(0, 0, -0.2, 3.28)], [20, at(0, 0, 0.6, 3.28)], [200, { ...at(0, 0, 1, 3.28), buttons: [false, false, true] }], [100, rest]])).toEqual([{ button: 2 }]);
  });
  it("sticks that tremble or a button that reads as always pressed do not stop it", () => {
    const shaky: [number, PadRaw][] = Array.from({ length: 80 }, (_, i) => [20, at(i % 2 ? 0.25 : -0.25, 0, -1, 3.28)]);
    expect(learn([...shaky, [60, press(1)]])).toEqual([{ button: 1 }]);
    expect(learn([[1200, press(2)], [60, press(1, 2)]])).toEqual([{ button: 1 }]);
  });
  it("then reads like a standard one", () => {
    const l = { buttons: { cross: { button: 1 }, l2: { axis: 2, value: 1 }, up: { axis: 3, value: -1 }, right: { axis: 3, value: -0.43 } }, sticks: { rx: { axis: 0, sign: -1 as const } } };
    const down = (raw: Parameters<typeof applyPadLayout>[0]) => PAD_BUTTONS.filter((_, i) => applyPadLayout(raw, l).buttons[i]);
    expect(down(rest)).toEqual([]);
    expect(down({ buttons: [true, true, false], axes: [0.5, 0, 1, -1] })).toEqual(["cross", "l2", "up"]);
    expect(down({ buttons: [], axes: [0, 0, -1, -0.43] })).toEqual(["right"]);
    expect(applyPadLayout({ buttons: [], axes: [0.5, 0, 0, 0] }, l).axes).toEqual([0, 0, -0.5, 0]);
    const b = bench();
    const m = createPadMonitor(b.src);
    m.setLayouts({ "Cheap pad": l });
    const got: string[] = [];
    m.listen({ enabled: () => true, onEvent: (e) => got.push(`${e.type} ${e.button}`) });
    b.connect("Cheap pad", { mapping: "" });
    expect(m.getState().pad).toMatchObject({ standard: true, learned: true });
    b.press("Cheap pad", 20, "circle"); // its second button
    expect(got).toEqual(["press cross"]);
  });
  it("how far the triggers are pulled: from the button, or from the axis that was learned", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    m.listen({ enabled: () => true, onEvent: () => {} });
    b.connect("DualSense");
    const pulled = (value: number) => ({ buttons: PAD_BUTTONS.map((x) => ({ pressed: x === "r2" && value > 0.2, touched: false, value: x === "r2" ? value : 0 })) });
    b.tilt("DualSense", 20, [0, 0, 0, 0], pulled(0.4));
    expect(m.triggers()).toEqual({ l2: 0, r2: 0.4 });
    b.unplug();
    expect(m.triggers()).toEqual({ l2: 0, r2: 0 });
    m.setLayouts({ "Cheap pad": { buttons: { l2: { axis: 2, value: 1 }, r2: { button: 3 } }, sticks: {} } });
    b.connect("Cheap pad", { mapping: "", axes: [0, 0, -1, 0] });
    b.tilt("Cheap pad", 20, [0, 0, 0, 0], { mapping: "" });
    expect(m.triggers()).toEqual({ l2: 0.5, r2: 0 });
    b.tilt("Cheap pad", 20, [0, 0, -1, 0], { mapping: "" });
    expect(m.triggers()).toEqual({ l2: 0, r2: 0 });
  });
  it("a button that was not learned works where the browser knows it is, unless that place is of another", () => {
    const l = { buttons: { cross: { button: 1 }, circle: { button: 0 } }, sticks: {} };
    const raw = { buttons: PAD_BUTTONS.map((b) => b === "touchpad" || b === "circle"), axes: [] };
    const down = (known: boolean) => PAD_BUTTONS.filter((_, i) => applyPadLayout(raw, l, known).buttons[i]);
    expect(down(true)).toEqual(["cross", "touchpad"]);
    expect(down(false)).toEqual(["cross"]);
  });
  it("a pad Windows does not know is read in the usual order of those pads", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    m.listen({ enabled: () => true, onEvent: () => {} });
    const axes = [0, 0, 1, 0, 0, -1, 0, 0, 0, 0.14];
    const buttons = Array.from({ length: 13 }, (_, i) => ({ pressed: i === 1, touched: false, value: 0 }));
    b.connect("USB pad");
    b.tilt("USB pad", 20, axes, { mapping: "", buttons });
    expect(m.getState()).toMatchObject({ down: ["cross", "down"], pad: { standard: true } });
    b.unplug();
    b.connect("USB pad", { mapping: "", buttons, axes });
    expect(m.getState()).toMatchObject({ down: ["cross", "down"], pad: { standard: false, known: false } });
    expect(m.sticks()).toMatchObject({ rx: 1, ry: -1 });
  });
  it("the kind can be chosen: names and drawing follow it", () => {
    const b = bench();
    const m = createPadMonitor(b.src);
    m.subscribe(() => {});
    b.connect(SENSE);
    m.setKind("xbox");
    expect(m.getState().pad?.kind).toBe("xbox");
    m.setKind(null);
    expect(m.getState().pad?.kind).toBe("dualsense");
    expect(padKind("Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)")).toBe("nintendo");
    expect([padButtonName("cross", "nintendo"), padButtonName("share", "dualsense"), padButtonName("l3", "xbox")]).toEqual(["B", "Create", "LS"]);
  });
  it("is kept only when it makes sense", () => {
    expect(readPadLayout({ buttons: { cross: { button: 3 }, circle: { button: -1 }, up: { axis: 9, value: "x" } }, sticks: { lx: { axis: 0 } } })).toEqual({ buttons: { cross: { button: 3 } }, sticks: { lx: { axis: 0, sign: 1 } } });
    expect(readPadLayout("nonsense")).toBeNull();
  });
});
