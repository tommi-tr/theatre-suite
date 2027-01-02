import { describe, expect, it } from "vitest";
import { importLines, linesFromHtml, linesFromText } from "./importer";
import { getData } from "../model/defaults";
import { normalizeData, parse, serialize } from "../model/file";
import { scriptLang } from "../model/language";

describe("paste as script", () => {
  const text = ["MARCO: Dove sei stato?", "LUCIA: Al mercato.", "(Entra Paolo.)", "MARCO: Ancora tu?"].join("\n");

  it("recognises speeches and directions in a pasted piece", () => {
    const res = importLines(linesFromText(text), "", true);
    const kinds = res.body.map((b) => b.type.name);
    expect(kinds.filter((k) => k === "speech").length).toBe(3);
    expect(kinds).toContain("direction");
    expect(getData(res.doc).characters.map((c) => c.name).sort()).toEqual(["Lucia", "Marco"].sort());
  });

  it("reads italics from HTML", () => {
    const lines = linesFromHtml("<p>MARCO: Ciao.</p><p><i>Esce.</i></p><p>LUCIA: Addio.</p>");
    expect(lines.some((l) => l.italic && l.text.includes("Esce"))).toBe(true);
  });

  it("tells American English from British", () => {
    const script = (word: string) => importLines(linesFromText(`ANNA: This is the ${word} of the house.\nBEN: And you are not that.`)).doc;
    expect(getData(script("color"))).toMatchObject({ lang: "en", english: "us" });
    expect(getData(script("colour"))).toMatchObject({ lang: "en", english: "gb" });
    expect(getData(script("door"))).toMatchObject({ lang: "en", english: "gb" });
  });

  it("keeps the kind of English in the file, and reads files without it", () => {
    const doc = importLines(linesFromText("ANNA: This is the color of the house.\nBEN: And you are not that.")).doc;
    expect(getData(parse(serialize(doc, [], "test")).doc).english).toBe("us");
    expect(scriptLang(normalizeData({ lang: "en" }))).toBe("en-gb");
    expect(scriptLang(normalizeData({ lang: "it" }))).toBe("it");
  });
});
