import { describe, expect, it } from "vitest";
import { advice, compile, evaluate, forAI, LIBRARY, manual, MESSAGE_CODES, messageText, overlay, parse, pretendSound, rnd, SILENCE, VALUES, type Compiled, type Rig, type RigLight } from "./index";

/** Four PARs with four channels each, on DMX 1–16: the show of the example. */
const par = (k: number, over: Partial<RigLight> = {}): RigLight => ({ id: `l${k}`, number: k, name: `Par ${k}`, channels: ["dimmer", "red", "green", "blue"], address: (k - 1) * 4 + 1, x: (k - 1) / 3, y: 0.5, ...over });
const pars: Rig = { lights: [1, 2, 3, 4].map((k) => par(k)), groups: [{ name: "Front", ids: ["l1", "l2"] }] };
const eight: Rig = { lights: Array.from({ length: 8 }, (_, k) => par(k + 1)), groups: [] };
const one = (over: Partial<RigLight>): Rig => ({ lights: [par(1, over)], groups: [] });

const at = (c: Compiled, t: number, sound = pretendSound(t)) => Array.from(overlay(c.program, t, sound, new Uint8Array(512)));
const errors = (c: Compiled) => c.messages.filter((m) => m.level === "error").map((m) => m.code);
const codes = (c: Compiled) => c.messages.map((m) => m.code);
/** The four channels of light 1 at a moment. */
const first = (code: string, rig: Rig = pars, t = 1) => {
  const c = compile(code, rig);
  expect(errors(c)).toEqual([]);
  return at(c, t).slice(0, rig.lights[0].channels.length);
};

describe("the lines of the request", () => {
  it.each(["light(1,2,3,4)=lightning()", "light(1,2,3,4)=lightning(speed=0.9, color=#fffcf5)", "light(1,2,3,4)=disco(listen)", "dmx(1-16)=rand(speed=0.7)"])("%s", (code) => {
    const c = compile(code, pars);
    expect(errors(c)).toEqual([]);
    expect(c.program.outs).toHaveLength(16);
    const seen = new Set<string>();
    for (let t = 0; t < 30; t += 0.05) seen.add(at(c, t).slice(0, 16).join());
    expect(seen.size).toBeGreaterThan(20);
    expect(c.program.sound).toBe(code.includes("listen"));
  });

  it("lightning is dark most of the time, and white-ish when it strikes", () => {
    const c = compile("light(1,2,3,4)=lightning(color=#fffcf5)", pars);
    const main = Array.from({ length: 6000 }, (_, k) => at(c, k / 100)[0]);
    expect(main.filter((v) => v < 5).length / main.length).toBeGreaterThan(0.6);
    expect(Math.max(...main)).toBeGreaterThan(120);
  });

  it("rand on channels: each one its own", () => {
    const u = at(compile("dmx(1-16)=rand(speed=0.7)", pars), 3).slice(0, 16);
    expect(new Set(u).size).toBeGreaterThan(10);
  });
});

