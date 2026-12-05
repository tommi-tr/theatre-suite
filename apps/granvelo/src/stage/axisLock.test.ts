import { describe, expect, it } from "vitest";
import { applyLock } from "./axisLock";

describe("axis lock", () => {
  it("keeps the held coordinates where they were", () => {
    const base = { x: 1, y: 2, z: 3 };
    const to = { x: 5, y: 6, z: 7 };
    expect(applyLock(to, base, new Set())).toEqual(to);
    expect(applyLock(to, base, new Set(["x"] as const))).toEqual({ x: 1, y: 6, z: 7 });
    expect(applyLock(to, base, new Set(["x", "y"] as const))).toEqual({ x: 1, y: 2, z: 7 });
  });
});
