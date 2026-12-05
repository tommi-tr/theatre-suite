/**
 * Axis lock of the stage drags: while X, Y or Z is held down (alone, no Ctrl/Alt, not while typing in a field), that
 * coordinate of what is being dragged stays where it is and only the others change. Hold X to move a light (or where it
 * points) only in depth and height, Z to keep the height, X + Y to change only the height… Several can be held together.
 * Pure state + window listeners, installed once; the views subscribe to know when to start the drag again from where it is.
 */

export type Axis = "x" | "y" | "z";

const held = new Set<Axis>();
const listeners = new Set<() => void>();
let installed = false;

const typing = (el: EventTarget | null) => !!(el as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");

function axisOf(e: KeyboardEvent): Axis | null {
  if (e.code === "KeyX") return "x";
  if (e.code === "KeyY") return "y";
  if (e.code === "KeyZ") return "z";
  return null;
}

const emit = () => {
  for (const l of listeners) l();
};

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("keydown", (e) => {
    const a = axisOf(e);
    if (!a || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || held.has(a)) return;
    held.add(a);
    emit();
  });
  window.addEventListener("keyup", (e) => {
    const a = axisOf(e);
    if (a && held.delete(a)) emit();
  });
  // Leaving the window (Alt Tab) would leave a key "held" for ever.
  window.addEventListener("blur", () => {
    if (!held.size) return;
    held.clear();
    emit();
  });
}

/** The axes held now. */
export function lockedAxes(): ReadonlySet<Axis> {
  install();
  return held;
}

/** Called whenever the held axes change; returns the unsubscribe. */
export function onAxisLock(fn: () => void): () => void {
  install();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** `to` with the held axes put back to the values of `base`. */
export function applyLock<T extends { x: number; y: number; z: number }>(to: T, base: { x: number; y: number; z: number }, locked: ReadonlySet<Axis> = held): T {
  if (!locked.size) return to;
  return { ...to, x: locked.has("x") ? base.x : to.x, y: locked.has("y") ? base.y : to.y, z: locked.has("z") ? base.z : to.z };
}

/** Test helper: sets the held axes (no keyboard). */
export function _setHeld(axes: Axis[]) {
  held.clear();
  for (const a of axes) held.add(a);
  emit();
}
