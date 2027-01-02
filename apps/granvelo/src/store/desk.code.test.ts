import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EngineFx } from "@theatre-suite/show-files/granvelo/engine";
import { controlledLights, memoryFx, memoryLit, memoryPicture } from "@theatre-suite/show-files/granvelo/dynamic";
import { saveMemoryCode, saveNewMemory } from "../model/desk";
import { captureState } from "../model/memories";
import { memoryFadePayload } from "../model/enginePayload";
import { parse, serialize } from "../model/file";
import { docWith, light } from "../model/testkit";
import type { GranveloDoc, Memory } from "../model/types";
import { useDesk } from "./desk";
import { useDoc } from "./doc";
import { useOutput } from "./output";

const mem = (doc: GranveloDoc, id: string, number: number, values: Record<string, number[]>, code?: string): Memory => ({
  id,
  number,
  label: id,
  note: "",
  state: captureState(doc, values, doc.settings.memoryBinding),
  scenery: [],
  transition: { fadeIn: 1, fadeOut: 1, delay: 0, autoFollow: false, moveInDark: false },
  ...(code ? { code } : {}),
});

function makeDoc(): GranveloDoc {
  const d = docWith([light("a1", "pc", 1, { number: 1 }), light("b2", "parRgb", 5, { number: 2 })]);
  return { ...d, memories: [mem(d, "m1", 1, { a1: [100], b2: [0, 0, 0] }), mem(d, "m2", 2, { a1: [0], b2: [0, 0, 0] }, "light(2) = fire()")], sequence: ["m1", "m2"] };
}

const setUniverse = vi.fn(async (_v: ArrayLike<number>, _fx?: EngineFx | null) => {});
const fx = () => setUniverse.mock.calls.at(-1)![1] ?? null;
const desk = () => useDesk.getState();
const doc = () => useDoc.getState().doc!;

beforeEach(() => {
  setUniverse.mockClear();
  useOutput.setState({ setUniverse, setGrandMaster: async () => {} });
  useDoc.getState().load(makeDoc(), { filePath: null, dirty: false });
  useDesk.setState({ active: false });
  desk().activate();
});

describe("the code of the desk", () => {
  it("goes out with the faders, and stays when a fader moves", () => {
    desk().setCode("light(2) = red");
    expect(fx()?.key).toBe("light(2) = red");
    desk().setChannel("a1", 0, 50);
    expect(fx()?.key).toBe("light(2) = red");
    desk().restartCode();
    expect(fx()?.restart).toBe(true);
    desk().setCode("");
    expect(fx()).toBeNull();
  });
  it("comes and goes with the memories", () => {
    desk().loadMemory("m2");
    expect(fx()?.key).toBe("light(2) = fire()");
    desk().loadMemory("m1");
    expect(fx()).toBeNull();
    expect(desk().code).toBe("");
  });
  it("is part of what is saved, restored and undone", () => {
    desk().loadMemory("m1");
    desk().setCode("light(1) = wave()");
    expect(desk().modified).toBe(true);
    desk().undo();
    expect(desk().code).toBe("");
    desk().redo();
    expect(desk().save()).toBe(true);
    expect(doc().memories[0].code).toBe("light(1) = wave()");
    expect(desk().modified).toBe(false);
    desk().setCode("");
    desk().restore();
    expect(desk().code).toBe("light(1) = wave()");
    expect(desk().saveAsNew(9, "New")).toBe(true);
    expect(doc().memories.find((m) => m.number === 9)?.code).toBe("light(1) = wave()");
  });
  it("in Blind does not touch the stage", () => {
    desk().loadMemory("m1");
    desk().startBlind("m2");
    setUniverse.mockClear();
    desk().setCode("light(2) = blue");
    expect(setUniverse).not.toHaveBeenCalled();
    expect(desk().blind?.modified).toBe(true);
    expect(desk().code).toBe("");
    desk().save();
    expect(doc().memories[1].code).toBe("light(2) = blue");
  });
  it("a memory without code has no empty field", () => {
    expect("code" in saveMemoryCode(doc(), "m2", "  \n").memories[1]).toBe(false);
    expect("code" in saveNewMemory(doc(), {}, 5, "x")!.doc.memories.at(-1)!).toBe(false);
  });
});

describe("a dynamic memory in the show", () => {
  it("keeps its code in the file", () => {
    const read = parse(serialize(doc(), { name: "Granvelo", version: "0" }));
    expect(read.memories.map((m) => m.code)).toEqual([undefined, "light(2) = fire()"]);
  });
  it("is faded to with its effect, also when it is dark on the faders", () => {
    const m = doc().memories[1];
    expect(memoryFadePayload(doc(), m).fx?.program.outs.length).toBeGreaterThan(0);
    expect(memoryFx(doc(), doc().memories[0])).toBeNull();
  });
  it("is seen lit in the lists", () => {
    const m = doc().memories[1];
    expect(memoryLit(doc(), m)).toBe(1);
    expect(memoryPicture(doc(), m).slice(4, 7).some((v) => v > 60)).toBe(true);
    expect([...controlledLights(doc(), {}, m.code).keys()]).toEqual(["b2"]);
  });
});
