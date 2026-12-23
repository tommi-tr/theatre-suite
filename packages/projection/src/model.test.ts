import { describe, expect, it } from "vitest";
import { colorFilter, temperatureGains } from "./color";
import { cornerMatrix, cropBox, isConvex, isSquare, project, SQUARE } from "./geometry";
import { neededFiles, readLibrary, usedParts } from "./library";
import { ParseError, parseShow, parseShowText, serializeShow } from "./parse";
import { sampleShow } from "./sample";
import { splitText, textName } from "./text";
import { flatten } from "./playback";
import { newStep } from "./defaults";
import { matchPages, slideStep, updateSlides, type FreshSlide } from "./slides";
import { composeAt } from "./playback";
import type { Output, Step } from "./types";

describe("file", () => {
  it("opens what the launcher creates", () => {
    const s = parseShow({ format: "theatre.video", formatVersion: 1, id: "x", title: "Amleto" });
    expect(s.title).toBe("Amleto");
    expect(s.outputs).toHaveLength(1);
    expect(s.textStyles.map((t) => t.id)).toEqual(["title", "surtitle"]);
  });

  it("goes to the file and back, keeping what it does not know", () => {
    const raw = JSON.parse(serializeShow(sampleShow(), "0.2.0"));
    raw.future = { a: 1 };
    raw.entries[0].mood = "blue";
    raw.entries[4].steps[0].look.tilt = 3;
    raw.outputs[0].lens = "wide";
    const again = JSON.parse(serializeShow(parseShow(raw), "0.2.0"));
    expect(again).toEqual(raw);
  });

  it("refuses other files with a reason", () => {
    const code = (v: unknown) => {
      try {
        parseShow(v);
      } catch (e) {
        return (e as ParseError).code;
      }
    };
    expect(code({ format: "theatre.cue", formatVersion: 1 })).toBe("not-show");
    expect(code({ format: "theatre.video", formatVersion: 2 })).toBe("newer");
    expect(code([1])).toBe("not-show");
    expect(() => parseShowText("{")).toThrow("damaged");
  });

  it("repairs values out of range and repeated ids", () => {
    const s = parseShow({
      format: "theatre.video",
      formatVersion: 1,
      entries: [
        { kind: "image", id: "a", look: { scale: 900, crop: { left: 0.9, right: 0.9 } }, outputs: [] },
        { kind: "image", id: "a" },
        { kind: "hologram", id: "h" },
        { kind: "video", id: "v", play: { in: 5, out: 3, speed: 99 } },
        null,
      ],
      outputs: [{ id: "bad id" }, { id: "ok", rotation: 45 }, { id: "ok" }],
    });
    const steps = flatten(s).map((f) => f.step);
    expect(steps).toHaveLength(3);
    expect(steps[0]!.look.scale).toBe(20);
    expect(steps[0]!.look.crop.right).toBeCloseTo(0.05);
    expect(steps[0]!.outputs).toBeNull();
    expect(steps[1]!.id).not.toBe("a");
    expect(steps[2]!.play).toMatchObject({ in: 5, out: null, speed: 4 });
    expect(s.outputs.map((o) => [o.id, o.rotation])).toEqual([["ok", 0]]);
  });
});

describe("library", () => {
  it("lists the steps for another app", () => {
    const lib = readLibrary(JSON.parse(serializeShow(sampleShow(), "0.2.0")));
    expect(lib.items.map((i) => i.id)).toEqual(["a", "v", "t1", "t2", "g1", "g2", "g3", "p1", "p2", "z"]);
    expect(lib.items[1]).toMatchObject({ kind: "video", duration: 10, group: null });
    expect(lib.items[4]!.group).toEqual({ id: "loop", name: "Giro", index: 0, count: 3, auto: 5, loop: true });
    expect(lib.items[0]!.thumb).toBe("images/a.png");
  });

  it("knows the files and the parts a show needs", () => {
    const s = sampleShow();
    s.entries.push(newStep("live", "P", { live: { path: "x.pptx" } }), { ...(s.entries[1] as Step), id: "again" });
    expect(neededFiles(s)).toEqual([
      { path: "video/v.mp4", kind: "video", steps: ["v", "again"] },
      { path: "x.pptx", kind: "live", steps: [expect.any(String)] },
    ]);
    expect(usedParts(s).has("images/g2.png")).toBe(true);
  });
});

