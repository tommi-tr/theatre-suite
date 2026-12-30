import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headLooksAt } from "../model/heads";
import { captureState } from "../model/memories";
import { addPoint, movePoint, removePoint } from "../model/points";
import { demoDoc } from "../model/demo";
import { removeFixtures, setPosition } from "../model/ops";
import { soloValues } from "../model/looks";
import { docWith, light } from "../model/testkit";
import type { Memory } from "../model/types";
import { FLICKER_MS, useDesk } from "./desk";
import { useDoc } from "./doc";
import { useOutput } from "./output";

const head = light("h1", "washMover", 10, { position: { x: 1, y: 3, z: 4 }, aim: { x: 1, y: 1, z: 0 } });
const par = light("p2", "parRgb", 30);
const setUniverse = vi.fn(async (_v: ArrayLike<number>) => {});
const last = () => Array.from(setUniverse.mock.calls[setUniverse.mock.calls.length - 1][0]);
const desk = () => useDesk.getState();
const doc = () => useDoc.getState().doc!;
const DIM = head.channels.findIndex((c) => c.function === "dimmer");
const PAN = head.channels.findIndex((c) => c.function === "pan");
let lectern = "";

beforeEach(() => {
  setUniverse.mockClear();
  useOutput.setState({ setUniverse, setGrandMaster: vi.fn(async () => {}) });
  const d = docWith([head, par]);
  const mem = (id: string, number: number): Memory => ({ id, number, label: id, note: "", state: captureState(d, { h1: head.channels.map(() => 100), p2: [10, 20, 30] }, "address"), scenery: [], transition: { fadeIn: 1, fadeOut: 1, delay: 0, autoFollow: false, moveInDark: false } });
  const p = addPoint({ ...d, memories: [mem("m1", 1), mem("m2", 2)], sequence: ["m1", "m2"] }, "Leggio", { x: -2, y: 1, z: 0 });
  lectern = p.id;
  useDoc.getState().load(p.doc, { filePath: null, dirty: false });
  useDesk.setState({ active: false });
  desk().activate();
  desk().loadMemory("m1");
  setUniverse.mockClear();
});
afterEach(() => vi.useRealTimers());

const looks = () => headLooksAt(doc().fixtures[0], doc(), desk().values.h1)!;

describe("heads tied to points, on the desk", () => {
  it("ties, saves with the memory, and comes back with it", () => {
    expect(desk().tie(["h1", "p2"], lectern)).toEqual([]);
    expect(looks().x).toBeCloseTo(-2, 1);
    expect(desk()).toMatchObject({ ties: { h1: lectern }, modified: true });
    desk().save();
    expect(doc().memories[0].points).toEqual({ h1: lectern });
    expect(desk().modified).toBe(false);
    desk().loadMemory("m2");
    expect(desk().ties).toEqual({});
    desk().loadMemory("m1");
    expect(desk().ties).toEqual({ h1: lectern });
  });

  it("a head moved by hand is untied and says from what; its other faders do not untie it; undo ties it again", () => {
    desk().tie(["h1"], lectern);
    desk().setChannel("h1", DIM, 200);
    expect(desk().ties).toEqual({ h1: lectern });
    desk().setChannel("h1", PAN, 3);
    expect(desk()).toMatchObject({ ties: {}, loose: { h1: lectern } });
    desk().undo();
    expect(desk()).toMatchObject({ ties: { h1: lectern }, loose: {} });
    expect(looks().x).toBeCloseTo(-2, 1);
  });

  it("moving the point moves the head on stage and in the memories, in one undo step", () => {
    desk().tie(["h1"], lectern);
    desk().save();
    const before = doc().memories[0].state;
    useDoc.getState().change((d) => movePoint(d, lectern, { x: 2, y: 2, z: 0 }).doc);
    expect(looks().x).toBeCloseTo(2, 1);
    expect(desk().modified).toBe(false);
    expect(doc().memories[0].state).not.toEqual(before);
    useDoc.getState().undo();
    expect(doc().memories[0].state).toEqual(before);
    expect(looks().x).toBeCloseTo(-2, 1);
  });

  it("a deleted point or head leaves no tie behind", () => {
    desk().tie(["h1"], lectern);
    desk().save();
    expect(removeFixtures(doc(), ["h1"]).memories[0].points).toBeUndefined();
    useDoc.getState().change((d) => removePoint(d, lectern));
    expect(doc().memories[0].points).toBeUndefined();
    expect(desk().ties).toEqual({});
  });
});

describe("looks held by the controller", () => {
  it("one light alone, white at full; then everything exactly as before", () => {
    desk().setChannel("p2", 0, 77);
    const before = last();
    expect(desk().setOverride((d, v) => soloValues(d, v, ["p2"]))).toBe(true);
    expect(last().slice(29, 32)).toEqual([255, 255, 255]);
    expect(last()[9 + DIM]).toBe(0);
    expect(last()[9 + PAN]).toBe(before[9 + PAN]);
    desk().setOverride(null);
    expect(last()).toEqual(before);
  });

  it("blinks twice and ends as it was; a memory called meanwhile wins", () => {
    vi.useFakeTimers();
    desk().setChannel("p2", 0, 200);
    const before = last();
    setUniverse.mockClear();
    desk().flicker();
    vi.advanceTimersByTime(FLICKER_MS * 10);
    expect(setUniverse.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(Array.from(setUniverse.mock.calls[0][0])[29]).toBe(40);
    expect(last()).toEqual(before);
    desk().flicker();
    desk().loadMemory("m2");
    vi.advanceTimersByTime(FLICKER_MS * 10);
    expect(last()[29]).toBe(10);
  });
});

describe("a tied head that is moved in the drawing", () => {
  it("keeps looking at its point in every memory, in the same undo step", () => {
    const doc = demoDoc();
    useDoc.getState().load(doc, { filePath: null, dirty: false });
    const m = doc.memories.find((x) => x.points && Object.keys(x.points).length)!;
    const id = Object.keys(m.points!)[0];
    const row = () => JSON.stringify(useDoc.getState().doc!.memories.find((x) => x.id === m.id));
    const was = row();
    useDoc.getState().change((d) => setPosition(d, [id], { x: 0.4 }));
    expect(row()).not.toEqual(was);
    useDoc.getState().undo();
    expect(row()).toEqual(was);
  });

  it("copying a tied head copies the point, not its pan and tilt; undo is one step", () => {
    const other = { ...head, id: "h9", number: 9, address: 60, position: { x: -3, y: 5, z: 4 } };
    useDoc.getState().change((d) => ({ ...d, fixtures: [...d.fixtures, other] }));
    desk().tie(["h1"], lectern);
    const before = desk().values.h9;
    expect(desk().copyTo("h1", null, "p2")).toBe("no");
    expect(desk().copyTo("h1", null, "h9")).toBe("ok");
    expect(desk().ties).toEqual({ h1: lectern, h9: lectern });
    expect(desk().values.h9[DIM]).toBe(desk().values.h1[DIM]);
    expect(desk().values.h9[PAN]).not.toBe(desk().values.h1[PAN]);
    expect(headLooksAt(doc().fixtures[2], doc(), desk().values.h9)!.x).toBeCloseTo(-2, 1);
    desk().undo();
    expect(desk()).toMatchObject({ ties: { h1: lectern }, values: { h9: before } });
    // Only the dimmer: the head stays where it is.
    expect(desk().copyTo("h1", [DIM], "h9")).toBe("ok");
    expect(desk().ties).toEqual({ h1: lectern });
    expect(desk().values.h9[PAN]).toBe(before[PAN]);
  });
});