describe("every function", () => {
  it("has examples that work, explained in both languages", () => {
    for (const f of LIBRARY) {
      expect(f.en.length && f.it.length, f.name).toBeTruthy();
      expect(f.examples.length, f.name).toBeGreaterThan(0);
      for (const code of f.examples) {
        const c = compile(code, eight);
        expect(c.messages.filter((m) => m.code !== "strobe"), code).toEqual([]);
        expect(c.program.outs.length, code).toBeGreaterThan(0);
        expect(advice(c).map((m) => m.code), code).toEqual([]);
        const v = evaluate(c.program, 12.34, pretendSound(12.34));
        expect([...v].every(Number.isFinite), code).toBe(true);
      }
    }
  });

  it("names are written once, and never hide a value", () => {
    const names = LIBRARY.flatMap((f) => [f.name, ...(f.aliases ?? [])]);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n in VALUES, n).toBe(false);
  });

  it("works alone, without brackets, and with every parameter by name", () => {
    for (const f of LIBRARY) {
      if (f.group === "math") continue;
      expect(errors(compile(`all = ${f.name}`, pars)), f.name).toEqual([]);
      const given = f.params.map((p) => `${p.name}=${p.type === "flag" ? "yes" : (p.def ?? (p.type === "color" ? "red" : p.type === "colors" ? "[red, blue]" : "3"))}`);
      expect(errors(compile(`all = ${f.name}(${given.join(", ")})`, pars)), f.name).toEqual([]);
    }
  });

  it("stays light enough for a whole rig", () => {
    const rig: Rig = { lights: Array.from({ length: 60 }, (_, k) => par(k + 1)), groups: [] };
    for (const f of LIBRARY) {
      const c = compile(`all = ${f.name}(${f.group === "math" ? "1" : ""})`, rig);
      expect(codes(c), f.name).not.toContain("tooHeavy");
      expect(c.program.nodes.length, f.name).toBeLessThan(25_000);
    }
  });
});

describe("lights and colours", () => {
  it("a colour: Main for how bright, the rest for the colour", () => {
    expect(first("light(1) = #800000")).toEqual([128, 255, 0, 0]);
    expect(first("light(1) = red * 50%")).toEqual([128, 255, 0, 0]);
  });
  it("white channel, amber, no Main, no colour at all", () => {
    expect(first("light(1) = white", one({ channels: ["dimmer", "red", "green", "blue", "white"] }))).toEqual([255, 0, 0, 0, 255]);
    expect(first("light(1) = #ff8040", one({ channels: ["red", "green", "blue"] }))).toEqual([255, 128, 64]);
    expect(first("light(1) = #804020", one({ channels: ["dimmer"] }))).toEqual([128]);
    expect(first("light(1) = 60%", one({ channels: ["dimmer"], onOff: true }))).toEqual([255]);
  });
  it("a number: only how bright, the colour stays on the faders (white without one)", () => {
    expect(first("light(1) = 50%", one({ base: [0, 200, 10, 0] }))[0]).toBe(128);
    expect(compile("light(1) = 50%", one({ base: [0, 200, 10, 0] })).program.outs).toHaveLength(1);
    expect(first("light(1) = 50%", one({ base: [0, 0, 0, 0] }))).toEqual([128, 255, 255, 255]);
    expect(first("light(1) = 50%", one({ channels: ["red", "green"], base: [200, 100] }))).toEqual([128, 64]);
  });
  it("a line for the colour and one for the brightness work together, in any order", () => {
    expect(first("light(1) = 50%\nlight(1).color = blue")).toEqual([128, 0, 0, 255]);
    expect(first("light(1).color = blue\nlight(1) = 50%")).toEqual([128, 0, 0, 255]);
  });
  it("the last line wins", () => expect(first("light(1-4) = red\nlight(1) = blue")).toEqual([255, 0, 0, 255]));
  it("parts, with pan in two channels", () => {
    expect(first("light(1).pan = 0.5", one({ channels: ["pan", "panFine", "dimmer"] })).slice(0, 2)).toEqual([128, 0]);
    expect(codes(compile("light(1).pan = 0.5", pars))).toEqual(["noPart"]);
  });
  it("the group keeps its hand on the brightness", () => expect(first("light(1) = red", one({ factor: 0.5 }))).toEqual([128, 255, 0, 0]));
  it("channels of a light take a colour as the light does", () => {
    expect(first("dmx(1-4) = #800000")).toEqual([128, 255, 0, 0]);
    expect(compile("dmx(1) = #800000", pars).program.outs.map((o) => o.ch)).toEqual([0]);
  });
  it("says which channels follow the code", () => expect([...compile("light(1).color = red", pars).controlled.get("l1")!].sort()).toEqual([1, 2, 3]));
  it("fader is the light as it is", () => expect(first("light(1) = fader * 50%", one({ base: [255, 255, 0, 0] }))).toEqual([128, 255, 0, 0]));
});

