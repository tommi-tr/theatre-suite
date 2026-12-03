import { describe, expect, it, beforeAll } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { schema } from "../model/schema";
import { newScriptDoc } from "../model/defaults";
import { checkNow, replaceAll, spellErrors, spellPlugin } from "./spell";

beforeAll(() => {
  (window as unknown as { __bardoSpell: unknown }).__bardoSpell = {
    check: (_l: string, words: string[]) => words.filter((w) => w.endsWith("xx")),
    suggest: () => [],
  };
});

function viewWith(text: string) {
  const base = newScriptDoc("it");
  const doc = base.type.create(base.attrs, [schema.nodes.direction.create({ id: "d1" }, schema.text(text))]);
  const state = EditorState.create({ doc, plugins: [spellPlugin] });
  return new EditorView(document.createElement("div"), { state });
}

describe("spelling", () => {
  it("marks unknown words, not names in capitals", async () => {
    const v = viewWith("Una casaxx e un ALBEROXX, dell'alberoxx.");
    await checkNow(v);
    expect(spellErrors(v.state).map((e) => e.word)).toEqual(["casaxx", "dell'alberoxx"]);
  });

  it("change all keeps the other mistakes", async () => {
    const v = viewWith("altroxx fortexx altroxx tantoxx.");
    await checkNow(v);
    expect(spellErrors(v.state).length).toBe(4);
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, 8)));
    expect(replaceAll(v, "altroxx", "altro")).toBe(2);
    expect(spellErrors(v.state).map((e) => e.word)).toEqual(["fortexx", "tantoxx"]);
  });
});
