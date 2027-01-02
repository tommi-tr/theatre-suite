import { useSyncExternalStore } from "react";

/**
 * Game controllers (PlayStation DualShock 4 / DualSense first, any other pad with the standard layout too), read with
 * the web Gamepad API (WebView2, WKWebView and WebKitGTK all have it). No drawing here: the glyphs of the buttons are
 * `PadGlyph` in packages/ui.
 *
 * - `createPadTracker`: from raw readings to press / hold / release events (pure, tested).
 * - `createPadMonitor`: finds the controller, polls it, gives its state to the interface and the events to who listens.
 * - `pads`: the monitor of the app (one poll, however many listen); `usePadState()` in React.
 * - `padCommands`: from the buttons to the commands of an app (its own map and its own list of actions).
 * - the sticks (`onSticks`, `pads.sticks()`) are analog, with a dead zone and a gentle start (`stickCurve`).
 *
 * Rules that hold for every app: a button already down when the controller appears, or while its listener is not
 * enabled (a dialog open, Lock on…), does nothing until it is released and pressed again.
 */

/** The buttons, in the order of the Gamepad API's "standard" layout (the position in this list is the index). */
export const PAD_BUTTONS = [
  "cross",
  "circle",
  "square",
  "triangle",
  "l1",
  "r1",
  "l2",
  "r2",
  "share",
  "options",
  "l3",
  "r3",
  "up",
  "down",
  "left",
  "right",
  "ps",
  "touchpad",
] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];

export const isPadButton = (v: unknown): v is PadButton => PAD_BUTTONS.includes(v as PadButton);

export type PadKind = "dualsense" | "dualshock" | "playstation" | "xbox" | "nintendo" | "generic";

/** What controller this is, from the name the browser gives ("… (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"). */
export function padKind(id: string): PadKind {
  if (/xbox|xinput|045e/i.test(id)) return "xbox";
  if (/nintendo|057e|joy-?con|^\s*pro controller/i.test(id)) return "nintendo";
  if (/dualsense|0ce6|0df2/i.test(id)) return "dualsense";
  if (/dualshock|05c4|09cc|0ba0/i.test(id)) return "dualshock";
  // "Wireless Controller" alone is how Windows and macOS call Sony's pads; other brands put their own name before it.
  if (/054c|playstation|^\s*wireless controller/i.test(id)) return "playstation";
  return "generic";
}

export const isPlayStation = (id: string): boolean => {
  const k = padKind(id);
  return k === "dualsense" || k === "dualshock" || k === "playstation";
};

/** A short name for people: "DualSense", "DualShock 4", "Xbox", or the browser's name without the technical part. */
export function padName(id: string): string {
  switch (padKind(id)) {
    case "dualsense":
      return "DualSense";
    case "dualshock":
      return "DualShock 4";
    case "playstation":
      return "PlayStation";
    case "xbox":
      return "Xbox";
    case "nintendo":
      return "Nintendo";
    default:
      // Chromium: "Name (Vendor: …)"; WebKit/Firefox: "054c-0ce6-Name".
      return id.replace(/\s*\(.*$/, "").replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, "").trim() || "—";
  }
}

const PS_NAMES: Record<PadButton, string> = {
  cross: "✕",
  circle: "○",
  square: "□",
  triangle: "△",
  l1: "L1",
  r1: "R1",
  l2: "L2",
  r2: "R2",
  share: "Share",
  options: "Options",
  l3: "L3",
  r3: "R3",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
  ps: "PS",
  touchpad: "Touchpad",
};
const XBOX_NAMES: Partial<Record<PadButton, string>> = { cross: "A", circle: "B", square: "X", triangle: "Y", l1: "LB", r1: "RB", l2: "LT", r2: "RT", share: "View", options: "Menu", l3: "LS", r3: "RS", ps: "Xbox", touchpad: "Share" };

/** By position, as everything here: the lower button of the four is `cross`, "B" on a Nintendo controller. */
const NINTENDO_NAMES: Partial<Record<PadButton, string>> = { cross: "B", circle: "A", square: "Y", triangle: "X", l1: "L", r1: "R", l2: "ZL", r2: "ZR", share: "−", options: "+", l3: "LS", r3: "RS", ps: "Home", touchpad: "Capture" };
const NAMES: Partial<Record<PadKind, Partial<Record<PadButton, string>>>> = { xbox: XBOX_NAMES, nintendo: NINTENDO_NAMES, dualsense: { share: "Create" } };

