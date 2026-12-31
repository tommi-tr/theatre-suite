import { padButtonName, readPadLayout, readPadMap, type PadButton, type PadKind, type PadLayout, type TFunc } from "@theatre-suite/core";
import type { PadUse } from "@theatre-suite/light-code";

/**
 * The game controller in Granvelo: which command each button gives, the same in Banco and in Show. One button, one command,
 * no combinations. The controller itself (finding it, reading it, its events) is in `packages/core/gamepad`; what the
 * commands do is in `modes/pad/engine.ts`.
 */

export const PAD_ACTIONS = [
  "go",
  "solo",
  "group",
  "reset",
  "save",
  "lightPrev",
  "lightNext",
  "memoryPrev",
  "memoryNext",
  "faderUp",
  "faderDown",
  "faderPrev",
  "faderNext",
  "white",
  "fine",
  "back",
  "pause",
  "top",
  "blackout",
  "ftb",
  "emergency",
] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];
export type PadMap = Record<PadAction, PadButton | null>;

export const DEFAULT_PAD_MAP: PadMap = {
  go: "cross",
  solo: "triangle",
  group: "circle",
  reset: "square",
  save: "options",
  lightPrev: "l1",
  lightNext: "r1",
  memoryPrev: "l2",
  memoryNext: "r2",
  faderUp: "up",
  faderDown: "down",
  faderPrev: "left",
  faderNext: "right",
  white: "l3",
  fine: "r3",
  // The other commands of the evening have no button until one is chosen in the Settings.
  back: null,
  pause: null,
  top: null,
  blackout: null,
  ftb: null,
  emergency: null,
};

/** GO and Emergency always answer: a dynamic memory played with the controller cannot take their button. */
export const keepsButton = (a: PadAction) => a === "go" || a === "emergency";

/** The letter of the Emergency: a dynamic memory never gets it (the GO is the space bar). */
export const KEPT_KEYS: readonly string[] = ["e"];

/** Is it a letter or the arrows, and not something of the controller? */
export const isKey = (u: PadUse) => /^([a-z]|arrows)$/.test(u);
const byMouse = (u: PadUse) => u === "mouse" || u === "click";

/**
 * What a dynamic memory is played with, in words: "○, J, right stick, arrows". Only what can be used now: `pad` = there
 * is a controller, `stage` = there is the drawing of the stage for the mouse. When nothing can, everything is said.
 */
export function padUsesText(t: TFunc, uses: readonly PadUse[], now: { pad: boolean; stage: boolean }, kind?: PadKind): string {
  const words: Record<string, string> = { leftStick: t("left stick"), rightStick: t("right stick"), arrows: t("arrow keys"), mouse: t("mouse on the stage"), click: t("click on the stage") };
  const usable = uses.filter((u) => (byMouse(u) ? now.stage : isKey(u) || now.pad));
  return (usable.length ? usable : uses).map((u) => words[u] ?? (isKey(u) ? u.toUpperCase() : padButtonName(u as PadButton, kind))).join(", ");
}

/** They change the whole stage at once, or lose the place in the show: held for one second (rule of the suite). */
const HELD: readonly PadAction[] = ["top", "blackout", "ftb", "emergency"];
/** They overwrite something: held for half a second, so that a touch does nothing. */
const HELD_SHORT: readonly PadAction[] = ["save", "reset"];
/** They last as long as the button is down. */
const WHILE: readonly PadAction[] = ["solo", "group", "faderUp", "faderDown"];

export const SHORT_HOLD_MS = 500;
export type PadPress = "press" | "hold" | "short" | "while";
export const padPress = (a: PadAction): PadPress => (HELD.includes(a) ? "hold" : HELD_SHORT.includes(a) ? "short" : WHILE.includes(a) ? "while" : "press");

export const normalizePadMap = (raw: unknown): PadMap => readPadMap(raw, DEFAULT_PAD_MAP);

/** The map with only the commands of one kind of hold (each kind has its own listener, with its own time). */
export const padMapOf = (map: PadMap, short: boolean): PadMap => Object.fromEntries(PAD_ACTIONS.map((a) => [a, (padPress(a) === "short") === short ? map[a] : null])) as PadMap;

export type PadSpeed = "slow" | "normal" | "fast";
/** Metres per second of the lit spot with the stick fully tilted. */
export const SPOT_SPEEDS: Record<PadSpeed, number> = { slow: 0.8, normal: 1.8, fast: 3.6 };
/** Degrees per second of a head turned by hand while it is calibrated (nobody knows yet where its spot is). */
export const PAD_SPEEDS: Record<PadSpeed, number> = { slow: 25, normal: 50, fast: 95 };
/** Fine movements: this many times slower. */
export const FINE = 12;

