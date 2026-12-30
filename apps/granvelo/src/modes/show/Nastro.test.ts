import { describe, expect, it } from "vitest";
import { stripStep } from "./Nastro";

describe("the strip of the Show", () => {
  const seq = ["1", "2", "3", "4"];
  const go = (fromId: string | null, toId: string) => ({ fromId, toId, back: false });
  it("slides one place on GO and on Indietro", () => {
    expect(stripStep(go("1", "2"), "3", seq)).toBe(1);
    expect(stripStep(go(null, "1"), "2", seq)).toBe(1);
    expect(stripStep(go("3", "4"), null, seq)).toBe(1);
    expect(stripStep({ fromId: "3", toId: "2", back: true }, "3", seq)).toBe(-1);
  });
  it("stays still when another memory was made ready meanwhile, so the cards never cross", () => {
    expect(stripStep(null, "2", seq)).toBe(0);
    expect(stripStep(go("1", "2"), "1", seq)).toBe(0);
    expect(stripStep({ fromId: "3", toId: "2", back: true }, "1", seq)).toBe(0);
  });
});