/** What is written on a button, as text (for tooltips, menus and messages). */
export const padButtonName = (b: PadButton, kind: PadKind = "playstation"): string => NAMES[kind]?.[b] ?? PS_NAMES[b];

/* ------------------------------------------------------------------ */
/* From readings to events                                              */
/* ------------------------------------------------------------------ */

export interface PadEvent {
  /** `press` when it goes down; `hold` once, after the hold time; `release` when it comes up. */
  type: "press" | "hold" | "release";
  button: PadButton;
  /** For how long it has been down, in milliseconds. */
  heldMs: number;
}

export const PAD_HOLD_MS = 1000;

export interface PadTracker {
  /** One reading of the buttons (true = down), at the time `now` in ms. */
  read(down: readonly boolean[], now: number): PadEvent[];
  /** The buttons down now do nothing more (no hold, no release) until they are released. */
  mute(): void;
  /** Forgets everything (controller gone): the next reading only learns what is already down. */
  reset(): void;
}

export function createPadTracker(holdMs = PAD_HOLD_MS): PadTracker {
  const held = new Map<number, { since: number; fired: boolean; muted: boolean }>();
  let first = true;
  return {
    read(down, now) {
      const out: PadEvent[] = [];
      PAD_BUTTONS.forEach((button, i) => {
        const h = held.get(i);
        if (down[i]) {
          if (!h) {
            held.set(i, { since: now, fired: false, muted: first });
            if (!first) out.push({ type: "press", button, heldMs: 0 });
          } else if (!h.muted && !h.fired && now - h.since >= holdMs) {
            h.fired = true;
            out.push({ type: "hold", button, heldMs: now - h.since });
          }
        } else if (h) {
          held.delete(i);
          if (!h.muted) out.push({ type: "release", button, heldMs: now - h.since });
        }
      });
      first = false;
      return out;
    },
    mute() {
      for (const h of held.values()) h.muted = true;
    },
    reset() {
      held.clear();
      first = true;
    },
  };
}

/* ------------------------------------------------------------------ */
/* The sticks                                                           */
/* ------------------------------------------------------------------ */

/** The two analog sticks, −1 … 1 (right and down are positive), 0 inside the dead zone. */
export interface PadSticks {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
}

export const STICKS_AT_REST: Readonly<PadSticks> = { lx: 0, ly: 0, rx: 0, ry: 0 };
/** A worn stick rests a little off centre: below this it is at rest. */
export const STICK_DEAD = 0.14;

/** One axis as a speed: nothing in the dead zone, then slow at first (fine movements) and 1 at the end of the travel. */
export function stickCurve(raw: number, dead = STICK_DEAD): number {
  const a = Math.min(1, Math.abs(raw));
  if (!Number.isFinite(raw) || a <= dead) return 0;
  const k = (a - dead) / (1 - dead);
  return Math.sign(raw) * k * k;
}

/* ------------------------------------------------------------------ */
/* Controllers whose layout the browser does not know                    */
/* ------------------------------------------------------------------ */

/** Where a button is on a controller: one of its buttons, or an axis near `value` (arrows and triggers of cheap pads). */
export type PadInput = { button: number } | { axis: number; value: number };
/** An axis of a stick; `sign` −1 when it runs the other way. */
export interface PadAxis {
  axis: number;
  sign: 1 | -1;
}
/** What was learned of a controller by pressing its buttons one at a time. A missing button does not exist on it. */
export interface PadLayout {
  buttons: Partial<Record<PadButton, PadInput>>;
  sticks: Partial<Record<keyof PadSticks, PadAxis>>;
}
export type PadRaw = { buttons: readonly boolean[]; axes: readonly number[] };

const near = (v: number | undefined, to: number) => v !== undefined && Math.abs(v - to) < 0.12;
const inputDown = (raw: PadRaw, i: PadInput): boolean => {
  if ("button" in i) return !!raw.buttons[i.button];
  const v = raw.axes[i.axis];
  if (v === undefined) return false;
  // At the end of its travel an axis counts from half way (a trigger); in between it is one position of a hat.
  if (Math.abs(i.value) > 0.95) return i.value > 0 ? v > 0.5 && v <= 1.1 : v < -0.5 && v >= -1.1;
  return near(v, i.value);
};

