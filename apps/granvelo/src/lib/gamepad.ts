import { create } from "zustand";

/**
 * PlayStation controller (in development): the buttons of a game controller connected by USB or Bluetooth, read with
 * the browser's Gamepad API (WebView2 knows DualShock 4 and DualSense with the "standard" layout). Off by default
 * (Settings → General). Only the buttons this module is told about do something; held buttons fire once.
 *
 * Standard layout: 0 = ✕ (cross), 1 = ○ (circle), 2 = □ (square), 3 = △ (triangle), 8 = Share/Create, 9 = Options,
 * 12–15 = arrows up, down, left, right.
 */

export type PadButton = "cross" | "circle" | "square" | "triangle" | "options" | "up" | "down" | "left" | "right";

const INDEX: Record<number, PadButton> = { 0: "cross", 1: "circle", 2: "square", 3: "triangle", 9: "options", 12: "up", 13: "down", 14: "left", 15: "right" };

interface PadStore {
  /** Name of the controller seen (null = none). */
  name: string | null;
  /** Is it a PlayStation controller (Sony)? */
  playstation: boolean;
  /** The last button pressed, to check it in the Settings. */
  last: PadButton | null;
}

export const usePad = create<PadStore>(() => ({ name: null, playstation: false, last: null }));

/** Is this the name of a Sony controller (DualShock 4, DualSense, vendor 054c)? */
export const isPlayStation = (id: string): boolean => /054c|dualshock|dualsense|wireless controller|playstation/i.test(id);

/** Which buttons became pressed between two readings (pure: tested). */
export function newlyPressed(before: readonly boolean[], now: readonly boolean[]): PadButton[] {
  const out: PadButton[] = [];
  now.forEach((p, i) => {
    if (p && !before[i] && INDEX[i]) out.push(INDEX[i]);
  });
  return out;
}

/**
 * Starts reading the controller while `enabled()` says so; `onButton` gets every new press. Returns the stop function.
 * Reads 30 times a second only while a controller is connected.
 */
export function startGamepad(enabled: () => boolean, onButton: (b: PadButton) => void): () => void {
  if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return () => {};
  let before: boolean[] = [];
  let timer: number | null = null;
  const read = () => {
    const pads = [...navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected);
    const pad = pads.find((p) => isPlayStation(p.id)) ?? pads[0] ?? null;
    const st = usePad.getState();
    const name = pad ? pad.id : null;
    if (name !== st.name) usePad.setState({ name, playstation: !!pad && isPlayStation(pad.id) });
    if (!pad) {
      before = [];
      return;
    }
    const now = pad.buttons.map((b) => b.pressed);
    const pressed = newlyPressed(before, now);
    before = now;
    if (!pressed.length) return;
    usePad.setState({ last: pressed[pressed.length - 1] });
    if (enabled()) for (const b of pressed) onButton(b);
  };
  const start = () => {
    if (timer === null) timer = window.setInterval(read, 33);
  };
  const stop = () => {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  };
  const onConnect = () => start();
  const onDisconnect = () => {
    read();
    if (![...navigator.getGamepads()].some((p) => p?.connected)) stop();
  };
  window.addEventListener("gamepadconnected", onConnect);
  window.addEventListener("gamepaddisconnected", onDisconnect);
  if ([...navigator.getGamepads()].some((p) => p?.connected)) start();
  return () => {
    stop();
    window.removeEventListener("gamepadconnected", onConnect);
    window.removeEventListener("gamepaddisconnected", onDisconnect);
  };
}
