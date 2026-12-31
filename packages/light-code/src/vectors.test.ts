import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { compile, overlay, KEY_WORDS, PAD_AT_REST, PAD_WORDS, Play, pretendSound, rnd, type Op, type PadInput, type Rig } from "./index";

/**
 * `vectors.json`: some programs and the channels they give at some moments. The Rust engine (`crates/dmx-engine/src/fx.rs`)
 * runs the same file: what is seen in the editor is what the lights do. After changing an effect: `UPDATE_VECTORS=1 vitest run`.
 */
const FILE = new URL("../vectors.json", import.meta.url);

const rig: Rig = {
  lights: [1, 2, 3].map((k) => ({ id: `${k}`, number: k, name: "", channels: ["dimmer", "red", "green", "blue", "white"], address: k * 5 - 4, x: k / 4, y: 0.5 })),
  groups: [],
  stage: { width: 9, depth: 6 },
};
/** The same lights and a moving head, hung a little crooked: 16-bit pan, 8-bit tilt. */
const rigWithHead: Rig = {
  ...rig,
  lights: [
    ...rig.lights,
    {
      id: "4", number: 4, name: "", channels: ["pan", "panFine", "tilt", "dimmer"], address: 16, x: 0.3, y: 0.4,
      head: { calibrated: true, near: { pan: 0.4, tilt: 0.6 }, looksAt: { x: 0.35, y: 0.3 }, model: { position: { x: -2, y: 1.5, z: 4.2 }, rotation: [0.8, -0.6, 0, 0.6, 0.8, 0, 0, 0, 1], panSign: -1, tiltZero: 3, panRange: 540, tiltRange: 230 } },
    },
  ],
};
const CODES = [
  "all = fire()", "all = lightning()", "all = tv()", "all = traffic()", "all = disco(listen)", "all = strobe(random)", "dmx(1-15) = rand(speed=0.7)", "all = christmas(chase)",
  "all = randcolor(smooth)", "all = 0.5 + 0.5 * sin(3 * t + i)", "all = if(t <= 3, (t / 3) ^ 0.5, abs(sin(t)) ^ 1.5)", "all = mix(blue, cyan, cos(t)) * sound()", "all = breathe(3s)",
];
/** The controller as somebody uses it: moments, and what is held from there on. */
const LIVE = [
  "all = fire(speed=knob(right))", "all = strike([circle, j]) + flash(square, color=red)", "all = knob([left, arrows, mouse], across, start=20%)", "all = hold(l1, in=0.3s, out=0.5s)", "all = toggle(triangle)", "all = next([red, blue, 0.5], cross)",
  "all = tap([circle, j])", "all = flash([click, k])", "all = follow(left, width=1.5)", "all, light(4) = red * 10% + follow()", "all = chase(period=2 - knob(right)) * sin(3 * t * knob(left))", "all = wave(period=1s + bass())",
];
const bits = (words: readonly string[], down: string[]) => down.reduce((m, b) => (words.includes(b) ? m | (1 << words.indexOf(b)) : m), 0);
const pad = (sticks: PadInput["sticks"], mouse: PadInput["mouse"], ...down: string[]): PadInput => ({ sticks, mouse, down: bits(PAD_WORDS, down), keys: bits(KEY_WORDS, down) });
const HANDS: [number, PadInput][] = [
  [0.1, pad([0, 0, 0, 1, 0, 0], [0, 0, 0.4], "circle")],
  [0.3, pad([1, 0, 0, 1, 0.7, 0], [0, 0, 0.4], "k")],
  [0.7, pad([0, -0.8, -0.6, 0, 0, 0.7], [0, 0, 0.4], "j", "square", "l1")],
  [1.2, pad([-0.7, 0.7, 0, -1, 0, 0], [0.9, 0.2, 0.4], "triangle", "l1", "cross", "click")],
  [1.5, PAD_AT_REST],
  [2.4, pad([0, 0, 0.5, 0.5, 0, 0], [0, 0, 0.4], "circle", "triangle", "cross")],
  [2.5, PAD_AT_REST],
  [3, pad([0, 0, 0, 0, 0, 0], [0.1, 0.8, 0.4], "click")],
  [3.2, pad([0, 0, 0, 0, 0, 0], [0.15, -1, 0.7], "click")],
  [3.3, PAD_AT_REST],
];
const TIMES = [0, 0.024, 0.5, 1.77, 3.3, 7.901, 60.4, 3601.2];

function vectors() {
  return {
    rnd: ([[0, 0], [1, 2], [12345, 678], [4294967295, 1], [-3, -7], [1e12, 5]] as const).map(([s, k]) => ({ seed: s, k, v: rnd(s, k) })),
    programs: CODES.map((code) => {
      const { program } = compile(code, rig);
      return { code, program, frames: TIMES.map((t) => ({ t, sound: pretendSound(t), out: Array.from(overlay(program, t, pretendSound(t), new Uint8Array(15))) })) };
    }),
    live: LIVE.map((code) => {
      const { program, messages } = compile(code, code.includes("light(4)") ? rigWithHead : rig);
      expect(messages, code).toEqual([]);
      const play = new Play(program, 0, 0);
      const steps = Array.from({ length: 40 }, (_, k) => {
        const t = Math.round((k + 1) * 100) / 1000;
        const hand = HANDS.find(([at]) => at === t)?.[1];
        const sound = pretendSound(t);
        play.advance(t, sound);
        if (hand) play.set(hand);
        return { t, sound, ...(hand ? { pad: hand } : {}), out: Array.from(overlay(program, t, sound, new Uint8Array(19), play)) };
      });
      return { code, program, steps };
    }),
  };
}

it("the file the engine is checked with is up to date", () => {
  const now = vectors();
  if (process.env.UPDATE_VECTORS || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now));
  expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(JSON.parse(JSON.stringify(now)));
});

it("it uses every operation", () => {
  const used = new Set<Op>([...vectors().programs, ...vectors().live].flatMap((p) => p.program.nodes.map((n) => n.o)));
  const all: Op[] = ["k", "t", "snd", "pad", "sum", "move", "add", "sub", "mul", "div", "mod", "pow", "min", "max", "lt", "le", "eq", "if", "abs", "floor", "sin", "cos", "exp", "rnd", "noise"];
  expect(all.filter((o) => !used.has(o))).toEqual([]);
});