/** The four arrows as Windows gives them on pads it does not know: one axis, a value for each direction. */
const HAT = { up: { axis: 9, value: -1 }, right: { axis: 9, value: -0.43 }, down: { axis: 9, value: 0.14 }, left: { axis: 9, value: 0.71 } } as const;
const inOrder = (list: readonly PadButton[]): PadLayout["buttons"] => Object.fromEntries(list.map((b, button) => [b, { button }]));
/**
 * The two orders in which nearly all the controllers without a standard layout give their buttons on Windows:
 * `direct` = most USB pads (and the "D" switch of many brands), `adapter` = PlayStation 2 style pads and their adapters.
 */
export const PAD_ORDERS: Readonly<Record<"direct" | "adapter", PadLayout>> = {
  direct: {
    buttons: { ...inOrder(["square", "cross", "circle", "triangle", "l1", "r1", "l2", "r2", "share", "options", "l3", "r3", "ps", "touchpad"]), ...HAT },
    sticks: { lx: { axis: 0, sign: 1 }, ly: { axis: 1, sign: 1 }, rx: { axis: 2, sign: 1 }, ry: { axis: 5, sign: 1 } },
  },
  adapter: {
    buttons: { ...inOrder(["triangle", "circle", "cross", "square", "l2", "r2", "l1", "r1", "share", "options", "l3", "r3"]), ...HAT },
    sticks: { lx: { axis: 0, sign: 1 }, ly: { axis: 1, sign: 1 }, rx: { axis: 5, sign: 1 }, ry: { axis: 2, sign: 1 } },
  },
};
/** Ten axes with the arrows on the last one: how Windows shows a pad it does not know. */
const looksDirect = (raw: PadRaw) => raw.axes.length === 10 && raw.buttons.length >= 10;

/**
 * The reading of a controller put in the standard order with what was learned of it. `known`: the browser knows its layout
 * too, so a button that was not learned (the touchpad, Share…) still works where the browser says it is.
 */
export function applyPadLayout(raw: PadRaw, l: PadLayout, known = false): { buttons: boolean[]; axes: number[] } {
  const taken = new Set(Object.values(l.buttons).flatMap((i) => ("button" in i ? [i.button] : [])));
  const down = (b: PadButton, i: number) => (l.buttons[b] ? inputDown(raw, l.buttons[b]) : known && !taken.has(i) && !!raw.buttons[i]);
  const axis = (k: keyof PadSticks) => {
    const a = l.sticks[k];
    return a ? (raw.axes[a.axis] ?? 0) * a.sign : 0;
  };
  // Some hats say two arrows at once with a value in between: only the learned positions count.
  return { buttons: PAD_BUTTONS.map(down), axes: [axis("lx"), axis("ly"), axis("rx"), axis("ry")] };
}

/** What the learner has to say at each reading. */
export interface PadLearnState {
  /** What was just given, once per press. */
  got: PadInput | null;
  /** What is moving now (to show that something arrives), null = nothing. */
  now: PadInput | null;
  /** Ready for a press: false while the button of the step before is still down. */
  ready: boolean;
}

/** An axis (a trigger, a hat) must stay where it is for this long; a button counts at once, however short the tap. */
const AXIS_SETTLE_MS = 60;
/** Half way an axis may still be travelling (a trigger pulled slowly), or be a position of a hat: a little longer. */
const HALFWAY_SETTLE_MS = 150;
/** At rest for this long: what is seen now is "nothing pressed". */
const LEARN_REST_MS = 120;
/** A pad that never rests (worn sticks, a button that reads as always pressed) is taken as it is after this long. */
const LEARN_PATIENCE_MS = 900;
const LEARN_NOISE = 0.15;

/**
 * Reads a controller while the person presses its buttons one at a time. `read` is called at every reading; `next` when
 * another button is asked: the one just pressed has to come up first. It copes with quick taps, sticks that tremble,
 * buttons stuck down, triggers that rest at −1 and hats that rest outside −1…1.
 */
