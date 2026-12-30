import { describe, expect, it } from "vitest";
import { insertEffect, insertExample, type Insert } from "./insert";

/** `|` = the cursor, before and after. */
const after = (s: string, f: (source: string, cursor: number) => Insert) => {
  const cursor = s.indexOf("|");
  const source = s.replace("|", "");
  const r = f(source, cursor);
  const out = source.slice(0, r.from) + r.text + source.slice(r.to);
  const at = r.from + r.text.length - r.back;
  return `${out.slice(0, at)}|${out.slice(at)}`;
};
const effect = (s: string, call = "fire()", lights: string | null = null) => after(s, (a, b) => insertEffect(a, b, call, lights));
const example = (s: string, x: string, lights: string | null = null) => after(s, (a, b) => insertExample(a, b, x, lights));

describe("an effect chosen from the list", () => {
  it("starts a line for the lights chosen, or for all", () => {
    expect(effect("|", "fire()", "light(1-4)")).toBe("light(1-4) = fire(|)");
    expect(effect("|")).toBe("all = fire(|)");
  });
  it("completes a line that waits for it", () => {
    expect(effect("light(3) = |", "tv()", "light(3)")).toBe("light(3) = tv(|)");
  });
  it("takes the place of another one, for the same lights", () => {
    expect(effect("light(3) = lightning(speed=2, color=rgb(1, 1, 1))|", "tv()", "light(3)")).toBe("light(3) = tv(|)");
    expect(effect("light(3) = fi|re()", "tv()")).toBe("light(3) = tv(|)");
  });
  it("is a new line for other lights, and after a formula", () => {
    expect(effect("light(3) = fire()|", "tv()", "light(1, 2)")).toBe("light(3) = fire()\nlight(1, 2) = tv(|)");
    expect(effect("light(3) = fire() + candle()|", "tv()", "light(3)")).toBe("light(3) = fire() + candle()\nlight(3) = tv(|)");
  });
  it("goes in the formula being written", () => {
    expect(effect("light(3) = fire() + |", "tv()", "light(3)")).toBe("light(3) = fire() + tv(|)");
  });
});

describe("an example", () => {
  it("goes to the lights chosen", () => {
    expect(example("light(2) = fire()|", "light(1-4) = lightning(speed=2)", "light(2)")).toBe("light(2) = lightning(speed=2)|");
    expect(example("light(2) = fire() * 2|", "light(1-4) = red * wave()", "light(2)")).toBe("light(2) = fire() * 2\nlight(2) = red * wave()|");
  });
  it("longer than a line is written below", () => {
    expect(example("a = 1|", "x = red\nlight(1) = x")).toBe("a = 1\nx = red\nlight(1) = x|");
  });
});
