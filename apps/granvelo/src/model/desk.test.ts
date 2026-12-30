import { describe, expect, it } from "vitest";
import { addGroup, applyColor, applySavedColour, byNumber, copyTargets, copyValues, trialUniverse, removeColour, saveColour, deskUniverse, emptyValues, fadingValues, hasColorPicker, intensityOf, memoryNumberFree, pickerColor, reconcileValues, removeGroup, renameMemory, setGroupLights, saveMemoryValues, saveNewMemory, setGroupLevel, setMemoryNumber, shownUniverse, valuesDiffer, matchingChannel, withChannel, withIntensity, withLinkedChannel } from "./desk";
import { captureState, setMemoryBinding } from "./memories";
import { docWith, light } from "./testkit";
import type { GranveloDoc, Memory } from "./types";

const mem = (doc: GranveloDoc, id: string, number: number, values: Record<string, number[]>): Memory => ({
  id,
  number,
  label: id,
  note: "",
  state: captureState(doc, values, doc.settings.memoryBinding),
  scenery: [{ sceneryId: "s", position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }],
  transition: { fadeIn: 1, fadeOut: 1, delay: 0, autoFollow: false, moveInDark: false },
});

const base = () => docWith([light("a1", "pc", 1), light("b2", "parRgb", 5), light("c3", "pc", null)]);

describe("desk values", () => {
  it("starts at zero and keeps values by light id when the patch changes", () => {
    const doc = base();
    const v = withChannel(emptyValues(doc), doc.fixtures[0], 0, 200);
    expect(v.a1).toEqual([200]);
    const moved = { ...doc, fixtures: doc.fixtures.map((f) => (f.id === "a1" ? { ...f, address: 40 } : f)).filter((f) => f.id !== "c3") };
    const r = reconcileValues(moved, v);
    expect(r.a1).toEqual([200]);
    expect(r.c3).toBeUndefined();
    expect(deskUniverse(moved, r)[39]).toBe(200);
    expect(reconcileValues(moved, r)).toBe(r);
  });

  it("applies the groups but not the Grand Master in deskUniverse", () => {
    const doc = base();
    const g = addGroup(doc, "Front", ["a1"]);
    const half = setGroupLevel(g.doc, g.id, 128);
    const v = withChannel(emptyValues(half), half.fixtures[0], 0, 200);
    expect(deskUniverse(half, v)[0]).toBe(100);
    expect(shownUniverse(half, v, 128)[0]).toBe(50);
  });

  it("compares with a memory, ignoring unused lights and unaddressed lights (address binding)", () => {
    const doc = setMemoryBinding(base(), "address");
    const m = mem(doc, "m1", 1, { a1: [100], b2: [1, 2, 3], c3: [0] });
    const d = { ...doc, memories: [m] };
    const same = { a1: [100], b2: [1, 2, 3], c3: [77] };
    expect(valuesDiffer(d, same, m)).toBe(false);
    expect(valuesDiffer(d, { ...same, a1: [101] }, m)).toBe(true);
    expect(valuesDiffer({ ...d, fixtures: d.fixtures.map((f) => (f.id === "a1" ? { ...f, unused: true } : f)) }, { ...same, a1: [5] }, m)).toBe(false);
  });
});

describe("intensity and colour", () => {
  it("one intensity per light", () => {
    const rgb = light("p1", "parRgb", 1);
    expect(intensityOf(rgb, [255, 128, 0])).toBe(255);
    expect(withIntensity(rgb, [200, 100, 0], 100)).toEqual([100, 50, 0]);
    expect(withIntensity(rgb, [0, 0, 0], 90)).toEqual([90, 90, 90]);
    const pc = light("a1", "pc", 1);
    expect(withIntensity(pc, [10], 99)).toEqual([99]);
  });

  it("the picker sets R, G, B only on lights that have them", () => {
    const doc = base();
    expect(hasColorPicker(doc.fixtures[1])).toBe(true);
    expect(hasColorPicker(doc.fixtures[0])).toBe(false);
    const v = applyColor(doc, emptyValues(doc), ["a1", "b2"], "#FF8000");
    expect(v.b2).toEqual([255, 128, 0]);
    expect(v.a1).toEqual([0]);
    expect(pickerColor(doc.fixtures[1], v.b2)).toBe("#FF8000");
  });
});