export function createPadLearner() {
  let rest: PadRaw | null = null;
  let low: number[] = [];
  let high: number[] = [];
  let since = -1;
  let started = -1;
  let before: PadRaw | null = null;
  let axis: { input: { axis: number; value: number }; at: number; far: number } | null = null;
  let given = false;

  const next = () => {
    rest = before = axis = null;
    since = started = -1;
    low = [];
    high = [];
    given = false;
  };

  const read = (now: PadRaw, at: number, what: "button" | "stick"): PadLearnState => {
    if (started < 0) started = since = at;
    if (!rest) {
      const same = before && before.buttons.length === now.buttons.length && now.buttons.every((b, i) => b === before!.buttons[i]);
      const steady = same && now.axes.every((v, i) => Math.abs(v - (before!.axes[i] ?? 0)) < LEARN_NOISE);
      if (!steady) since = at;
      before = { buttons: [...now.buttons], axes: [...now.axes] };
      low = now.axes.map((v, i) => Math.min(v, low[i] ?? v));
      high = now.axes.map((v, i) => Math.max(v, high[i] ?? v));
      const calm = at - since >= LEARN_REST_MS && !now.buttons.some(Boolean);
      if (!calm && at - started < LEARN_PATIENCE_MS) return { got: null, now: null, ready: false };
      // Steady: the reading now. Never steady: everything it did meanwhile counts as rest.
      if (calm) {
        low = [...now.axes];
        high = [...now.axes];
      }
      rest = before;
      return { got: null, now: null, ready: true };
    }
    const base = rest;
    // For a stick only the axes count (pushing it may press its button too).
    const b = what === "stick" ? -1 : now.buttons.findIndex((d, i) => d && !base.buttons[i]);
    if (b >= 0) {
      const got = given ? null : { button: b };
      given = true;
      axis = null;
      return { got, now: { button: b }, ready: true };
    }
    // A button stuck down at first, then released, is a button like the others from now on.
    if (now.buttons.some((d, i) => !d && base.buttons[i])) rest = { ...base, buttons: base.buttons.map((d, i) => d && !!now.buttons[i]) };
    let best: { axis: number; value: number } | null = null;
    let most = 0.55;
    now.axes.forEach((v, i) => {
      const d = Math.max((low[i] ?? 0) - v, v - (high[i] ?? 0));
      if (d > most) {
        most = d;
        best = { axis: i, value: Math.round(v * 100) / 100 };
      }
    });
    const seen = best as { axis: number; value: number } | null;
    if (!seen) {
      // Let go before it settled: a quick tap on a trigger counts too.
      const got = axis && !given ? axis.input : null;
      axis = null;
      given = !!got;
      return { got, now: got, ready: true };
    }
    if (!axis || axis.input.axis !== seen.axis || Math.abs(axis.input.value - seen.value) >= 0.12) {
      // On the way back the furthest point stays the one that counts.
      if (axis && axis.input.axis === seen.axis && most < axis.far) return { got: null, now: seen, ready: true };
      axis = { input: seen, at, far: most };
    }
    const got = !given && at - axis.at >= (what === "stick" || Math.abs(axis.input.value) > 0.95 ? AXIS_SETTLE_MS : HALFWAY_SETTLE_MS) ? axis.input : null;
    if (got) given = true;
    return { got, now: seen, ready: true };
  };
  return { read, next };
}

/** Do two readings mean the same place on the controller? */
export const samePadInput = (a: PadInput, b: PadInput): boolean => ("button" in a ? "button" in b && a.button === b.button : "axis" in b && a.axis === b.axis && Math.abs(a.value - b.value) < 0.12);

/** A layout read from the settings: what is not valid is dropped; null when nothing is left. */
export function readPadLayout(v: unknown): PadLayout | null {
  const o = v && typeof v === "object" ? (v as { buttons?: Record<string, unknown>; sticks?: Record<string, unknown> }) : {};
  const int = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 64;
  const out: PadLayout = { buttons: {}, sticks: {} };
  for (const b of PAD_BUTTONS) {
    const i = o.buttons?.[b] as { button?: unknown; axis?: unknown; value?: unknown } | undefined;
    if (!i || typeof i !== "object") continue;
    if (int(i.button)) out.buttons[b] = { button: i.button };
    else if (int(i.axis) && typeof i.value === "number" && Number.isFinite(i.value)) out.buttons[b] = { axis: i.axis, value: i.value };
  }
  for (const k of ["lx", "ly", "rx", "ry"] as const) {
    const a = o.sticks?.[k] as { axis?: unknown; sign?: unknown } | undefined;
    if (a && typeof a === "object" && int(a.axis)) out.sticks[k] = { axis: a.axis, sign: a.sign === -1 ? -1 : 1 };
  }
  return Object.keys(out.buttons).length ? out : null;
}

