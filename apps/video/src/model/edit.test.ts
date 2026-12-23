import { describe, expect, it } from "vitest";
import { isGroup, newGroup, newShow, newStep, type Show, type Step } from "@theatre-suite/projection";
import { duplicate, group, insert, move, neighbour, outsideFiles, patchSteps, placeAfter, remove, removeOutput, renameFiles, ungroup } from "./edit";

const st = (id: string): Step => newStep("color", id, { id });
const make = (): Show => ({ ...newShow("x"), entries: [st("a"), newGroup("G", [st("g1"), st("g2")], { id: "G" }), st("b"), newGroup("P", [st("p1")], { id: "P", source: { type: "pptx", path: "x.pptx", sha256: "" } }), st("c")] });
const shape = (s: Show) => s.entries.map((e) => (isGroup(e) ? `${e.id}(${e.steps.map((x) => x.id).join(" ")})` : e.id)).join(" ");

describe("list of steps", () => {
  it("moves up, down, into and out of a group", () => {
    const s = make();
    expect(shape(move(s, ["a"], { group: null, index: 3 }))).toBe("G(g1 g2) b a P(p1) c");
    expect(shape(move(s, ["c", "b"], { group: null, index: 0 }))).toBe("b c a G(g1 g2) P(p1)");
    expect(shape(move(s, ["a", "c"], { group: "G", index: 1 }))).toBe("G(g1 a c g2) b P(p1)");
    expect(shape(move(s, ["g1"], { group: "G", index: 2 }))).toBe("a G(g2 g1) b P(p1) c");
    expect(shape(move(s, ["g1"], { group: null, index: 0 }))).toBe("g1 a G(g2) b P(p1) c");
    expect(shape(move(s, ["G"], { group: null, index: 5 }))).toBe("a b P(p1) c G(g1 g2)");
    expect(shape(move(s, ["G"], { group: "G", index: 0 }))).toBe(shape(s));
  });

  it("a group emptied by a move goes away without losing the place", () => {
    expect(shape(move(make(), ["p1"], { group: null, index: 5 }))).toBe("a G(g1 g2) b c p1");
    expect(shape(move(make(), ["g1", "g2"], { group: null, index: 3 }))).toBe("a b g1 g2 P(p1) c");
    expect(shape(move(make(), ["p1"], { group: "P", index: 0 }))).toBe(shape(make()));
  });

  it("puts new steps after the selected one, never inside a presentation", () => {
    const s = make();
    expect(placeAfter(s, "g1", false)).toEqual({ group: "G", index: 1 });
    expect(placeAfter(s, "G", false)).toEqual({ group: "G", index: 2 });
    expect(placeAfter(s, "g1", true)).toEqual({ group: null, index: 2 });
    expect(placeAfter(s, "p1", false)).toEqual({ group: null, index: 4 });
    expect(placeAfter(s, null, false)).toEqual({ group: null, index: 5 });
    expect(shape(insert(s, [st("n")], { group: "G", index: 1 }))).toBe("a G(g1 n g2) b P(p1) c");
  });

  it("removes and chooses what is selected next", () => {
    const s = make();
    expect(shape(remove(s, ["g1", "g2", "c"]))).toBe("a b P(p1)");
    expect(neighbour(s, ["a"], [])).toBe("G");
    expect(neighbour(s, ["c"], [])).toBe("p1");
    expect(neighbour(s, ["c"], ["P"])).toBe("P");
    expect(neighbour({ ...s, entries: [st("a")] }, ["a"], [])).toBeNull();
  });

  it("groups, ungroups and duplicates", () => {
    const g = group(make(), ["b", "a", "g2"], "N")!;
    expect(shape(g.show).replace(g.id, "N")).toBe("N(a g2 b) G(g1) P(p1) c");
    expect(shape(ungroup(make(), "G"))).toBe("a g1 g2 b P(p1) c");
    const d = duplicate(make(), ["a", "g2", "P"]);
    expect(d.ids).toHaveLength(3);
    expect(d.show.entries).toHaveLength(7);
    expect(new Set(d.ids).size).toBe(3);
  });

  it("a change to a group reaches all its steps", () => {
    const s = patchSteps(make(), ["G"], (x) => ({ ...x, skip: true }));
    expect(s.entries.flatMap((e) => (isGroup(e) ? e.steps : [e])).filter((x) => x.skip).map((x) => x.id)).toEqual(["g1", "g2"]);
  });
});

describe("screens", () => {
  it("a deleted screen leaves no step without a screen", () => {
    const s: Show = { ...newShow("x"), entries: [{ ...st("a"), outputs: ["two"] }, newGroup("G", [{ ...st("b"), outputs: ["main", "two"] }], { id: "G" })] };
    const out = removeOutput(s, "two");
    expect((out.entries[0] as Step).outputs).toBeNull();
    const g = out.entries[1]!;
    expect(isGroup(g) && g.steps[0]!.outputs).toEqual(["main"]);
  });
});

describe("saved in another folder", () => {
  it("finds and renames the files outside the show", () => {
    const v = newStep("video", "v", { id: "v", video: { path: "video/a.mp4", sha256: "", duration: 1, width: 1, height: 1 } });
    const s: Show = { ...make(), entries: [...make().entries, v] };
    expect(outsideFiles(s)).toEqual({ videos: ["video/a.mp4"], originals: ["x.pptx"] });
    expect(outsideFiles(renameFiles(s, new Map([["video/a.mp4", "video/a (2).mp4"], ["x.pptx", "../x.pptx"]])))).toEqual({ videos: ["video/a (2).mp4"], originals: ["../x.pptx"] });
  });
});
