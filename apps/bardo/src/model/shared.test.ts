import { describe, expect, it } from "vitest";
import { ATOM_BLOCKS, INLINE_MARKS, parseBardo, TEXT_BLOCKS } from "@theatre-suite/show-files/bardo";
import { deriveIndex } from "./derive";
import { parse, serialize } from "./file";
import { buildList } from "./lists";
import { sampleDoc } from "./sample";
import { schema } from "./schema";
import { defaultListConfig, getData } from "./defaults";

/** The other apps read scripts without the editor (packages/show-files/bardo): they must see exactly what Bardo sees. */
describe("reading a script outside Bardo", () => {
  it("knows the same elements as the editor", () => {
    const blocks = Object.values(schema.nodes).filter((n) => n.isBlock && n.name !== "doc");
    expect(blocks.filter((n) => n.isTextblock).map((n) => n.name).sort()).toEqual([...TEXT_BLOCKS].sort());
    expect(blocks.filter((n) => !n.isTextblock).map((n) => n.name).sort()).toEqual([...ATOM_BLOCKS].sort());
    expect(Object.keys(schema.marks).sort()).toEqual([...INLINE_MARKS].sort());
  });

  it("gives the same numbering, presences, places and lists", () => {
    const text = serialize(sampleDoc("it"), [], "Bardo");
    const mine = parse(text).doc;
    const theirs = parseBardo(text);
    const a = deriveIndex(mine);
    const b = deriveIndex(theirs.doc);
    expect(a.scenes.length).toBeGreaterThan(1);
    expect(b).toEqual(a);
    const cfg = { ...defaultListConfig("it", "index"), pages: false };
    expect(buildList(cfg, theirs.data, b, () => null)).toEqual(buildList(cfg, getData(mine), a, () => null));
  });
});