describe("groups and memories", () => {
  it("adds, renames and removes a group", () => {
    const doc = base();
    const { doc: d, id } = addGroup(doc, " Fondale ", ["a1", "zzz", "a1"]);
    expect(d.groups[0]).toMatchObject({ name: "Fondale", fixtureIds: ["a1"], level: 255 });
    expect(removeGroup(d, id).groups).toHaveLength(0);
  });

  it("puts lights in a group and takes them out, in the order of the show", () => {
    const { doc: d, id } = addGroup(base(), "G", ["c3"]);
    const d2 = setGroupLights(d, id, ["a1", "zzz"], true);
    expect(d2.groups[0].fixtureIds).toEqual(["a1", "c3"]);
    expect(setGroupLights(d2, id, ["c3"], false).groups[0].fixtureIds).toEqual(["a1"]);
    expect(setGroupLights(d2, id, ["a1"], true)).toBe(d2);
  });

  it("saves over a memory keeping its scenery, label and transition", () => {
    const doc = base();
    const m = mem(doc, "m1", 1, { a1: [10], b2: [0, 0, 0], c3: [0] });
    const d = saveMemoryValues({ ...doc, memories: [m] }, "m1", { a1: [222], b2: [1, 1, 1], c3: [0] });
    expect(d.memories[0].scenery).toEqual(m.scenery);
    expect(d.memories[0].transition).toEqual(m.transition);
    expect(valuesDiffer(d, { a1: [222], b2: [1, 1, 1], c3: [0] }, d.memories[0])).toBe(false);
  });

  it("saves as new with the default crossfade at the end of the sequence; refuses a taken number", () => {
    const doc = { ...base(), settings: { ...base().settings, defaultCrossfade: 4 } };
    const r = saveNewMemory(doc, { a1: [50], b2: [0, 0, 0], c3: [0] }, 3, " Alba ")!;
    expect(r.doc.memories[0]).toMatchObject({ number: 3, label: "Alba", transition: { fadeIn: 4, fadeOut: 4 } });
    expect(r.doc.sequence).toEqual([r.id]);
    expect(saveNewMemory(r.doc, {}, 3, "x")).toBeNull();
    expect(saveNewMemory(r.doc, {}, 0, "x")).toBeNull();
    expect(saveNewMemory(r.doc, {}, 1.5, "x")).toBeNull();
  });

  it("renumbers with unique positive integers", () => {
    const doc = base();
    const d = { ...doc, memories: [mem(doc, "m1", 1, {}), mem(doc, "m2", 2, {})] };
    expect(memoryNumberFree(d, 2)).toBe(false);
    expect(memoryNumberFree(d, 2, "m2")).toBe(true);
    expect(setMemoryNumber(d, "m1", 2)).toBeNull();
    expect(setMemoryNumber(d, "m1", 7)!.memories[0].number).toBe(7);
    expect(renameMemory(d, "m1", " Buio ").memories[0].label).toBe("Buio");
  });
});

describe("lights selected together", () => {
  const rgb = { id: "a", channels: [{ function: "red" as const }, { function: "green" as const }, { function: "blue" as const }] };
  const p7 = { id: "b", channels: [{ function: "dimmer" as const }, { function: "red" as const }, { function: "green" as const }, { function: "blue" as const }] };
  const pc = { id: "c", channels: [{ function: "dimmer" as const }] };
  it("move the same channel together", () => {
    expect(matchingChannel(rgb, 0, p7)).toBe(1);
    expect(matchingChannel(rgb, 0, pc)).toBe(-1);
    const v = withLinkedChannel({}, rgb, 0, 200, [p7, pc]);
    expect(v.a).toEqual([200, 0, 0]);
    expect(v.b).toEqual([0, 200, 0, 0]);
    expect(v.c).toBeUndefined();
  });
});

