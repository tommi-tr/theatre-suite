import { describe, expect, it } from "vitest";
import { BardoReadError, mergeBardo, readBardo, rehearsalMinutes } from "./bardo";

let n = 0;
const id = () => `n${++n}`;
const script = (content: unknown[], characters: unknown[] = [
  { id: "a", name: "Mirandolina", actor: "Someone Private" },
  { id: "b", name: "Cavaliere" },
  { id: "c", name: "Servitore" },
]) => JSON.stringify({ format: "bardo", formatVersion: 1, data: { meta: { title: "La locandiera" }, characters }, content });
const speech = (speaker: string, text: string) => ({ type: "speech", attrs: { speaker }, content: [{ type: "text", text }] });
const problem = (text: string) => {
  try {
    readBardo(text, "it");
  } catch (e) {
    return (e as BardoReadError).problem;
  }
};

describe("reading a Bardo script", () => {
  const text = script([
    { type: "act", attrs: { title: "" } },
    { type: "scene", attrs: { id: "s1", title: "La locanda", silent: ["c"] } },
    speech("a", "Una battuta segreta"),
    speech("b", "Due"),
    { type: "scene", attrs: { id: "s2", title: "" } },
    speech("a", "Tre"),
    speech("ghost", "Quattro"),
  ]);

  it("takes acts, scenes and who is on stage", () => {
    const s = readBardo(text, "it");
    expect(s.title).toBe("La locandiera");
    expect(s.scenes.map((x) => [x.act, x.name, x.characterIds])).toEqual([
      ["Atto I", "Scena 1 · La locanda", ["c", "a", "b"]],
      ["Atto I", "Scena 2", ["a"]],
    ]);
    expect(readBardo(text, "en").scenes[0].name).toBe("Scene 1 · La locanda");
  });

  it("never carries the text of the play nor the names of the actors", () => {
    const s = readBardo(text, "it");
    const sent = JSON.stringify([s, mergeBardo({ characters: [], scenes: [] }, s, id)]);
    expect(sent).not.toContain("segreta");
    expect(sent).not.toContain("Private");
  });

  it("says what is wrong with a file that is not good", () => {
    expect(problem("hello")).toBe("not-bardo");
    expect(problem('{"format":"cue"}')).toBe("not-bardo");
    expect(problem('{"format":"bardo","formatVersion":9}')).toBe("newer");
    expect(problem(script([], []))).toBe("empty");
  });

  it("a second reading updates the scenes and keeps what the organiser decided", () => {
    const first = mergeBardo({ characters: [{ id: "x", name: "mirandolina", bardoId: "" }], scenes: [] }, readBardo(text, "it"), id);
    expect(first.added).toEqual({ scenes: 2, characters: 2 });
    expect(first.characters[0]).toEqual({ id: "x", name: "Mirandolina", bardoId: "a" });
    const servant = first.characters.find((c) => c.bardoId === "c")!.id;
    const mine = first.scenes.map((s) => (s.bardoId === "s1" ? { ...s, times: 3, minutes: 50, needed: s.needed.filter((c) => c !== servant), welcome: [servant] } : s));
    const again = mergeBardo({ characters: first.characters, scenes: mine }, readBardo(script([{ type: "scene", attrs: { id: "s1", title: "Nuovo titolo", silent: ["c"] } }, speech("a", "x"), speech("b", "y")]), "it"), id);
    expect(again).toMatchObject({ added: { scenes: 0, characters: 0 }, updated: 1, detached: 1 });
    expect(again.scenes[0]).toMatchObject({ name: "Scena 1 · Nuovo titolo", times: 3, minutes: 50, welcome: [servant] });
    expect(again.scenes[1].bardoId).toBe("");
  });

  it("estimates the time from the length", () => {
    expect(rehearsalMinutes(0)).toBe(15);
    expect(rehearsalMinutes(1400)).toBe(30);
    expect(rehearsalMinutes(1e6)).toBe(180);
  });
});