/** With an unknown layout only the first stick is trusted: the other axes may be triggers, which rest at −1. */
const readSticks = (axes: readonly number[], standard: boolean): PadSticks => ({
  lx: stickCurve(axes[0] ?? 0),
  ly: stickCurve(axes[1] ?? 0),
  rx: standard ? stickCurve(axes[2] ?? 0) : 0,
  ry: standard ? stickCurve(axes[3] ?? 0) : 0,
});
const sameSticks = (a: PadSticks, b: PadSticks) => a.lx === b.lx && a.ly === b.ly && a.rx === b.rx && a.ry === b.ry;
const resting = (s: PadSticks) => sameSticks(s, STICKS_AT_REST);

/* ------------------------------------------------------------------ */
/* The monitor                                                          */
/* ------------------------------------------------------------------ */

export interface PadInfo {
  id: string;
  kind: PadKind;
  /** Name for people. */
  name: string;
  playstation: boolean;
  /** Its layout is known (by the browser, or learned); when false the buttons may be in another order. */
  standard: boolean;
  /** Its layout was learned by pressing its buttons (`setLayouts`). */
  learned: boolean;
  /** The browser itself knows its layout. */
  known: boolean;
  canVibrate: boolean;
}

export interface PadState {
  /** The controller in use, null = none seen. */
  pad: PadInfo | null;
  /** The buttons down now. */
  down: readonly PadButton[];
  /** The last button pressed since the controller appeared. */
  last: PadButton | null;
}

export interface PadListener {
  /** May this listener act now? Read at every poll: a button pressed while it says no never acts, not even afterwards. */
  enabled: () => boolean;
  onEvent: (e: PadEvent) => void;
  /** After how long a button held down gives `hold` (default 1 s). */
  holdMs?: number;
  /** The sticks moved. Always told when they are back at rest, also because the listener was disabled or the controller went away. */
  onSticks?: (s: PadSticks) => void;
  /** The buttons down were made void: the listener was disabled, or the controller went away. No `release` follows. */
  onMuted?: () => void;
}

export interface PadVibration {
  ms?: number;
  /** 0–1: the heavy and the light motor. */
  strong?: number;
  weak?: number;
}

export interface PadMonitor {
  getState(): PadState;
  /** Called when the state changes. */
  subscribe(fn: () => void): () => void;
  listen(l: PadListener): () => void;
  /** Where the sticks are now (not in the state: they move all the time). */
  sticks(): PadSticks;
  /** Where the sticks really are, −1 … 1, without dead zone nor curve (for a direction, e.g. on a colour wheel). */
  stickPositions(): PadSticks;
  /** How far L2 and R2 are pulled, 0–1 (only 0 or 1 where they are plain buttons). */
  triggers(): { l2: number; r2: number };
  /** The controller as the browser gives it, in its own order (to learn its layout); null = none. */
  raw(): (PadRaw & { id: string }) | null;
  /** The layouts learned, by the id of the controller: they come before the one of the browser. */
  setLayouts(layouts: Readonly<Record<string, PadLayout>>): void;
  /** The kind chosen by the person (names and drawing of the buttons); null = recognised by itself. */
  setKind(kind: PadKind | null): void;
  /** A short vibration, where the controller and the system can do it. */
  vibrate(v?: PadVibration): void;
}

/** What the monitor needs from the browser (replaced in the tests). */
export interface PadSource {
  pads(): (Gamepad | null)[];
  now(): number;
  every(ms: number, fn: () => void): () => void;
  onConnection(fn: () => void): () => void;
}

const POLL_MS = 20;
/** A button held this long on another controller makes it the one in use. */
const TAKE_OVER_MS = 150;
const NONE: PadState = { pad: null, down: [], last: null };

type Actuator = { playEffect?: (type: string, p: Record<string, number>) => Promise<unknown> };
const actuatorOf = (p: Gamepad): Actuator | null => (p as unknown as { vibrationActuator?: Actuator | null }).vibrationActuator ?? null;