describe("my colours", () => {
  const doc = docWith([light("a", "parRgbw", 1), light("b", "parRgb", 10), light("c", "parRgbw", 20)]);
  it("keep the exact levels, once, and give them back to lights like that one", () => {
    const row = [120, 0, 30, 60];
    const kept = saveColour(doc, doc.fixtures[0], row)!;
    expect(kept.colours).toMatchObject([{ levels: { red: 120, green: 0, blue: 30, white: 60 } }]);
    expect(saveColour(kept, doc.fixtures[0], row)).toBeNull();
    expect(saveColour(doc, doc.fixtures[0], [0, 0, 0, 0])).toBeNull();
    const out = applySavedColour(doc, emptyValues(doc), ["b", "c"], kept.colours![0]);
    expect(out.c).toEqual(row);
    expect(out.a).toEqual([0, 0, 0, 0]);
    // No white LED: the nearest it can do, mixed.
    expect(out.b[0]).toBeGreaterThan(out.b[2]);
    expect(out.b[1]).toBeGreaterThan(0);
    expect(removeColour(kept, kept.colours![0].id)).toEqual(doc);
  });
  it("of a light with red, green and blue alone stay that mix also with a white LED", () => {
    const c = saveColour(doc, doc.fixtures[1], [200, 100, 0])!.colours![0];
    expect(applySavedColour(doc, emptyValues(doc), ["a", "b"], c)).toMatchObject({ a: [200, 100, 0, 0], b: [200, 100, 0] });
  });
  it("lights are shown by number", () => {
    const f = doc.fixtures.map((x, i) => ({ ...x, number: 3 - i }));
    expect(byNumber(f).map((x) => x.number)).toEqual([1, 2, 3]);
  });
});

describe("the faders during a transition", () => {
  const base = docWith([light("a", "pc", 1), light("b", "parRgb", 5), { ...light("c", "pc", 20), address: null }]);
  const doc: GranveloDoc = { ...base, groups: [{ id: "g", name: "G", fixtureIds: ["a"], level: 128 }] };
  const target = { a: [200], b: [100, 0, 50], c: [80] };
  it("are where the lights are, with the groups taken away", () => {
    const half = deskUniverse(doc, { a: [100], b: [50, 0, 25], c: [0] });
    const now = fadingValues(doc, target, target, half);
    expect(Math.abs(now.a[0] - 100)).toBeLessThanOrEqual(1);
    expect(now.b).toEqual([50, 0, 25]);
    // Without an address it sends nothing: it shows its own value.
    expect(now.c).toEqual([80]);
  });
  it("leave alone the one moved by hand, and a group at zero", () => {
    const dark = new Uint8Array(512);
    expect(fadingValues(doc, { ...target, b: [100, 7, 50] }, target, dark).b).toEqual([0, 7, 0]);
    const off = { ...doc, groups: [{ ...doc.groups[0], level: 0 }] };
    expect(fadingValues(off, target, target, dark).a).toEqual([200]);
  });
});

describe("copying a light", () => {
  const doc = docWith([light("a", "parRgb", 1), light("b", "parRgb", 11), light("pc", "pc", 21), light("rev", "parRgb", 31, { channels: [{ function: "blue" }, { function: "green" }, { function: "red" }] }), light("off", "parRgb", 41, { unused: true })]);
  const values = { a: [10, 20, 30], b: [1, 1, 1], pc: [5], rev: [0, 0, 0], off: [0, 0, 0] };

  it("goes only to equal lights, function by function", () => {
    expect([...copyTargets(doc, "a", null)]).toEqual(["b", "rev"]);
    expect(copyValues(doc, values, "a", null, "b").b).toEqual([10, 20, 30]);
    expect(copyValues(doc, values, "a", null, "rev").rev).toEqual([30, 20, 10]);
    expect(copyValues(doc, values, "a", null, "pc")).toBe(values);
  });

  it("copies only the faders chosen, to the lights that have them", () => {
    expect(copyValues(doc, values, "a", [2], "b").b).toEqual([1, 1, 30]);
    expect([...copyTargets(doc, "a", [0, 2])]).toEqual(["b", "rev"]);
    expect([...copyTargets(doc, "pc", [0])]).toEqual([]);
  });

  it("trying a light changes only its channels", () => {
    const before = new Uint8Array(512).fill(7);
    const u = trialUniverse(before, doc.fixtures[1], [255, 0, 0]);
    expect([...u.slice(9, 15)]).toEqual([7, 255, 0, 0, 7, 7]);
    expect(before[10]).toBe(7);
    expect(trialUniverse(before, { ...doc.fixtures[1], address: 511 }, [1, 2, 3])).toHaveLength(512);
  });
});
