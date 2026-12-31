import { describe, expect, it } from "vitest";
import { cleanPaste, helpAt, highlight, writeHint, writeNumbers } from "./editor";
import { LIBRARY } from "./library";

/** `|` = the cursor. */
const at = (s: string, known = {}) => helpAt(s.replace("|", ""), s.indexOf("|"), known);
const labels = (s: string, known = {}) => at(s, known).hints.map((h) => h.label);

describe("colours of the words", () => {
  it("a characteristic with the name of a colour is not a colour", () => {
    expect(highlight("light(1) = semaphore(red=4s)").find((p) => p.text === "red")).toEqual({ text: "red", ink: "name" });
  });

  it("give the source back as it was", () => {
    const sources = [...LIBRARY.flatMap((f) => f.examples), "light(1) = “red” ×  2 // nota è\n\n  è§ = ", ""];
    for (const s of sources) expect(highlight(s).map((p) => p.text).join("")).toBe(s);
  });
  it("tell what a word is", () => {
    const ink = Object.fromEntries(highlight("light(1) = FIRE(color=red) * t // x").map((p) => [p.text, p.ink]));
    expect(ink).toMatchObject({ light: "light", FIRE: "function", red: "color", "1": "number", t: "value", "// x": "note" });
    expect(highlight("a = #ff8000").at(-1)?.sample).toBe("#ff8000");
  });
});

describe("what can come next", () => {
  it("on the left, lights", () => {
    expect(labels("|", { lights: "1-4", groups: ["Front"] })).toEqual(["light(1-4)", "light(…)", 'group("Front")', "all", "dmx(…)"]);
    expect(labels("light(1) = fire()\n|")).toContain("all");
    expect(labels("light(1)|")).toEqual([" = "]);
    expect(labels("light(|")).toEqual([]);
  });
  it("on the right, functions, own names and colours", () => {
    expect(labels("light(1) = fi|")[0]).toBe("fire");
    expect(labels("light(1) = |")).toContain("red");
    expect(labels("night = blue\nlight(1) = ni|")).toContain("night");
  });
  it("in the brackets, the characteristics not written yet", () => {
    const h = at("light(1) = lightning(speed=0.9, |");
    expect(h.fn?.name).toBe("lightning");
    expect(h.hints.map((x) => x.label)).toContain("color=");
    expect(h.hints.map((x) => x.label)).not.toContain("speed=");
    expect(labels("light(1) = disco(li|")[0]).toBe("listen");
    expect(at("light(1) = lightning(color=|").param?.name).toBe("color");
    expect(labels("light(1) = lightning(color=|")).toContain("red");
    expect(labels("light(1) = lightning(speed=|")).toEqual([]);
  });
  it("after something finished, only a sign", () => {
    expect(labels("light(1) = fire()|")).toEqual(["+", "*"]);
    expect(labels("light(1) = fire(speed=2|")).toEqual([]);
    expect(labels("light(1) = fire() + |")).toContain("red");
  });
  it("nothing in a note", () => {
    expect(labels("light(1) = red // fi|")).toEqual([]);
  });
  it("is written in its place, with the cursor in the brackets", () => {
    const s = "light(1) = fi * 2";
    const h = helpAt(s, 13);
    expect(writeHint(s, h, h.hints[0])).toEqual({ source: "light(1) = fire() * 2", cursor: 16 });
    const c = "light(1) = fi(speed=2)";
    const k = helpAt(c, 13);
    expect(writeHint(c, k, k.hints[0]).source).toBe("light(1) = fire(speed=2)");
  });
});

describe("the controller", () => {
  it("its buttons, sticks and triggers are suggested where they go", () => {
    expect(labels("light(1) = strike(ci|")).toContain("circle");
    expect(labels("light(1) = trigger(|").filter((x) => /^[lr]2$/.test(x))).toEqual(["l2", "r2"]);
    expect(labels("light(1) = knob(|")).toEqual(expect.arrayContaining(["left", "right", "min="]));
    expect(labels("light(1) = knob(left, |")).not.toContain("right");
    expect(labels("light(1) = hold(button=|").slice(0, 2)).toEqual(["cross", "circle"]);
    expect(highlight("light(1) = strike(circle)").find((x) => x.text === "circle")?.ink).toBe("value");
  });
});

describe("pasting", () => {
  it("takes the code out of an answer", () => {
    expect(cleanPaste("Ecco:\n```\nlight(1) = fire()\n```\nProvalo!")).toBe("light(1) = fire()");
    expect(cleanPaste("```text\r\na = 1\r\nlight(1) = a\r\n```")).toBe("a = 1\nlight(1) = a");
    expect(cleanPaste("light(1) = red")).toBe("light(1) = red");
  });
  it("writes the numbers of the lights briefly", () => {
    expect(writeNumbers([3, 1, 2, 7, 5, 6, 10, 12])).toBe("1-3, 5-7, 10, 12");
    expect(writeNumbers([1, 2])).toBe("1, 2");
  });
});