const browserSource: PadSource = {
  pads: () => {
    try {
      return typeof navigator !== "undefined" && typeof navigator.getGamepads === "function" ? [...navigator.getGamepads()] : [];
    } catch {
      return []; // blocked by a permission policy
    }
  },
  now: () => performance.now(),
  every: (ms, fn) => {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
  onConnection: (fn) => {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("gamepadconnected", fn);
    window.addEventListener("gamepaddisconnected", fn);
    return () => {
      window.removeEventListener("gamepadconnected", fn);
      window.removeEventListener("gamepaddisconnected", fn);
    };
  },
};

const NO_PULL = { l2: 0, r2: 0 };
/** How far a trigger is pulled: its button may say it, or an axis that rests at the other end. */
function pullOf(p: Gamepad, layout: PadLayout | null, down: readonly boolean[], b: "l2" | "r2"): number {
  const at = PAD_BUTTONS.indexOf(b);
  if (!down[at] && !layout && !p.buttons[at]?.value) return 0;
  const i = layout?.buttons[b] ?? { button: at };
  if ("axis" in i) {
    const v = p.axes?.[i.axis] ?? 0;
    return Math.abs(i.value) > 0.95 ? Math.min(1, Math.max(0, (v * Math.sign(i.value) + 1) / 2)) : down[at] ? 1 : 0;
  }
  return p.buttons[i.button]?.value || (down[at] ? 1 : 0);
}

export function createPadMonitor(src: PadSource = browserSource): PadMonitor {
  let state = NONE;
  let current: string | null = null;
  let sticks: PadSticks = STICKS_AT_REST;
  let positions: PadSticks = STICKS_AT_REST;
  let pulls = NO_PULL;
  let layouts: Readonly<Record<string, PadLayout>> = {};
  let chosen: PadKind | null = null;
  const watchers = new Set<() => void>();
  interface Entry {
    tracker: PadTracker;
    /** What this listener was last told of the sticks. */
    told: PadSticks;
    /** It heard of a button going down that has not come up yet. */
    pressed: Set<PadButton>;
  }
  const listeners = new Map<PadListener, Entry>();
  const tellSticks = (l: PadListener, e: Entry, s: PadSticks) => {
    if (!l.onSticks || sameSticks(e.told, s)) return;
    e.told = s;
    l.onSticks(s);
  };
  /** Nothing of this listener goes on: buttons down are void, the sticks are at rest for it. */
  const silence = (l: PadListener, e: Entry) => {
    e.tracker.mute();
    tellSticks(l, e, STICKS_AT_REST);
    if (!e.pressed.size) return;
    e.pressed.clear();
    l.onMuted?.();
  };
  let stopTimer: (() => void) | null = null;
  let stopEvents: (() => void) | null = null;

  let used: { key: string } | null = null;
  let asking: { key: string; since: number } | null = null;
  /** Controllers seen with nothing pressed: one with a button stuck down since the start never takes the place of another. */
  const quiet = new Set<string>();

  /**
   * The controller in use: at first the PlayStation one, or the first of the list. Windows may also list things nobody
   * holds (a virtual pad, a receiver): when a button is held on another one while the one in use is still, that is it.
   */
  const find = (): Gamepad | null => {
    const all = src.pads().filter((p): p is Gamepad => !!p && p.connected);
    const keyOf = (p: Gamepad) => `${p.index}:${p.id}`;
    const pressing = (p: Gamepad) => p.buttons.some((b) => b.pressed);
    const mine = all.find((p) => keyOf(p) === used?.key) ?? all.find((p) => isPlayStation(p.id)) ?? all[0] ?? null;
    used = mine && { key: keyOf(mine) };
    const other = mine && !pressing(mine) ? all.find((p) => p !== mine && pressing(p) && quiet.has(keyOf(p))) : undefined;
    for (const p of all) if (!pressing(p)) quiet.add(keyOf(p));
    if (!other) {
      asking = null;
      return mine;
    }
    const key = keyOf(other);
    const now = src.now();
    if (asking?.key !== key) asking = { key, since: now };
    if (now - asking.since < TAKE_OVER_MS) return mine;
    asking = null;
    used = { key };
    return other;
  };
  const set = (s: PadState) => {
    state = s;
    for (const w of [...watchers]) w();
  };

  const poll = () => {
    const p = find();
    const key = p ? `${p.index}:${p.id}` : null;
    const fresh = key !== current;
    if (fresh) {
      current = key;
      for (const [l, e] of [...listeners]) {
        silence(l, e);
        e.tracker.reset();
      }
    }
    if (!p) {
      sticks = positions = STICKS_AT_REST;
      pulls = NO_PULL;
      if (state !== NONE) set(NONE);
      stopTimer?.();
      stopTimer = null;
      return;
    }
    const learned = layouts[p.id];
    const read = { buttons: p.buttons.map((b) => b.pressed), axes: [...(p.axes ?? [])] };
    const known = p.mapping === "standard";
    const standard = !!learned || known;
    const layout = learned ?? (!known && looksDirect(read) ? PAD_ORDERS.direct : null);
    const { buttons: raw, axes } = layout ? applyPadLayout(read, layout, known) : read;
    const down = PAD_BUTTONS.filter((_, i) => raw[i]);
    const pressed = down.filter((b) => fresh || !state.down.includes(b));
    if (fresh || pressed.length || down.length !== state.down.length)
      set({
        pad: fresh || !state.pad ? { id: p.id, kind: chosen ?? padKind(p.id), name: padName(p.id), playstation: isPlayStation(p.id), standard, learned: !!learned, known, canVibrate: !!actuatorOf(p)?.playEffect } : state.pad,
        down,
        last: pressed.at(-1) ?? (fresh ? null : state.last),
      });
    const now = src.now();
    sticks = readSticks(axes, standard || !!layout);
    positions = { lx: axes[0] ?? 0, ly: axes[1] ?? 0, rx: standard || layout ? (axes[2] ?? 0) : 0, ry: standard || layout ? (axes[3] ?? 0) : 0 };
    pulls = { l2: pullOf(p, layout, raw, "l2"), r2: pullOf(p, layout, raw, "r2") };
    for (const [l, entry] of [...listeners]) {
      const events = entry.tracker.read(raw, now);
      let open = l.enabled();
      for (const e of events) {
        // The action of a button may close the door for the next one (it opened a dialog).
        if (!open) break;
        if (e.type === "press") entry.pressed.add(e.button);
        else if (e.type === "release") entry.pressed.delete(e.button);
        l.onEvent(e);
        open = l.enabled();
      }
      if (open) tellSticks(l, entry, resting(sticks) ? STICKS_AT_REST : sticks);
      else silence(l, entry);
    }
  };

  /** Polls only while someone is interested and a controller is there. */
  const wake = () => {
    poll();
    if (current !== null && !stopTimer) stopTimer = src.every(POLL_MS, poll);
  };
  const begin = () => {
    if (stopEvents) return;
    stopEvents = src.onConnection(wake);
    wake();
  };
  const end = () => {
    if (watchers.size || listeners.size) return;
    stopTimer?.();
    stopEvents?.();
    stopTimer = stopEvents = null;
    current = null;
    state = NONE;
    sticks = positions = STICKS_AT_REST;
    pulls = NO_PULL;
  };

  return {
    getState: () => state,
    sticks: () => sticks,
    stickPositions: () => positions,
    triggers: () => pulls,
    raw: () => {
      const p = find();
      return p && { id: p.id, buttons: p.buttons.map((b) => b.pressed), axes: [...(p.axes ?? [])] };
    },
    setLayouts(next) {
      layouts = next;
      // Read it again as a controller just found: what is down now must be released first.
      current = null;
      if (watchers.size || listeners.size) wake();
    },
    setKind(kind) {
      if (kind === chosen) return;
      chosen = kind;
      current = null;
      if (watchers.size || listeners.size) wake();
    },
    subscribe(fn) {
      watchers.add(fn);
      begin();
      return () => {
        watchers.delete(fn);
        end();
      };
    },
    listen(l) {
      listeners.set(l, { tracker: createPadTracker(l.holdMs), told: STICKS_AT_REST, pressed: new Set() });
      begin();
      return () => {
        const e = listeners.get(l);
        if (e) silence(l, e);
        listeners.delete(l);
        end();
      };
    },
    vibrate({ ms = 120, strong = 0.5, weak = 0.5 } = {}) {
      const p = find();
      const a = p ? actuatorOf(p) : null;
      try {
        void a?.playEffect?.("dual-rumble", { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {});
      } catch {
        /* not on this system */
      }
    },
  };
}

/** The controllers of this app. */
export const pads: PadMonitor = createPadMonitor();

/** The controller connected and its buttons, live. */
export function usePadState(monitor: PadMonitor = pads): PadState {
  return useSyncExternalStore(monitor.subscribe, monitor.getState, monitor.getState);
}

/**
 * One button, one action: gives `button` to `action` and takes it away from the action that had it.
 * `null` leaves the action without a button.
 */
export function assignPad<A extends string>(map: Record<A, PadButton | null>, action: A, button: PadButton | null): Record<A, PadButton | null> {
  const out = { ...map };
  if (button) for (const a of Object.keys(out) as A[]) if (out[a] === button) out[a] = null;
  out[action] = button;
  return out;
}

/** The action of a button, if any. */
export const padAction = <A extends string>(map: Record<A, PadButton | null>, button: PadButton): A | null => (Object.keys(map) as A[]).find((a) => map[a] === button) ?? null;

/** Reads a saved map: unknown buttons are dropped, missing actions take the default, no button is used twice. */
export function readPadMap<A extends string>(raw: unknown, defaults: Record<A, PadButton | null>): Record<A, PadButton | null> {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = {} as Record<A, PadButton | null>;
  const used = new Set<PadButton>();
  const take = (a: A, b: PadButton | null) => {
    out[a] = b && !used.has(b) ? b : null;
    if (out[a]) used.add(out[a]);
  };
  const actions = Object.keys(defaults) as A[];
  // First what the person chose, then the defaults on the buttons left.
  for (const a of actions) if (r[a] === null || isPadButton(r[a])) take(a, r[a] as PadButton | null);
  for (const a of actions) if (!(a in out)) take(a, defaults[a]);
  return Object.fromEntries(actions.map((a) => [a, out[a]])) as Record<A, PadButton | null>;
}

/* ------------------------------------------------------------------ */
/* From buttons to commands                                             */
/* ------------------------------------------------------------------ */

/**
 * How a button gives its command: `press` at once; `hold` after the button was held for `PAD_HOLD_MS` (what changes the
 * whole stage); `while` for as long as it is down (it ends when the button comes up, or when it can no longer act).
 */
export type PadActionKind = "press" | "hold" | "while";

export type PadMeaning<A extends string> = {
  action: A;
  /** `run` the command; `hold`: the button of a held command went down (show how much is left); `end`: it came up. */
  what: "run" | "hold" | "end";
};

/** What an event of the controller means for an app. */
export function padMeaning<A extends string>(map: Record<A, PadButton | null>, kind: (a: A) => PadActionKind, e: PadEvent): PadMeaning<A> | null {
  const action = padAction(map, e.button);
  if (!action) return null;
  const k = kind(action);
  if (e.type === "release") return k === "press" ? null : { action, what: "end" };
  if (e.type === "hold") return k === "hold" ? { action, what: "run" } : null;
  return { action, what: k === "hold" ? "hold" : "run" };
}

export interface PadCommands<A extends string> {
  /** May the controller act now? */
  enabled: () => boolean;
  map: () => Record<A, PadButton | null>;
  kind: (a: A) => PadActionKind;
  run: (a: A) => void;
  /** A `while` command ends. */
  end?: (a: A) => void;
  /** The button of a held command went down (for the bar that fills up), null = no longer. */
  onHold?: (h: { action: A; button: PadButton } | null) => void;
  onSticks?: (s: PadSticks) => void;
  /** How long a `hold` command asks for (default `PAD_HOLD_MS`). */
  holdMs?: number;
}

/** Gives the commands of an app from its controller, until the returned function is called. */
export function padCommands<A extends string>(o: PadCommands<A>, monitor: PadMonitor = pads): () => void {
  let holding: PadButton | null = null;
  /** The `while` commands running, by button: they end with that button even if the map changed meanwhile. */
  const active = new Map<PadButton, A>();
  const setHold = (h: { action: A; button: PadButton } | null) => {
    if (!h && !holding) return;
    holding = h?.button ?? null;
    o.onHold?.(h);
  };
  return monitor.listen({
    enabled: o.enabled,
    holdMs: o.holdMs,
    onSticks: o.onSticks,
    onMuted: () => {
      setHold(null);
      const ending = [...active.values()];
      active.clear();
      for (const a of ending) o.end?.(a);
    },
    onEvent: (e) => {
      if (e.type === "release") {
        const a = active.get(e.button);
        if (a !== undefined) {
          active.delete(e.button);
          return o.end?.(a);
        }
      }
      const m = padMeaning(o.map(), o.kind, e);
      if (m?.what === "hold") return setHold({ action: m.action, button: e.button });
      if (holding === e.button) setHold(null);
      if (m?.what !== "run") return;
      if (o.kind(m.action) === "while") active.set(e.button, m.action);
      o.run(m.action);
    },
  });
}
