import { describe, expect, it } from "vitest";
import { importLines, linesFromHtml, linesFromText } from "./importer";
import { getData } from "../model/defaults";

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
});