describe("which lights", () => {
  const lit = (code: string, rig = pars) => [...compile(code, rig).controlled.keys()].map((k) => k.slice(1)).sort().join();
  it("numbers, ranges, names, groups, all", () => {
    expect(lit("light(1,3) = 1")).toBe("1,3");
    expect(lit("lights(1-3) = 1")).toBe("1,2,3");
    expect(lit('light("par 2") = 1')).toBe("2");
    expect(lit("group(Front) = 1")).toBe("1,2");
    expect(lit("all = 1")).toBe("1,2,3,4");
    expect(lit('light(4), group("front") = 1')).toBe("1,2,4");
  });
  it("a light whose name is the number", () => {
    const rig: Rig = { lights: [par(10, { name: "1" }), par(11, { name: "2" })], groups: [] };
    expect(lit("light(1,2) = 1", rig)).toBe("10,11");
  });
  it("a light that is not there is a warning: the others work", () => {
    const c = compile("light(1, 9) = 1", pars);
    expect(c.messages).toMatchObject([{ code: "noLightNumber", level: "warning", params: { n: 9 } }]);
    expect(c.controlled.size).toBe(1);
    expect(codes(compile('light("Per 2") = 1', pars))).toEqual(["noLightNear"]);
    expect(codes(compile("light(1-40) = 1", pars))).toEqual([]);
  });
  it("the order is the one written", () => {
    const a = at(compile("light(1-4) = pos", pars), 0);
    const b = at(compile("light(4-1) = pos", pars), 0);
    expect([a[0], a[12], b[0], b[12]]).toEqual([0, 255, 255, 0]);
  });
});

describe("one's own names and functions", () => {
  it("values and functions", () => {
    expect(first("night = #000080\nlight(1) = night")).toEqual([128, 0, 0, 255]);
    expect(first("half(x) = x / 2\nlight(1).level = half(half(1))")[0]).toBe(64);
    expect(first("f(a, b=0.5) = a * b\nlight(1).level = f(b=1, a=1)")[0]).toBe(255);
  });
  it("written after, or never used", () => {
    expect(first("light(1) = night\nnight = #000080")).toEqual([128, 0, 0, 255]);
    expect(codes(compile("a = bleu\nlight(1) = 1", pars))).toEqual(["unknownNear"]);
  });
  it("a name that goes round in circles", () => expect(codes(compile("a = b\nb = a\nlight(1) = a", pars))).toContain("itself"));
  it("reserved words", () => expect(codes(compile("fire = red", pars))).toEqual(["reserved"]));
  it("two of the same function are not the same fire", () => {
    const u = at(compile("light(1) = fire()\nlight(2) = fire()", { ...pars, lights: pars.lights }), 5);
    expect(u.slice(0, 4)).not.toEqual(u.slice(4, 8));
  });
});

