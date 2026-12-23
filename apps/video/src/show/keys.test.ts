import { describe, expect, it } from "vitest";
import { showAction } from "./keys";

const key = (k: string, extra: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({ key: k, code: "", ctrlKey: false, metaKey: false, altKey: false, ...extra });

describe("keys of Show", () => {
  it("keyboard, remote control and pedal", () => {
    expect([" ", "PageDown", "F13"].map((k) => showAction(key(k), false))).toEqual(["go", "go", "go"]);
    expect(["Backspace", "PageUp"].map((k) => showAction(key(k), false))).toEqual(["back", "back"]);
    expect(["b", "B", ".", "t", "T", "p"].map((k) => showAction(key(k), false))).toEqual(["black", "black", "black", "safety", "safety", "pause"]);
  });
  it("nothing happens by mistake", () => {
    expect(showAction(key("Enter"), false)).toBeNull();
    expect(showAction(key("b", { altKey: true }), false)).toBeNull();
    expect(showAction(key(" ", { ctrlKey: true }), true)).toBeNull();
    expect(showAction(key("l", { ctrlKey: true }), true)).toBe("lock");
  });
});
