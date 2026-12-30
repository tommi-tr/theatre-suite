import { create } from "zustand";
import type { TFunc } from "@theatre-suite/core";
import { useUi } from "../store/ui";
import { SIDES, closeSide, openSide, type Side } from "./link";

/**
 * Which side windows are open (0 = closed; the number changes every time one starts, also when it only reloads, so that
 * it is told everything again), and the one that has the keyboard.
 */
export const useSide = create<{ open: Record<Side, number>; focused: Side | null }>(() => ({ open: { guide: 0, stage: 0 }, focused: null }));

const title = (t: TFunc, s: Side) => (s === "guide" ? t("Controller instructions") : t("Live stage"));

export function showSide(t: TFunc, s: Side) {
  openSide(s, `${title(t, s)} · Granvelo`).catch((e) => useUi.getState().showToast(t("The window could not be opened: {error}", { error: String(e) }), "error"));
}
export function toggleSide(t: TFunc, s: Side) {
  if (useSide.getState().open[s]) void closeSide(s).catch(() => {});
  else showSide(t, s);
}
export const closeSides = () => SIDES.forEach((s) => useSide.getState().open[s] && void closeSide(s).catch(() => {}));

/** Is the person working in Granvelo, in whatever window of it? */
export const appFocused = () => document.hasFocus() || useSide.getState().focused !== null;
