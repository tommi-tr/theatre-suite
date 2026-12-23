import { describe, expect, it } from "vitest";
import { baseKey, makeT } from "./i18n";

const dicts = {
  en: { "In {n} s, Windows asks@mac": "In {n} s, macOS asks" },
  it: { "In {n} s, Windows asks": "Tra {n} s Windows chiede", "In {n} s, Windows asks@mac": "Tra {n} s macOS chiede", Open: "Apri" },
};

describe("texts", () => {
  it("falls back to the English key", () => {
    expect(makeT(dicts, "it", false)("Open")).toBe("Apri");
    expect(makeT(dicts, "en", false)("Open")).toBe("Open");
  });

  it("uses the second text only on a Mac", () => {
    const key = "In {n} s, Windows asks";
    expect(makeT(dicts, "it", false)(key, { n: 3 })).toBe("Tra 3 s Windows chiede");
    expect(makeT(dicts, "it", true)(key, { n: 3 })).toBe("Tra 3 s macOS chiede");
    expect(makeT(dicts, "en", true)(key, { n: 3 })).toBe("In 3 s, macOS asks");
    expect(baseKey(`${key}@mac`)).toBe(key);
  });
});
