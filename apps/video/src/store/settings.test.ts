import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";

describe("settings", () => {
  it("a damaged file gives the defaults back", () => {
    for (const bad of [null, 3, "x", [], { theme: "pink", language: 4, recentFiles: "a", maxImage: 7, openOnShow: "yes" }]) expect(normalizeSettings(bad)).toEqual(DEFAULT_SETTINGS);
  });
  it("keeps what is right", () => {
    expect(normalizeSettings({ theme: "light", language: "en", openOnShow: false, maxImage: 1920, recentFiles: ["a", 1, "b"] })).toEqual({ version: 1, theme: "light", language: "en", openOnShow: false, maxImage: 1920, recentFiles: ["a", "b"] });
  });
});
