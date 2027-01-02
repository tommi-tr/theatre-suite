import { describe, expect, it, beforeAll } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { schema } from "../model/schema";
import { newScriptDoc } from "../model/defaults";
import type { DocData, ScriptLang } from "../model/types";
import { checkNow, replaceAll, spellErrors, spellPlugin } from "./spell";

beforeAll(() => {
  (window as unknown as { __bardoSpell: unknown }).__bardoSpell = {
    // The dictionary asked is the one of the language of the script.
    check: (l: string, words: string[]) => words.filter((w) => /xx('s)?$/.test(w) || w === l.replace("-", "")),
    suggest: () => [],
  };
});

function viewWith(text: string, lang: ScriptLang = "it", names: string[] = []) {
  const base = newScriptDoc(lang);
  const data = base.attrs.data as DocData;
  data.characters = names.map((name, i) => ({ id: `c${i}`, name, short: "", long: "", actor: "" }));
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

  it("asks British or American English", async () => {
    for (const [lang, bad] of [["en-gb", "engb"], ["en-us", "enus"]] as const) {
      const v = viewWith("engb enus", lang);
      await checkNow(v);
      expect(spellErrors(v.state).map((e) => e.word)).toEqual([bad]);
    }
  });

  it("knows the possessive of a name in English", async () => {
    const v = viewWith("Ofexx's housexx's door.", "en-us", ["OFEXX"]);
    await checkNow(v);
    expect(spellErrors(v.state).map((e) => e.word)).toEqual(["housexx's"]);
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
