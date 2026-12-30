import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { compile, overlay, pretendSound, rnd, type Op, type Rig } from "./index";

/**
 * `vectors.json`: some programs and the channels they give at some moments. The Rust engine (`crates/dmx-engine/src/fx.rs`)
 * runs the same file: what is seen in the editor is what the lights do. After changing an effect: `UPDATE_VECTORS=1 vitest run`.
 */
const FILE = new URL("../vectors.json", import.meta.url);

const rig: Rig = {
  lights: [1, 2, 3].map((k) => ({ id: `${k}`, number: k, name: "", channels: ["dimmer", "red", "green", "blue", "white"], address: k * 5 - 4, x: k / 4, y: 0.5 })),
  groups: [],
};
const CODES = [
  "all = fire()", "all = lightning()", "all = tv()", "all = traffic()", "all = disco(listen)", "all = strobe(random)", "dmx(1-15) = rand(speed=0.7)", "all = christmas(chase)",
  "all = randcolor(smooth)", "all = 0.5 + 0.5 * sin(3 * t + i)", "all = if(t <= 3, sqrt(t / 3), abs(sin(t)) ^ 1.5)", "all = hsv(200 + 30 * cos(t), 0.8, sound())", "all = abs(tan(t / 4)) / 5",
];
const TIMES = [0, 0.024, 0.5, 1.77, 3.3, 7.901, 60.4, 3601.2];

function vectors() {
  return {
    rnd: ([[0, 0], [1, 2], [12345, 678], [4294967295, 1], [-3, -7], [1e12, 5]] as const).map(([s, k]) => ({ seed: s, k, v: rnd(s, k) })),
    programs: CODES.map((code) => {
      const { program } = compile(code, rig);
      return { code, program, frames: TIMES.map((t) => ({ t, sound: pretendSound(t), out: Array.from(overlay(program, t, pretendSound(t), new Uint8Array(15))) })) };
    }),
  };
}

it("the file the engine is checked with is up to date", () => {
  const now = vectors();
  if (process.env.UPDATE_VECTORS || !existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now));
  expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(JSON.parse(JSON.stringify(now)));
});

it("it uses every operation", () => {
  const used = new Set<Op>(vectors().programs.flatMap((p) => p.program.nodes.map((n) => n.o)));
  const all: Op[] = ["k", "t", "snd", "add", "sub", "mul", "div", "mod", "pow", "min", "max", "lt", "le", "eq", "if", "abs", "floor", "sqrt", "sin", "cos", "exp", "rnd", "noise"];
  expect(all.filter((o) => !used.has(o))).toEqual([]);
});
