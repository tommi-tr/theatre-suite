import { describe, expect, it } from "vitest";
import { DEMO_GOS, DEMO_LIGHTS_ID, DEMO_SOUNDS_ID, DEMO_SOURCES, demoBaseline, demoSourceTexts } from "../lib/demoShow";
import type { Go } from "./gos";
import { Library, parseSource } from "./sources";
import { editSourceText, fileChanges, suggested, toggleChange, versionText, withoutWritten, type FileChange } from "./writeback";

const texts = demoSourceTexts();
const libraryOf = (t: { lights: string; sounds: string }) => new Library([parseSource(DEMO_SOURCES[0], t.lights), parseSource(DEMO_SOURCES[1], t.sounds)]);
const library = libraryOf(texts);
const sound = (id: string, trk: string, extra: object = {}): Go => ({ id: `g-${id}`, anchor: { page: 1, y: 0, quote: "", before: "", after: "" }, givenBy: "both", actions: [{ id, kind: "audio", ref: { sourceId: DEMO_SOUNDS_ID, itemId: `trk-${trk}` }, ...extra }] });
const light = (id: string, mem: number, times?: object): Go => ({ id: `g-${id}`, anchor: { page: 1, y: 0, quote: "", before: "", after: "" }, givenBy: "both", actions: [{ id, kind: "light", ref: { sourceId: DEMO_LIGHTS_ID, itemId: `mem${mem}` }, times }] });
const write = (changes: FileChange[]) => ({
  lights: editSourceText("granvelo", texts.lights, changes.filter((c) => c.ref.sourceId === DEMO_LIGHTS_ID)),
  sounds: editSourceText("diaframma", texts.sounds, changes.filter((c) => c.ref.sourceId === DEMO_SOUNDS_ID)),
});

describe("the changes to write in the files", () => {
  it("lists what Cue changes over the files, tonight's ones ticked", () => {
    const { changes, cueOnly } = fileChanges(demoBaseline(DEMO_GOS), DEMO_GOS, library);
    expect(changes.map((c) => [c.key, c.from, c.to, c.tonight])).toEqual([
      ["a06x:audioFadeOut", 4, 3, false],
      ["a10l:lightFadeIn", 3, 5, true],
      ["a10l:lightFadeOut", 3, 5, true],
      ["a12s:volume", -3, -1, true],
    ]);
    expect([...suggested(changes)]).toEqual(["a10l:lightFadeIn", "a10l:lightFadeOut", "a12s:volume"]);
    // The rain does not end with a fade out: its fade has no place in Diaframma.
    expect(cueOnly.map((c) => [c.key, c.why])).toEqual([["a10x:stop", "noFadeOut"]]);
  });

  it("lets one value per place be chosen, and says which other GOs follow the file", () => {
    const gos = [sound("x", "tuono", { levelDb: -2 }), sound("y", "tuono", { levelDb: 4 }), sound("z", "tuono")];
    const { changes } = fileChanges(null, gos, library);
    expect(changes.map((c) => c.also)).toEqual([["3"], ["3"]]);
    expect([...suggested(changes)]).toEqual(["y:volume"]);
    expect([...toggleChange(suggested(changes), changes[0], changes, true)]).toEqual(["x:volume"]);
  });
});

describe("writing", () => {
  it("edits only the chosen values: everything else, unknown fields included, stays as it is", () => {
    const strange = { ...JSON.parse(texts.sounds), future: { a: [1, 2] } };
    strange.tracks[5].sparkle = "yes";
    const text = JSON.stringify(strange, null, 2);
    const { changes } = fileChanges(null, DEMO_GOS, library);
    const volume = changes.filter((c) => c.field === "volume");
    const out = JSON.parse(editSourceText("diaframma", text, volume));
    const expected = structuredClone(strange);
    expected.tracks[5].volumeDb = -1;
    expect(out).toEqual(expected);
    expect(Object.keys(out)).toEqual(Object.keys(strange));
    // Nothing chosen: the very same text.
    expect(editSourceText("diaframma", texts.sounds, [])).toBe(texts.sounds);
    expect(editSourceText("granvelo", texts.lights, [])).toBe(texts.lights);
    expect(JSON.parse(versionText("diaframma", text, "note"))).toEqual({ ...strange, versionKind: "auto", versionNote: "note" });
  });

  it("after writing, the show plays the same with the values in the files", () => {
    const gos = [...DEMO_GOS, sound("x", "tuono", { levelDb: -6, times: { fade: 1.5 } }), sound("y", "tuono", { levelDb: 3 }), light("l", 3, { delay: 2, fade: 9 })];
    const { changes } = fileChanges(null, gos, library);
    const chosen = changes.filter((c) => c.key !== "y:volume" && c.key !== "l:lightFadeOut");
    const after = libraryOf(write(chosen));
    const now = withoutWritten(gos, chosen);
    const values = (g: readonly Go[], lib: Library) =>
      g.flatMap((x) => x.actions).flatMap((a) => {
        if (a.kind === "audio") return [[a.id, lib.track(a.ref)!.volumeDb + (a.levelDb ?? 0), a.times?.fade ?? lib.track(a.ref)!.fadeInSec]];
        if (a.kind !== "light") return [];
        const m = lib.light(a.ref)!.times;
        return [[a.id, a.times?.fadeIn ?? a.times?.fade ?? m.fadeIn, a.times?.fadeOut ?? a.times?.fade ?? m.fadeOut, a.times?.delay ?? m.delay]];
      });
    // The fade in of "tuono" is new in the file: the GO without its own follows it.
    const before = values(gos, library).map((v) => (v[0] === "y" ? ["y", v[1], 1.5] : v[0] === "a08s" ? ["a08s", -6, 1.5] : v));
    const expected = before.map((v) => (v[0] === "a02l" ? ["a02l", 9, 4, 2] : v));
    expect(values(now, after)).toEqual(expected);
    expect(fileChanges(null, now, after).changes.map((c) => c.key)).toEqual(["y:volume", "l:lightFadeOut"]);
    // Written once: nothing of it is left in the GOs.
    expect(JSON.stringify(now.find((g) => g.id === "go12"))).not.toContain("levelDb");
  });
});
