import { compile, evaluate, LIBRARY, overlay, pretendSound, forAI } from "@theatre-suite/light-code";
import { describe, expect, it } from "vitest";
import { FLASHES, STAGE } from "./lamps";

/** The most flashes in one second of a lamp: a rise and then a fall of at least three tenths. */
function flashes(code: string): number {
  const c = compile(code, STAGE);
  const frames = Array.from({ length: 40 * 30 }, (_, k) => overlay(c.program, k / 30, pretendSound(k / 30), new Uint8Array(512)));
  let most = 0;
  for (let l = 0; l < 16; l++) {
    const ends: number[] = [];
    let rising = true;
    let edge = 1;
    frames.forEach((u, k) => {
      const v = Math.max(...u.subarray(l * 4, l * 4 + 4)) / 255;
      edge = rising ? Math.min(edge, v) : Math.max(edge, v);
      if (Math.abs(v - edge) < 0.3) return;
      if (!rising) ends.push(k / 30);
      rising = !rising;
      edge = v;
    });
    for (const t of ends) most = Math.max(most, ends.filter((x) => x >= t && x < t + 1).length);
  }
  return most;
}

describe("the lamps of the manual", () => {
  it("move alone only when they do not flash (a few times a second at most, as a flame)", () => {
    const wrong = LIBRARY.filter((f) => f.group !== "math" && !FLASHES.has(f.name)).map((f) => [f.name, flashes(f.examples[0])] as const).filter(([, n]) => n > 4);
    expect(wrong).toEqual([]);
  });

  it("every example shows something on the lights of the page", () => {
    for (const f of LIBRARY)
      for (const code of f.examples) {
        const c = compile(code, STAGE);
        expect(c.messages.filter((m) => m.level === "error"), code).toEqual([]);
        let top = 0;
        for (let t = 0; t < 30; t += 0.1) top = Math.max(top, ...evaluate(c.program, t, pretendSound(t)));
        expect(top, code).toBeGreaterThan(0);
      }
  });

  it("the functions that wait for a click exist", () => {
    for (const name of FLASHES) expect(LIBRARY.some((f) => f.name === name), name).toBe(true);
  });

  it("an artificial intelligence gets every function", () => {
    for (const lang of ["it", "en"] as const) for (const f of LIBRARY) expect(forAI(lang)).toContain(f.name);
  });
});
