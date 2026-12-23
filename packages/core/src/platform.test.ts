import { describe, expect, it } from "vitest";
import { detectMac, macKeys, modKey } from "./platform";

describe("the command key", () => {
  it("is Ctrl on Windows and ⌘ on a Mac", () => {
    expect(modKey({ ctrlKey: true, metaKey: false }, false)).toBe(true);
    expect(modKey({ ctrlKey: true, metaKey: false }, true)).toBe(false);
    expect(modKey({ ctrlKey: false, metaKey: true }, true)).toBe(true);
  });
  it("tells a Mac from the rest", () => {
    expect(detectMac({ platform: "MacIntel" })).toBe(true);
    expect(detectMac({ platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0)" })).toBe(false);
    expect(detectMac(undefined)).toBe(false);
  });
});

describe("shortcuts written the Mac way", () => {
  it.each([
    ["Ctrl S", "⌘S"],
    ["Ctrl Shift S", "⇧⌘S"],
    ["Ctrl+Maiusc+L", "⇧⌘L"],
    ["Alt Shift F5", "⌥⇧F5"],
    ["Ctrl", "⌘"],
    ["Didascalia · Ctrl D", "Didascalia · ⌘D"],
    ["Le modifiche si applicano subito · Ctrl Z le annulla", "Le modifiche si applicano subito · ⌘Z le annulla"],
    ["Incolla qui (Ctrl V): un messaggio", "Incolla qui (⌘V): un messaggio"],
    ["Puoi annullare con Ctrl Z.", "Puoi annullare con ⌘Z."],
    ["Scrivi un commento (Ctrl Invio)", "Scrivi un commento (⌘Invio)"],
    ["le categorie (Ctrl 1…6)", "le categorie (⌘1…6)"],
    ["clic con Ctrl o Maiusc", "clic con ⌘ o Maiusc"],
    ["hold Ctrl and click", "hold ⌘ and click"],
    ["Backspace", "Backspace"],
    ["Space", "Space"],
  ])("%s → %s", (from, to) => expect(macKeys(from)).toBe(to));
});
