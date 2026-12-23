/**
 * The pictures a layer keeps in the page: the one on screen, the one that is leaving, the next ones already loaded.
 * A picture loaded in advance is the same element that then goes on screen, so the GO finds it ready.
 */
import type { DrawItem, LayerState } from "./state";
import type { Transition } from "./types";

export interface StackEntry {
  /** Identity of the element in the page. */
  uid: number;
  item: DrawItem | null;
  /** Key of the cue; `null` = loaded in advance, hidden. */
  key: number | null;
  transition: Transition;
  at: number;
}

const CUT: Transition = { type: "cut", duration: 0 };

export function syncStack(stack: StackEntry[], layer: LayerState | null, preload: DrawItem[], newUid: () => number): StackEntry[] {
  let live = stack.filter((e) => e.key !== null);
  let waiting = stack.filter((e) => e.key === null);
  const top = live[live.length - 1];
  if (!layer) live = [];
  else if (top?.key === layer.key) live = live.map((e) => (e === top ? { ...e, item: layer.item, at: layer.at } : e));
  else {
    const ready = layer.item ? waiting.find((e) => e.item?.id === layer.item!.id && e.item.url === layer.item!.url) : undefined;
    waiting = waiting.filter((e) => e !== ready);
    live = [...live, { uid: ready?.uid ?? newUid(), item: layer.item, key: layer.key, transition: layer.transition, at: layer.at }];
  }
  // Never more than two pictures on their way out: with quick GOs the oldest goes at once.
  live = live.slice(-3);
  waiting = preload.map((item) => {
    const old = waiting.find((e) => e.item?.id === item.id && e.item.url === item.url);
    return old ? { ...old, item } : { uid: newUid(), item, key: null, transition: CUT, at: 0 };
  });
  return [...live, ...waiting];
}

/** The transition of `uid` is over: what was under it goes. */
export function settle(stack: StackEntry[], uid: number): StackEntry[] {
  const i = stack.findIndex((e) => e.uid === uid);
  return i < 0 ? stack : stack.filter((e, k) => k >= i || e.key === null).filter((e) => e.item !== null || e.key === null || e.uid === uid);
}

/** Position in a video (seconds in the file) `elapsed` seconds after it came in. `over`: past the end. */
export function videoClock(play: { in: number; out: number | null; speed: number; end: "hold" | "black" | "loop" }, duration: number, elapsed: number): { position: number; over: boolean; left: number | null } {
  const end = play.out ?? (duration > 0 ? duration : Infinity);
  const length = end - play.in;
  const t = Math.max(0, elapsed) * play.speed;
  if (!Number.isFinite(length) || length <= 0) return { position: play.in + t, over: false, left: null };
  if (play.end === "loop") return { position: play.in + (t % length), over: false, left: null };
  return { position: Math.min(end, play.in + t), over: t >= length, left: Math.max(0, length - t) / play.speed };
}

/** Fades of a video: `sound` 0–1 at `elapsed` seconds, `picture` 0–1 (only when it ends in black). */
export function videoEnvelope(play: { fadeIn: number; fadeOut: number; end: "hold" | "black" | "loop" }, elapsed: number, left: number | null): { sound: number; picture: number } {
  const up = play.fadeIn > 0 ? Math.min(1, Math.max(0, elapsed) / play.fadeIn) : 1;
  const down = left === null ? 1 : play.fadeOut > 0 ? Math.min(1, left / play.fadeOut) : left > 0 ? 1 : 0;
  return { sound: up * down, picture: play.end === "black" ? down : 1 };
}
