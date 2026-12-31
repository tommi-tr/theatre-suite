import type { HeadModel } from "./index";
import { describe, expect, it } from "vitest";
import { advice, CLICK, compile, KEY_WORDS, LIBRARY, messageText, overlay, PAD_AT_REST, PAD_WORDS, Play, SILENCE, type PadInput, type PadWord, type Rig } from "./index";

const rig: Rig = { lights: [1, 2, 3, 4].map((k) => ({ id: `${k}`, number: k, name: "", channels: ["dimmer"], address: k })), groups: [] };
const push = (...down: PadWord[]): PadInput => ({ ...PAD_AT_REST, down: down.reduce((m, b) => m | (1 << PAD_WORDS.indexOf(b)), 0) });
const stick = (x: number, y: number, right = false): PadInput => ({ ...PAD_AT_REST, sticks: right ? [0, 0, x, y, 0, 0] : [x, y, 0, 0, 0, 0] });
const key = (k: string): PadInput => ({ ...PAD_AT_REST, keys: 1 << KEY_WORDS.indexOf(k) });
const arrows = (x: number, y: number): PadInput => ({ ...PAD_AT_REST, sticks: [0, 0, 0, 0, x, y] });
const drag = (x: number, y: number, up = y): PadInput => ({ ...PAD_AT_REST, keys: 1 << CLICK, mouse: [x, y, up] });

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

