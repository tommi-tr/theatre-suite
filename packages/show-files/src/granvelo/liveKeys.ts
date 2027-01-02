import { CLICK, KEY_WORDS, PAD_AT_REST, type PadUse } from "@theatre-suite/light-code";

/**
 * The keyboard and the mouse for the dynamic memory on stage: the letters and the arrows its code uses, and the mouse
 * on the drawing of the stage. They are taken before anything else in the window sees them (`listen`, called once when
 * the app starts), so while the memory is on stage a letter does not give its usual command too.
 */

type KeyLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "target" | "preventDefault" | "stopImmediatePropagation">;

interface Wanted {
  uses: () => readonly PadUse[];
  may: () => boolean;
  /** The letters that keep their command. */
  kept: () => readonly string[];
  changed: () => void;
}

/** An arrow is all or nothing: this much of a stick, the pace of somebody who walks. */
const ARROW = 0.7;
const ARROWS: Record<string, [axis: 0 | 1, way: 1 | -1]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 1], ArrowDown: [1, -1] };

const writing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");

export function createLiveKeys() {
  let wanted: Wanted | null = null;
  const held = new Set<string>();
  let click = false;
  let mouse = PAD_AT_REST.mouse;

  const clear = () => {
    const any = held.size > 0 || click;
    held.clear();
    click = false;
    if (any) wanted?.changed();
  };
  const name = (e: KeyLike) => (e.key in ARROWS ? e.key : e.key.toLowerCase());
  const takes = (e: KeyLike): boolean => {
    if (!wanted || e.ctrlKey || e.metaKey || e.altKey || writing(e.target) || !wanted.may()) return false;
    if (e.key in ARROWS) return wanted.uses().includes("arrows");
    return /^[a-z]$/i.test(e.key) && wanted.uses().includes(name(e)) && !wanted.kept().includes(name(e));
  };
  const mine = (e: KeyLike) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  return {
    /** One memory at a time plays: until the returned function is called. */
    start(w: Wanted): () => void {
      clear();
      wanted = w;
      return () => {
        if (wanted !== w) return;
        wanted = null;
        clear();
      };
    },
    down(e: KeyLike) {
      if (!takes(e)) return;
      mine(e);
      if (e.repeat || held.has(name(e))) return;
      held.add(name(e));
      wanted!.changed();
    },
    up(e: KeyLike) {
      if (!held.delete(name(e))) return;
      mine(e);
      wanted?.changed();
    },
    clear,
    /** Does the memory on stage want the mouse on the drawing of the stage? */
    wantsMouse: (uses: readonly PadUse[]) => uses.includes("mouse") || uses.includes("click"),
    /** The mouse on the drawing of the stage with its button down, 0–1 (see `PadInput.mouse`; `depth` null = not said), or let go. */
    drag(at: { x: number; depth: number | null; up: number } | null) {
      if (!wanted?.may()) return clear();
      click = !!at;
      const cut = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
      if (at) mouse = [cut(at.x), at.depth === null ? -1 : cut(at.depth), cut(at.up)];
      wanted.changed();
    },
    now() {
      const arrows: [number, number] = [0, 0];
      let keys = click ? 1 << CLICK : 0;
      for (const k of held) {
        const a = ARROWS[k];
        if (a) arrows[a[0]] += a[1] * ARROW;
        else keys |= 1 << KEY_WORDS.indexOf(k);
      }
      return { arrows, keys, mouse };
    },
    listen(w: Window) {
      w.addEventListener("keydown", (e) => this.down(e), true);
      w.addEventListener("keyup", (e) => this.up(e), true);
      w.addEventListener("blur", clear);
    },
  };
}

export const liveKeys = createLiveKeys();
