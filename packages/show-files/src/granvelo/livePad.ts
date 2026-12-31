import { STICK_DEAD, type PadButton, type PadMonitor, type PadSticks } from "@theatre-suite/core";
import { PAD_AT_REST, PAD_WORDS, type PadInput, type PadUse } from "@theatre-suite/light-code";
import { liveKeys } from "./liveKeys";

/**
 * The hands on the dynamic memories on stage (`strike([circle, j])`, `follow()`…), for Granvelo and Cue: the game
 * controller here, the keyboard and the mouse in liveKeys.ts.
 *
 * While such a memory is on stage it has the buttons, the letters and the sticks its code uses: they do not give their
 * usual command. Except the ones that must always answer (GO and Emergency): those keep theirs, and the code does not
 * get it.
 */

export type { PadUse } from "@theatre-suite/light-code";

/** A position without the wear of a stick around the centre, −1 … 1, in even steps (it is sent only when it changes). */
function clean(raw: number): number {
  const a = Math.min(1, Math.abs(raw));
  if (!Number.isFinite(raw) || a <= STICK_DEAD) return 0;
  return (Math.sign(raw) * Math.round(((a - STICK_DEAD) / (1 - STICK_DEAD)) * 100)) / 100;
}

/** What the controller is doing, as the code wants it: up is positive. `not` = buttons the code does not get. */
export function readPad(monitor: Pick<PadMonitor, "getState" | "stickPositions">, not: readonly (PadButton | null)[] = []): PadInput {
  const s = monitor.stickPositions();
  const down = monitor.getState().down.reduce((m, b) => {
    const k = not.includes(b) ? -1 : (PAD_WORDS as readonly string[]).indexOf(b);
    return k < 0 ? m : m | (1 << k);
  }, 0);
  return { ...PAD_AT_REST, sticks: [clean(s.lx), -clean(s.ly) || 0, clean(s.rx), -clean(s.ry) || 0, 0, 0], down };
}

const same = (a: PadInput, b: PadInput) => a.down === b.down && a.keys === b.keys && a.sticks.every((v, i) => v === b.sticks[i]) && a.mouse.every((v, i) => v === b.mouse[i]);

export interface LivePad {
  monitor: PadMonitor;
  /** What the memory on stage uses. */
  uses: () => readonly PadUse[];
  /** May the hands act now? When not, nobody is touching anything. */
  may: () => boolean;
  /** Is the controller switched on? */
  pad: () => boolean;
  /** The buttons that keep their command, and the letters. */
  kept: () => readonly (PadButton | null)[];
  keptKeys: () => readonly string[];
  send: (p: PadInput) => void;
}

const EVERY_MS = 20;

/** Sends what the hands do to the lights, when it changes, until the returned function is called. */
export function startLivePad(o: LivePad): () => void {
  // Somebody must be interested, or the controller is not read.
  const stop = o.monitor.subscribe(() => {});
  let told = PAD_AT_REST;
  /** Buttons that were down while it could not act: they count from the next press. */
  let void_ = readPad(o.monitor).down;
  const tell = (p: PadInput) => {
    if (same(p, told)) return;
    told = p;
    o.send(p);
  };
  const look = () => {
    const now = readPad(o.monitor, o.kept());
    if (!o.may() || !o.pad()) void_ = now.down;
    if (!o.may()) return tell(PAD_AT_REST);
    void_ &= now.down;
    const { arrows, keys, mouse } = liveKeys.now();
    const [lx, ly, rx, ry] = o.pad() ? now.sticks : PAD_AT_REST.sticks;
    tell({ sticks: [lx, ly, rx, ry, ...arrows], down: now.down & ~void_, keys, mouse });
  };
  // A touch may be shorter than the wait between two looks.
  const rest = liveKeys.start({ uses: o.uses, may: o.may, kept: o.keptKeys, changed: look });
  const timer = setInterval(look, EVERY_MS);
  return () => {
    clearInterval(timer);
    rest();
    stop();
    tell(PAD_AT_REST);
  };
}

/** The commands of the buttons, without the buttons the memory on stage has taken. `keeps`: this command never gives its button. */
export function freeButtons<A extends string>(map: Record<A, PadButton | null>, uses: readonly PadUse[], keeps: (a: A) => boolean): Record<A, PadButton | null> {
  if (!uses.length) return map;
  return Object.fromEntries((Object.entries(map) as [A, PadButton | null][]).map(([a, b]) => [a, b && !keeps(a) && uses.includes(b) ? null : b])) as Record<A, PadButton | null>;
}

/** The buttons of the commands that never give theirs. */
export const keptButtons = <A extends string>(map: Record<A, PadButton | null>, keeps: (a: A) => boolean): PadButton[] => (Object.entries(map) as [A, PadButton | null][]).flatMap(([a, b]) => (b && keeps(a) ? [b] : []));

/** The sticks, without the ones the memory on stage has taken. */
export const freeSticks = (s: PadSticks, uses: readonly PadUse[]): PadSticks =>
  uses.includes("leftStick") || uses.includes("rightStick") ? { ...s, ...(uses.includes("leftStick") ? { lx: 0, ly: 0 } : {}), ...(uses.includes("rightStick") ? { rx: 0, ry: 0 } : {}) } : s;
