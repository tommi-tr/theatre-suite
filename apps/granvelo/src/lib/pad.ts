import { readPadMap, type PadButton, type TFunc } from "@theatre-suite/core";

/**
 * The game controller in the Show: which action each button does and which ones ask to be held down. The controller
 * itself (finding it, reading it, its events) is in `packages/core/gamepad`.
 */

export const PAD_ACTIONS = ["go", "back", "pause", "top", "blackout", "ftb", "emergency"] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];
export type PadMap = Record<PadAction, PadButton | null>;

export const DEFAULT_PAD_MAP: PadMap = { go: "cross", back: "circle", pause: "square", top: null, blackout: "triangle", ftb: null, emergency: null };

/** These change the whole stage at once, or lose the place in the show: the button must be held for `PAD_HOLD_MS`. */
export const PAD_HELD: readonly PadAction[] = ["top", "blackout", "ftb", "emergency"];
export const needsHold = (a: PadAction): boolean => PAD_HELD.includes(a);

export const normalizePadMap = (raw: unknown): PadMap => readPadMap(raw, DEFAULT_PAD_MAP);

export function padActionLabel(t: TFunc, a: PadAction): string {
  switch (a) {
    case "go":
      return "GO";
    case "back":
      return t("Back");
    case "pause":
      return t("Pause");
    case "top":
      return t("From the top");
    case "blackout":
      return "Blackout";
    case "ftb":
      return "Fade to black";
    case "emergency":
      return t("Emergency");
  }
}

/**
 * Why the controller does nothing now: switched off, a dialog open, another window in front. `null` = it works.
 * Lock is not a reason: it stops changes, never the commands of the evening (what it stops on the keyboard says so by itself).
 */
export type PadBlock = "off" | "dialog" | "background";

export function padBlock(s: { on: boolean; dialog: boolean; focused: boolean }): PadBlock | null {
  if (!s.on) return "off";
  if (s.dialog) return "dialog";
  if (!s.focused) return "background";
  return null;
}
