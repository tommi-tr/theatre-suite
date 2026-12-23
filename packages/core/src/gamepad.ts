import { useSyncExternalStore } from "react";

/**
 * Game controllers (PlayStation DualShock 4 / DualSense first, any other pad with the standard layout too), read with
 * the web Gamepad API (WebView2, WKWebView and WebKitGTK all have it). No drawing here: the glyphs of the buttons are
 * `PadGlyph` in packages/ui.
 *
 * - `createPadTracker`: from raw readings to press / hold / release events (pure, tested).
 * - `createPadMonitor`: finds the controller, polls it, gives its state to the interface and the events to who listens.
 * - `pads`: the monitor of the app (one poll, however many listen); `usePadState()` in React.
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

export type PadKind = "dualsense" | "dualshock" | "playstation" | "xbox" | "generic";

/** What controller this is, from the name the browser gives ("… (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"). */
export function padKind(id: string): PadKind {
  if (/xbox|xinput|045e/i.test(id)) return "xbox";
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

/** What is written on a button, as text (for tooltips, menus and messages). */
export const padButtonName = (b: PadButton, kind: PadKind = "playstation"): string => (kind === "xbox" ? XBOX_NAMES[b] : undefined) ?? PS_NAMES[b];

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
/* The monitor                                                          */
/* ------------------------------------------------------------------ */

export interface PadInfo {
  id: string;
  kind: PadKind;
  /** Name for people. */
  name: string;
  playstation: boolean;
  /** The browser knows its layout; when false the buttons may be in another order. */
  standard: boolean;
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

export function createPadMonitor(src: PadSource = browserSource): PadMonitor {
  let state = NONE;
  let current: string | null = null;
  const watchers = new Set<() => void>();
  const listeners = new Map<PadListener, PadTracker>();
  let stopTimer: (() => void) | null = null;
  let stopEvents: (() => void) | null = null;

  /** The PlayStation controller if there is one, otherwise the first. */
  const find = (): Gamepad | null => {
    const all = src.pads().filter((p): p is Gamepad => !!p && p.connected);
    return all.find((p) => isPlayStation(p.id)) ?? all[0] ?? null;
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
      for (const t of listeners.values()) t.reset();
    }
    if (!p) {
      if (state !== NONE) set(NONE);
      stopTimer?.();
      stopTimer = null;
      return;
    }
    const raw = p.buttons.map((b) => b.pressed);
    const down = PAD_BUTTONS.filter((_, i) => raw[i]);
    const pressed = down.filter((b) => fresh || !state.down.includes(b));
    if (fresh || pressed.length || down.length !== state.down.length)
      set({
        pad: fresh || !state.pad ? { id: p.id, kind: padKind(p.id), name: padName(p.id), playstation: isPlayStation(p.id), standard: p.mapping === "standard", canVibrate: !!actuatorOf(p)?.playEffect } : state.pad,
        down,
        last: pressed.at(-1) ?? (fresh ? null : state.last),
      });
    const now = src.now();
    for (const [l, tracker] of [...listeners]) {
      const events = tracker.read(raw, now);
      if (!l.enabled()) {
        tracker.mute();
        continue;
      }
      for (const e of events) {
        // The action of a button may close the door for the next one (it opened a dialog).
        if (!l.enabled()) {
          tracker.mute();
          break;
        }
        l.onEvent(e);
      }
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
  };

  return {
    getState: () => state,
    subscribe(fn) {
      watchers.add(fn);
      begin();
      return () => {
        watchers.delete(fn);
        end();
      };
    },
    listen(l) {
      listeners.set(l, createPadTracker(l.holdMs));
      begin();
      return () => {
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
