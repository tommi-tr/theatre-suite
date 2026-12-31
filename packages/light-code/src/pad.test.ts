import { describe, expect, it } from "vitest";
import { compile, LIBRARY, messageText, overlay, PAD_AT_REST, PAD_WORDS, Play, SILENCE, type PadInput, type PadWord, type Rig } from "./index";

const rig: Rig = { lights: [1, 2, 3, 4].map((k) => ({ id: `${k}`, number: k, name: "", channels: ["dimmer"], address: k })), groups: [] };
const push = (...down: PadWord[]): PadInput => ({ ...PAD_AT_REST, down: down.reduce((m, b) => m | (1 << PAD_WORDS.indexOf(b)), 0) });
const stick = (x: number, y: number, right = false): PadInput => ({ ...PAD_AT_REST, sticks: right ? [0, 0, x, y] : [x, y, 0, 0] });

/** Plays a code by hand: `go` waits some seconds, `pad` moves the controller, `now` gives the four lights. */
function hands(code: string, at = 0, held: PadInput = PAD_AT_REST) {
  const { program, messages } = compile(code, rig);
  expect(messages).toEqual([]);
  const play = new Play(program, at, at, held);
  let t = at;
  return {
    program,
    pad: (p: PadInput) => play.set(p),
    go(seconds: number) {
      for (const end = t + seconds; t < end - 1e-9; ) play.advance((t = Math.min(end, t + 0.025)), SILENCE);
    },
    now: () => Array.from(overlay(program, t - at, SILENCE, new Uint8Array(4), play)),
  };
}

describe("the controller in a dynamic memory", () => {
  it("a knob stays where the stick leaves it, between its two ends", () => {
    const h = hands("all = knob(right, start=50%)");
    expect(h.now()[0]).toBe(128);
    h.pad(stick(0, 1, true));
    h.go(0.3);
    h.pad(PAD_AT_REST);
    const left = h.now()[0];
    expect(left).toBeGreaterThan(150);
    h.go(5);
    expect(h.now()[0]).toBe(left);
    h.pad(stick(0, -1, true));
    h.go(3);
    expect(h.now()[0]).toBe(0);
  });

  it("a flash starts at the press, goes out by itself and does not need the button to stay down", () => {
    const h = hands("all = flash(circle, fade=0.5s)");
    h.go(1);
    expect(h.now()[0]).toBe(0);
    h.pad(push("circle"));
    expect(h.now()[0]).toBe(255);
    h.go(0.25);
    expect(h.now()[0]).toBe(64);
    h.go(0.3);
    expect(h.now()[0]).toBe(0);
  });

  it("a button already down when the memory starts does nothing until it is pressed again", () => {
    const h = hands("all = hold(square) + toggle(square)", 10, push("square"));
    h.pad(push("square", "up"));
    h.go(1);
    expect(h.now()[0]).toBe(0);
    h.pad(PAD_AT_REST);
    h.pad(push("square"));
    h.go(1);
    expect(h.now()[0]).toBe(255);
  });

  it("toggle and next change at every press", () => {
    const h = hands("light(1) = toggle(triangle, fade=0)\nlight(2) = next([0.2, 0.4, 1], triangle, fade=0)");
    const press = () => {
      h.pad(push("triangle"));
      h.go(0.1);
      h.pad(PAD_AT_REST);
      h.go(0.1);
      return h.now().slice(0, 2);
    };
    expect([h.now().slice(0, 2), press(), press(), press()]).toEqual([[0, 51], [255, 102], [0, 255], [255, 51]]);
  });

  it("tapping gives the rhythm, and one more tap only puts it back in time", () => {
    const h = hands("all = tap(circle)");
    for (let k = 0; k < 3; k++) {
      h.pad(push("circle"));
      h.go(0.2);
      h.pad(PAD_AT_REST);
      h.go(0.6);
    }
    // Just after 0.8 s from the last tap: the next beat.
    h.go(0.02);
    expect(h.now()[0]).toBeGreaterThan(220);
    h.go(0.4);
    expect(h.now()[0]).toBeLessThan(80);
    h.go(4);
    h.pad(push("circle"));
    h.go(0.82);
    expect(h.now()[0]).toBeGreaterThan(220);
  });

  it("a light is carried along the lamps", () => {
    const h = hands("all = follow(left, width=1, start=0)");
    expect(h.now()).toEqual([255, 0, 0, 0]);
    h.pad(stick(1, 0));
    h.go(3);
    expect(h.now()).toEqual([0, 0, 0, 255]);
  });

  it("a speed changed while it plays goes on from where it is, without jumps", () => {
    const h = hands("all = saw(period=10s) * 0 + 0.5 + 0.5 * sin(t * trigger(r2, min=0.1, max=1))");
    h.go(600);
    const before = h.now()[0];
    h.pad({ ...PAD_AT_REST, triggers: [0, 0.5] });
    h.go(0.025);
    expect(Math.abs(h.now()[0] - before)).toBeLessThan(6);
  });

  it("the program says what it uses, and the names of an Xbox controller work too", () => {
    expect(compile("all = strike(b) + fire(level=trigger(l2)) + knob(right)", rig).program.pad?.toSorted()).toEqual(["circle", "l2", "rightStick"]);
    expect(compile("all = fire()", rig).program.pad).toBeUndefined();
  });

  it("a name that is not on the controller is explained", () => {
    const [m] = compile("all = flash(red)", rig).messages;
    expect(m.code).toBe("noControl");
    expect(messageText(m, "it")).toContain("cross, circle");
  });

  it("every live function uses the controller", () => {
    for (const f of LIBRARY.filter((x) => x.group === "live")) for (const code of f.examples) expect(compile(code, rig).program.pad?.length, code).toBeGreaterThan(0);
  });
});