describe("mistakes", () => {
  const code = (s: string) => codes(compile(s, pars));
  it("said in plain words, with the line", () => {
    expect(code("light(1) = blablabla()")).toEqual(["unknown"]);
    expect(compile("light(1) = fuoco()", pars).messages[0].params).toEqual({ name: "fuoco()", near: "fire()" });
    expect(code("light(1) = fier()")).toEqual(["unknownNear"]);
    expect(code("light(1) = fire(sped=2)")).toEqual(["noParam"]);
    expect(code("light(1) = fire(speed=2, 0.5)")).toEqual(["nameArgs"]);
    expect(code("light(1) = fire(")).toEqual(["missingClose"]);
    expect(code("light(1) fire()")).toEqual(["noEquals"]);
    expect(code("light() = 1")).toEqual(["emptyTarget"]);
    expect(code("dmx(600) = 1")).toEqual(["dmxRange"]);
    expect(code("light(1) = [red, blue]")).toEqual(["listLight"]);
    expect(code("light(1) = sin(red)")).toEqual(["wantNumber"]);
    expect(code("light(1).pippo = 1")).toEqual(["unknownPart"]);
    expect(compile("light(1) = red\n\nlight(2) = xyzzy", pars).messages[0].line).toBe(3);
  });
  it("a line with a mistake does nothing, the others work", () => {
    const c = compile("light(1) = red\nlight(2) = blurp()", pars);
    expect(c.controlled.size).toBe(1);
  });
  it("never throws, whatever is written", () => {
    const bits = ["light", "(", ")", "1", "-", ",", "=", "fire", "#ff", "\"", "t", "+", "\n", "[", "]", ".", "2s", "dmx", "sin", "//", "x", "if", "all", "==", "%"];
    let seed = 1;
    for (let k = 0; k < 3000; k++) {
      const text = Array.from({ length: 1 + (k % 14) }, () => bits[Math.floor(rnd(9, seed++) * bits.length)]).join(k % 2 ? " " : "");
      const c = compile(text, pars);
      for (const m of c.messages) expect(MESSAGE_CODES, text).toContain(m.code);
      at(c, 1);
    }
  });
  it("every message has its words in both languages, with nothing left to fill in", () => {
    for (const lang of ["en", "it"] as const) for (const c of MESSAGE_CODES) expect(messageText({ code: c, params: { name: "a", near: "b", text: "c", n: 1, param: "d", part: "e", list: "f", light: "g" } }, lang)).not.toMatch(/[{}]/);
  });
  it("too much is refused", () => expect(code(`f(x) = sin(x * t) + cos(x + t * 1.1)\ng(x) = ${Array.from({ length: 300 }, (_, k) => `f(x * ${k}.57)`).join(" + ")}\nh(x) = ${Array.from({ length: 60 }, (_, k) => `g(x * ${k}.3)`).join(" + ")}\nlight(1) = h(i)`)).toContain("tooHeavy"));
});

describe("advice", () => {
  const say = (s: string) => advice(compile(s, pars)).map((m) => m.code);
  it("dark, or below zero", () => {
    expect(say("light(1) = 0")).toEqual(["alwaysDark"]);
    expect(say("light(1) = sin(t)")).toEqual(["belowZero"]);
    expect(say("light(1) = 0.5 + 0.5 * sin(t)")).toEqual([]);
    expect(codes(compile("light(1) = sin(3)", pars))).toEqual(["stillWave"]);
  });
});

describe("what programs that write text add", () => {
  it("fences, curly quotes, comments, empty lines", () => {
    const c = compile("```\n// The kitchen\nlight(“Par 1”) = candle()  // small\n\n# a title\nLIGHT(2) = Fire(Speed=0.5)\n```", pars);
    expect(c.messages).toEqual([]);
    expect(c.controlled.size).toBe(2);
  });
  it("a long line can go on while a bracket is open", () => expect(parse("light(1) = max(\n  0.2,\n  wave(4s)\n)").problems).toEqual([]));
});

it("silence is dark for what listens", () => expect(at(compile("light(1-4) = disco(listen)", pars), 3, SILENCE)[0]).toBe(0));

describe("the manual", () => {
  const blocks = (md: string) => [...md.matchAll(/```\n([\s\S]*?)```/g)].map((m) => m[1]);
  it.each(["en", "it"] as const)("every piece of code in it works (%s)", (lang) => {
    const all = blocks(manual(lang));
    expect(all.length).toBeGreaterThan(LIBRARY.length);
    for (const code of all) expect(compile(code, eight).messages.filter((m) => m.code !== "strobe"), code).toEqual([]);
  });
  it("tells an artificial intelligence the lights of the show", () => {
    const text = forAI("it", pars);
    expect(text).toContain('light(2) "Par 2": fa i colori; dmx(5-8): dimmer, red, green, blue');
    expect(text).toContain('group("Front"): 1, 2');
    for (const f of LIBRARY) expect(text).toContain(`${f.name}(`);
  });
});