export const COLOUR_EDGE = 0.35;

/** Where on the colour wheel the stick is: up = red, clockwise; the further from the centre, the fuller the colour. */
export function stickColour(x: number, y: number): { hue: number; sat: number } | null {
  const d = Math.hypot(x, y);
  if (d < COLOUR_EDGE) return null;
  return { hue: (Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1, sat: Math.min(1, (d - COLOUR_EDGE + 0.12) / 0.6) };
}

/** Learned layouts, by the id the browser gives to the controller. */
export function normalizePadLayouts(raw: unknown): Record<string, PadLayout> {
  const out: Record<string, PadLayout> = {};
  if (raw && typeof raw === "object")
    for (const [id, v] of Object.entries(raw).slice(0, 20)) {
      const l = readPadLayout(v);
      if (l) out[id] = l;
    }
  return out;
}

export function padActionLabel(t: TFunc, a: PadAction): string {
  switch (a) {
    case "go":
      return "GO";
    case "solo":
      return t("Only this light");
    case "group":
      return t("Only its group");
    case "reset":
      return t("Fader to minimum / maximum");
    case "save":
      return t("Save the memory");
    case "lightPrev":
      return t("Light before");
    case "lightNext":
      return t("Next light");
    case "memoryPrev":
      return t("Memory before");
    case "memoryNext":
      return t("Next memory");
    case "faderUp":
      return t("Fader up");
    case "faderDown":
      return t("Fader down");
    case "faderPrev":
      return t("Fader before");
    case "faderNext":
      return t("Next fader");
    case "white":
      return t("White: optical, neutral, cold");
    case "fine":
      return t("Fine movements on/off");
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

/** One line on what the command does (the instructions). */
export function padActionHelp(t: TFunc, a: PadAction): string {
  switch (a) {
    case "go":
      return t("The next memory of the sequence starts, with its times.");
    case "solo":
      return t("While you hold it: only the current light, white at full. When you let go everything is as before.");
    case "group":
      return t("While you hold it: only the group of the current light, white at full, everything else dark. When you let go everything is as before.");
    case "reset":
      return t("Hold it: a fader at the minimum goes to the maximum, one at the maximum goes to the minimum; from halfway to the minimum (pan and tilt to the middle). On “Point” it frees the head.");
    case "save":
      return t("Hold it: saves the memory and the lights blink twice. With no memory on stage it makes a new one.");
    case "lightPrev":
    case "lightNext":
      return t("Goes through the lights, in the order of their numbers.");
    case "memoryPrev":
    case "memoryNext":
      return t("Desk: puts the memory on stage; after the last one it starts a new one. Show: chooses the memory the next GO will play.");
    case "faderUp":
    case "faderDown":
      return t("Moves the current fader. Hold it to go faster. On “Point” it chooses the point of the stage.");
    case "faderPrev":
    case "faderNext":
      return t("Chooses the fader of the current light.");
    case "white":
      return t("Click the left stick: optical, neutral, cold white, one after the other.");
    case "fine":
      return t("Click the right stick: slow and precise movements, until you click it again.");
    case "back":
      return t("Back to the memory before.");
    case "pause":
      return t("Stops the transition where it is, or goes on.");
    case "top":
      return t("Hold it: the first memory is ready again.");
    case "blackout":
      return t("Hold it: everything dark at once; again to come back.");
    case "ftb":
      return t("Hold it: slowly down to dark; again to come back.");
    case "emergency":
      return t("Hold it: the emergency lights; again to go back to the show.");
  }
}

/**
 * Why the controller does nothing now: switched off, a dialog open, another window in front. `null` = it works.
 * Lock is not a reason: it stops changes, never the commands of the evening (what it stops says so by itself).
 */
export type PadBlock = "off" | "dialog" | "background";

export function padBlock(s: { on: boolean; dialog: boolean; focused: boolean }): PadBlock | null {
  if (!s.on) return "off";
  if (s.dialog) return "dialog";
  if (!s.focused) return "background";
  return null;
}

/** A button given to a command (or taken from it), the other commands lose it. */
export const usualPad = (map: PadMap): boolean => PAD_ACTIONS.every((a) => map[a] === DEFAULT_PAD_MAP[a]);
