import { describe, expect, it } from "vitest";
import { demoDoc } from "../model/demo";
import { serialize } from "../model/file";
import { setMemoryBinding, stateUniverse } from "../model/memories";
import { updateFixture } from "../model/ops";
import { docFromText } from "./files";

describe("opening a show", () => {
  it("converts memories that remembered the addresses: the same lights, and they follow a new address", () => {
    const old = setMemoryBinding(demoDoc(), "address");
    const doc = docFromText(serialize(old, { name: "Granvelo", version: "0.9.3" }));
    expect(doc.settings.memoryBinding).toBe("fixture");
    old.memories.forEach((m, i) => expect(stateUniverse(doc, doc.memories[i].state)).toEqual(stateUniverse(old, m.state)));
    const f = doc.fixtures[0];
    const k = doc.memories.findIndex((m) => stateUniverse(doc, m.state)[f.address! - 1] > 0);
    const level = stateUniverse(doc, doc.memories[k].state)[f.address! - 1];
    expect(stateUniverse(updateFixture(doc, f.id, { address: 400 }), doc.memories[k].state)[399]).toBe(level);
  });
});
