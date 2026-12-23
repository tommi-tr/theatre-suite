import { describe, expect, it, vi } from "vitest";
import { PAD_BUTTONS, assignPad, createPadMonitor, createPadTracker, isPlayStation, padAction, padButtonName, padKind, padName, readPadMap, type PadButton, type PadEvent, type PadSource } from "./gamepad";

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
