import type { Rig, RigLight } from "@theatre-suite/light-code";

/** The lights of the manual: sixteen LED PARs with four channels, on DMX 1–64, the first eight in front. */
const channels = ["red", "green", "blue", "white"];
const light = (k: number): RigLight => ({ id: String(k), number: k, name: k === 1 ? "Par left" : `Par ${k}`, channels, address: (k - 1) * 4 + 1, base: [0, 0, 0, 0], x: ((k - 1) % 8) / 7, y: k > 8 ? 0.8 : 0.2 });

export const LAMPS = 16;
export const STAGE: Rig = {
  lights: Array.from({ length: LAMPS }, (_, k) => light(k + 1)),
  groups: [
    { name: "Front", ids: Array.from({ length: 8 }, (_, k) => String(k + 1)) },
    { name: "Back", ids: Array.from({ length: 8 }, (_, k) => String(k + 9)) },
  ],
};

/** Functions that flash: their lamps wait for a click (some people are harmed by quick flashes). */
export const FLASHES = new Set(["lightning", "strobe", "paparazzi", "welding", "explosion", "alarm", "police", "disco", "fireworks", "flicker", "television", "sound", "bass", "beat", "treble", "neon", "after", "brightness"]);
