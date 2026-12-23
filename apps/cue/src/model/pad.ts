import { readPadMap, type PadActionKind, type PadButton, type TFunc } from "@theatre-suite/core";

/**
 * The game controller in Cue: which button gives which command (13_cue.md, "Controller PlayStation"). Finding and
 * reading the controller is `packages/core/gamepad`; the commands are those of the keyboard (show/commands.ts).
 */

export const PAD_ACTIONS = ["go", "back", "standbyNext", "standbyPrev", "pageNext", "pagePrev", "pause", "preset", "blank", "volumeUp", "volumeDown", "reserve", "stopAudio", "blackout", "fadeToBlack", "emergency"] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];
export type PadMap = Record<PadAction, PadButton | null>;

/**
 * The usual layout: the GO under the thumb and nothing dangerous next to it; the arrows move in the show; the shoulder
 * buttons change the stage only when held.
 */
export const DEFAULT_PAD_MAP: PadMap = {
  go: "cross",
  back: "circle",
  standbyNext: "down",
  standbyPrev: "up",
  pageNext: "right",
  pagePrev: "left",
  pause: "square",
  preset: "triangle",
  blank: "r1",
  volumeUp: null,
  volumeDown: null,
  reserve: "l1",
  stopAudio: "share",
  blackout: "l2",
  fadeToBlack: "r2",
  emergency: "options",
};

/** These change the whole stage at once: the button must be held for a second. */
const HELD: readonly PadAction[] = ["stopAudio", "blackout", "fadeToBlack", "emergency"];

export const padKindOf = (a: PadAction): PadActionKind => (a === "reserve" ? "while" : HELD.includes(a) ? "hold" : "press");

/** In Prepara the controller moves in the script and nothing else: it never fires. */
const IN_PREPARE: readonly PadAction[] = ["standbyNext", "standbyPrev", "pageNext", "pagePrev"];
export const padWorksIn = (a: PadAction, mode: string): boolean => mode === "show" || (mode === "prepare" && IN_PREPARE.includes(a));

export const normalizePadMap = (raw: unknown): PadMap => readPadMap(raw, DEFAULT_PAD_MAP);

export const samePadMap = (a: PadMap, b: PadMap): boolean => PAD_ACTIONS.every((x) => a[x] === b[x]);

/** The stick that scrolls the script. */
export type PadStick = "left" | "right" | "off";

export function padActionLabel(t: TFunc, a: PadAction): string {
  switch (a) {
    case "go":
      return "GO";
    case "back":
      return t("Back");
    case "standbyNext":
      return t("Next standby");
    case "standbyPrev":
      return t("Previous standby");
    case "pageNext":
      return t("Next page");
    case "pagePrev":
      return t("Previous page");
    case "pause":
      return t("Pause");
    case "preset":
      return t("Preset");
    case "blank":
      return t("Blank");
    case "volumeUp":
      return t("Volume +");
    case "volumeDown":
      return t("Volume −");
    case "reserve":
      return t("Reserve the GO");
    case "stopAudio":
      return t("Stop audio");
    case "blackout":
      return "Blackout";
    case "fadeToBlack":
      return "Fade to black";
    case "emergency":
      return t("Emergency");
  }
}

export type PadBlock = "off" | "mode" | "dialog" | "unavailable" | "background";

/**
 * Why the controller does nothing now; `null` = it works. The same rules as the keys: Lock does not stop it (it is what
 * Lock is for), a window open or the secondary "Non disponibile" do.
 */
export function padBlock(s: { on: boolean; mode: string; dialog: boolean; unavailable: boolean; focused: boolean }): PadBlock | null {
  if (!s.on) return "off";
  if (s.mode !== "show" && s.mode !== "prepare") return "mode";
  if (s.dialog) return "dialog";
  if (s.unavailable) return "unavailable";
  if (!s.focused) return "background";
  return null;
}

/** Views per second at the end of the stick's travel: a page of script in about a second and a half. */
export const STICK_VIEWS_PER_SEC = 1.3;
/** How far the script moves in `dtSec` with the stick at `v` (already with its gentle start), in px. */
export const stickScrollPx = (v: number, viewHeight: number, dtSec: number): number => v * STICK_VIEWS_PER_SEC * viewHeight * Math.min(0.1, Math.max(0, dtSec));
