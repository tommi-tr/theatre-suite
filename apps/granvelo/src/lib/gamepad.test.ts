import { describe, expect, it } from "vitest";
import { isPlayStation, newlyPressed } from "./gamepad";

describe("PlayStation controller", () => {
  it("knows Sony controllers by name", () => {
    expect(isPlayStation("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe(true);
    expect(isPlayStation("Xbox 360 Controller (XInput STANDARD GAMEPAD)")).toBe(false);
  });
  it("fires a button once when it goes down", () => {
    expect(newlyPressed([], [true, false, false])).toEqual(["cross"]);
    expect(newlyPressed([true], [true])).toEqual([]);
    expect(newlyPressed([false, true], [false, false, true])).toEqual(["square"]);
  });
});