describe("the hands in a dynamic memory", () => {
  it("a knob stays where the stick leaves it, between its two ends", () => {
    const h = hands("all = knob()");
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
    // The arrows, and the mouse dragged on the stage: it goes where the mouse is.
    h.pad(arrows(0, 0.7));
    h.go(1);
    h.pad(PAD_AT_REST);
    expect(h.now()[0]).toBeGreaterThan(60);
    h.pad(drag(0.2, 0.9));
    h.go(0.1);
    h.pad(PAD_AT_REST);
    h.go(0.1);
    expect(h.now()[0]).toBe(230);
  });

  it("a letter does what the button does, together or alone", () => {
    const h = hands("light(1) = toggle(fade=0)\nlight(2) = toggle(k, fade=0)\nlight(3) = toggle([click, k], fade=0)");
    const press = (p: PadInput) => {
      h.pad(p);
      h.go(0.1);
      h.pad(PAD_AT_REST);
      h.go(0.1);
      return h.now().slice(0, 3).map((v) => v / 255);
    };
    expect([press(push("triangle")), press(key("h")), press(key("k")), press(drag(0, 0))]).toEqual([[1, 0, 0], [0, 0, 0], [0, 1, 1], [0, 1, 0]]);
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
    const h = hands("light(1) = toggle(fade=0)\nlight(2) = next([0.2, 0.4, 1], triangle, fade=0)");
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
    const h = hands("all = follow(width=1, start=0)");
    expect(h.now()).toEqual([255, 0, 0, 0]);
    h.pad(stick(1, 0, true));
    h.go(4);
    expect(h.now()).toEqual([0, 0, 0, 255]);
    h.pad(drag(1 / 3, 0));
    h.go(0.05);
    expect(h.now()).toEqual([0, 255, 0, 0]);
  });

  it("a speed changed while it plays goes on from where it is, without jumps", () => {
    const h = hands("all = 0.5 + 0.5 * sin(t * knob(min=0.1, max=1))");
    h.go(600);
    const before = h.now()[0];
    h.pad(drag(0, 1));
    h.go(0.025);
    expect(Math.abs(h.now()[0] - before)).toBeLessThan(6);
  });

  describe("the moving heads of follow", () => {
    const model: HeadModel = { position: { x: 0, y: 4, z: 5 }, rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1], panSign: 1, tiltZero: 0, panRange: 540, tiltRange: 270 };
    const head = (over = {}) => ({ id: "9", number: 9, name: "", channels: ["pan", "panFine", "tilt", "tiltFine", "dimmer"], address: 20, head: { model, calibrated: true, near: { pan: 0.5, tilt: 0.5 }, looksAt: null, ...over } });
    const withHead = (over = {}): Rig => ({ ...rig, lights: [...rig.lights, head(over)], stage: { width: 10, depth: 8 } });
    /** Where the beam of the head lands on the floor. */
    const lands = (u: Uint8Array) => {
      const phi = (((u[19] * 256 + u[20]) / 65535 - 0.5) * 540 * Math.PI) / 180;
      const th = (((u[21] * 256 + u[22]) / 65535 - 0.5) * 270 * Math.PI) / 180;
      return [Math.tan(th) * Math.cos(phi) * 5, 4 + Math.tan(th) * Math.sin(phi) * 5];
    };
    const play = (code: string, r: Rig) => {
      const c = compile(code, r);
      const p = new Play(c.program, 0, 0);
      let t = 0;
      return { c, p, go: (s: number) => { for (const end = t + s; t < end - 1e-9; ) p.advance((t = Math.min(end, t + 0.025)), SILENCE); }, now: () => overlay(c.program, t, SILENCE, new Uint8Array(512), p) };
    };

    it("they look at the point, wherever the hands take it, and stay on", () => {
      const h = play("light(9) = follow()", withHead());
      expect(h.c.messages).toEqual([]);
      expect([...h.c.controlled.get("9")!].sort()).toEqual([0, 1, 2, 3, 4]);
      const near = (x: number, y: number) => {
        const [px, py] = lands(h.now());
        expect(Math.hypot(px - x, py - y), `${px}, ${py}`).toBeLessThan(0.02);
        expect(h.now()[23]).toBe(255);
      };
      near(0, 4);
      h.p.set(drag(0.8, 0.25));
      h.go(0.05);
      near(3, 2);
      h.p.set(stick(-1, 1, true));
      h.go(0.5);
      near(1.5, 3.5);
      // Seen from the audience the drawing does not say how far back it is: that stays.
      h.p.set(drag(0.5, -1, 0.9));
      h.go(0.05);
      near(0, 3.5);
    });

    it("they never swing round: the way is always the nearest", () => {
      const h = play("light(9) = follow()", withHead());
      // Under the head, from the back to the front: the tilt goes over the top, the pan stays.
      h.p.set(drag(0.5, 0.9));
      h.go(0.05);
      h.p.set(stick(0, -1, true));
      let before = h.now()[19];
      for (let k = 0; k < 100; k++) {
        h.go(0.025);
        expect(Math.abs(h.now()[19] - before)).toBeLessThan(5);
        before = h.now()[19];
      }
    });

    it("start where the first of them looks, for every line that follows", () => {
      const h = play("light(1-4) = follow(width=1)\nlight(9) = follow()", withHead({ looksAt: { x: 1, y: 0.5 } }));
      expect(Array.from(h.now().slice(0, 4))).toEqual([0, 0, 0, 255]);
      const [x, y] = lands(h.now());
      expect([Math.round(x), Math.round(y)]).toEqual([5, 4]);
    });

    it("one that is not calibrated is said; a later line for its pan wins", () => {
      const c = compile("light(9) = follow()", withHead({ calibrated: false }));
      expect(c.messages).toMatchObject([{ code: "roughHead", level: "warning", params: { list: "9" } }]);
      expect(compile("light(9) = follow()\nlight(9).pan = 0.5", withHead()).program.aims).toBeUndefined();
      expect(compile("light(9).pan = 0.5\nlight(9) = follow()", withHead()).program.outs.map((o) => o.ch)).toEqual([23]);
    });
  });

  it("the program says what it uses, and the names of an Xbox controller work too", () => {
    expect(compile("all = strike([lt, k]) + fire(level=knob([right, arrows])) + follow(mouse)", rig).program.pad?.toSorted()).toEqual(["arrows", "k", "l2", "mouse", "rightStick"]);
    expect(compile("all = fire()", rig).program.pad).toBeUndefined();
  });

  it("a name that is not something to play with is explained", () => {
    const [m] = compile("all = flash(red)", rig).messages;
    expect(m.code).toBe("noControl");
    expect(messageText(m, "it")).toMatch(/cross, circle.*click, a-z/);
  });

  it("every live function uses the hands", () => {
    for (const f of LIBRARY.filter((x) => x.group === "live")) for (const code of f.examples) expect(compile(code, rig).program.pad?.length, code).toBeGreaterThan(0);
  });
});

describe("the pretended hands", () => {
  const dark = (code: string) => advice(compile(code, rig)).filter((m) => m.code === "alwaysDark").map((m) => m.line);
  it("play every line, with whatever device it asks for", () => {
    expect(dark("light(1) = flash(j)\nlight(2) = flash(circle)")).toEqual([]);
    expect(dark("light(1) = toggle(k)\nlight(2) = knob(arrows)")).toEqual([]);
    expect(dark("light(1) = knob(mouse)")).toEqual([]);
  });
});