describe("picture", () => {
  it("colour as a CSS filter", () => {
    expect(colorFilter({ brightness: 0, contrast: 0, temperature: 0, saturation: 0 }, "x")).toBeUndefined();
    expect(colorFilter({ brightness: 20, contrast: -10, temperature: 5, saturation: -100 }, "x")).toBe("brightness(1.200) contrast(0.900) saturate(0.000) url(#x)");
    expect(temperatureGains(100)).toEqual({ r: 1.22, b: 0.72 });
  });

  it("corner correction sends the corners where they are dragged", () => {
    const q: Output["corners"] = [
      [0.1, 0.05],
      [0.95, 0],
      [0.9, 0.9],
      [0, 1],
    ];
    SQUARE.forEach((p, i) => {
      const [x, y] = project(q, p);
      expect(x).toBeCloseTo(q[i]![0]);
      expect(y).toBeCloseTo(q[i]![1]);
    });
    expect(isConvex(q)).toBe(true);
    expect(isConvex([[0, 0], [1, 0], [0.1, 0.1], [0, 1]])).toBe(false);
    expect(isSquare(SQUARE)).toBe(true);
    // The matrix does the same in pixels.
    const m = cornerMatrix(q, 1600, 900).slice(9, -1).split(",").map(Number);
    const at = (x: number, y: number) => {
      const w = m[3]! * x + m[7]! * y + m[15]!;
      return [(m[0]! * x + m[4]! * y + m[12]!) / w, (m[1]! * x + m[5]! * y + m[13]!) / w];
    };
    expect(at(1600, 900)[0]).toBeCloseTo(0.9 * 1600, 2);
    expect(at(1600, 900)[1]).toBeCloseTo(0.9 * 900, 2);
    expect(at(1600, 0)[0]).toBeCloseTo(0.95 * 1600, 2);
  });

  it("crop changes the proportions", () => {
    const b = cropBox({ crop: { left: 0.25, right: 0.25, top: 0, bottom: 0 } }, 1600, 900);
    expect(b.aspect).toBeCloseTo(800 / 900);
    expect(b.w).toBe(2);
    expect(b.left).toBe(-0.5);
  });
});

describe("text", () => {
  it("a line or a block per step", () => {
    const t = "Prima riga\r\n\r\nSeconda\nancora  \n\n\nTerza";
    expect(splitText(t, "line")).toEqual(["Prima riga", "Seconda", "ancora", "Terza"]);
    expect(splitText(t, "block")).toEqual(["Prima riga", "Seconda\nancora", "Terza"]);
    expect(textName("a  b\nc")).toBe("a b c");
    expect(textName("x".repeat(80), 10)).toHaveLength(10);
  });
});

describe("slides", () => {
  const f = (id: number, number: number, title: string, x: Partial<FreshSlide> = {}): FreshSlide => ({ id, number, title, notes: "", hidden: false, advanceAfter: null, image: { part: `images/${title}.png`, width: 1920, height: 1080 }, thumb: `thumbs/${title}.jpg`, ...x });

  it("become steps with title, notes, hidden and timing", () => {
    const s = slideStep(f(256, 3, "", { notes: "n", hidden: true, advanceAfter: 4 }), "Slide");
    expect(s).toMatchObject({ kind: "image", name: "Slide 3", notes: "n", skip: true, follow: { when: "after", seconds: 4 } });
  });

  it("are matched by id when the presentation changes", () => {
    const old = [f(1, 1, "A"), f(2, 2, "B"), f(3, 3, "C")].map((s) => slideStep(s, "Slide"));
    old[1] = { ...old[1]!, name: "Mia", notes: "mie note", look: { ...old[1]!.look, scale: 2 }, skip: true };
    old.splice(2, 0, newStep("text", "in mezzo", { id: "extra" }));
    const u = updateSlides(old, [f(2, 1, "B2", { notes: "nuove" }), f(9, 2, "N"), f(1, 3, "A2")], "Slide");
    expect(u.steps.map((s) => s.name)).toEqual(["Mia", "in mezzo", "N", "A2"]);
    expect([u.added, u.removed, u.changed]).toEqual([1, 1, 2]);
    expect(u.steps[0]).toMatchObject({ id: old[1]!.id, notes: "mie note", skip: true, look: { scale: 2 }, image: { part: "images/B2.png" }, slide: { number: 1 } });
  });

  it("pages of a renderer that leaves out the hidden ones", () => {
    const s = [f(1, 1, "A"), f(2, 2, "B", { hidden: true }), f(3, 3, "C")];
    expect(matchPages(s, 3)).toBe(s);
    expect(matchPages(s, 2)!.map((x) => x.id)).toEqual([1, 3]);
    expect(matchPages(s, 5)).toBeNull();
  });
});

describe("preview of a step", () => {
  it("shows it over what is there when it comes in", () => {
    const s = composeAt(sampleShow(), "t2", 5);
    expect(s.outputs.main!.background!.step).toBe("v");
    expect(s.outputs.main!.titles!.step).toBe("t2");
    expect(s.paused).toBe(5);
  });
});
