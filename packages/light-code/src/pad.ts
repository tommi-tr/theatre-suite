/**
 * The hands that play a dynamic memory: the game controller, the letters and the arrows of the keyboard, the mouse on
 * the drawing of the stage. What they do now, and what an effect remembers of them since it started (when a button was
 * pressed, how fast somebody is tapping).
 *
 * The interface sends only what the hands are doing (`PadInput`); every effect on stage keeps its own `PadState`, so a
 * memory always starts the same way. `crates/dmx-engine/src/pad.rs` is an exact mirror, and `vectors.json` is run by both.
 */

/** The buttons of the controller, in the order of the bits of `PadInput.down`. The names are those of a PlayStation controller. */
export const PAD_WORDS = ["cross", "circle", "square", "triangle", "l1", "r1", "l2", "r2", "share", "options", "l3", "r3", "up", "down", "left", "right"] as const;
export type PadWord = (typeof PAD_WORDS)[number];
/** The keys, in the order of the bits of `PadInput.keys`: the letters, and the click on the drawing of the stage. */
export const KEY_WORDS: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz", "click"];
export const CLICK = 26;
/** Everything that can be pressed. */
export const BUTTON_WORDS: readonly string[] = [...PAD_WORDS, ...KEY_WORDS];
/** What moves in two directions: the two sticks, the arrows of the keyboard, the mouse dragged on the stage. */
export const STICK_WORDS = ["left", "right", "arrows", "mouse"] as const;
/** The place of the mouse in `STICK_WORDS`. */
export const MOUSE = 3;

export interface PadInput {
  /** Left stick, right stick and arrows, each across and up: −1 … 1, right and up are positive, 0 at rest. */
  sticks: [number, number, number, number, number, number];
  /** One bit for each button of `PAD_WORDS` that is down. */
  down: number;
  /** One bit for each of `KEY_WORDS` that is down. */
  keys: number;
  /**
   * Where the mouse is on the drawing of the stage while its button is down, 0–1: from the left, from the front (−1 = the
   * drawing does not say it: the stage seen from the audience) and how high in the picture.
   */
  mouse: [x: number, depth: number, up: number];
}

export const PAD_AT_REST: PadInput = { sticks: [0, 0, 0, 0, 0, 0], down: 0, keys: 0, mouse: [0, -1, 0] };

/** What the node "pad" reads, by its number `v`; for the buttons, add the position in `BUTTON_WORDS`. */
export const PAD = {
  stick: 0, // + 0…5: where the stick is
  mouse: 6, // + 0…2: where the mouse is; + 3: 1 while it is dragged
  held: 100, // 1 while the button is down
  since: 200, // seconds since it was pressed
  up: 300, // seconds since it was let go
  count: 400, // how many times it was pressed
  gap: 500, // seconds between the last two presses that made a rhythm; 0 = none yet
} as const;

/** "Never pressed": a very long time ago. */
export const NEVER = 1e6;
/** Two presses further apart than this are not a rhythm. */
const RHYTHM = 3;

/** How a program reads the hands. */
export type PadReader = (v: number) => number;

/** Nobody touches anything. */
export const NO_PAD: PadReader = (v) => (v >= PAD.since && v < PAD.count ? NEVER : 0);

const BUTTONS = BUTTON_WORDS.length;
const FROM_KEYS = PAD_WORDS.length;
const isDown = (p: PadInput, b: number) => ((b < FROM_KEYS ? p.down >>> b : p.keys >>> (b - FROM_KEYS)) & 1) === 1;

export class PadState {
  private now = 0;
  private input: PadInput = PAD_AT_REST;
  /** Only the buttons pressed after the effect started. */
  private held = new Array<boolean>(BUTTONS).fill(false);
  private at = new Array<number>(BUTTONS).fill(-NEVER);
  private up = new Array<number>(BUTTONS).fill(-NEVER);
  private count = new Array<number>(BUTTONS).fill(0);
  private gap = new Array<number>(BUTTONS).fill(0);

  /** `input` = what the hands are doing when the effect starts: a button already down does not count. */
  constructor(now: number, input: PadInput = PAD_AT_REST) {
    this.now = now;
    this.input = input;
  }

  advance(now: number): void {
    if (now > this.now) this.now = now;
  }

  /** The hands did something. */
  set(input: PadInput): void {
    const before = this.input;
    this.input = input;
    for (let b = 0; b < BUTTONS; b++) {
      const down = isDown(input, b);
      if (down && !isDown(before, b)) {
        const gap = this.now - this.at[b];
        if (gap <= RHYTHM) this.gap[b] = gap;
        this.at[b] = this.now;
        this.count[b]++;
        this.held[b] = true;
      } else if (!down && this.held[b]) {
        this.held[b] = false;
        this.up[b] = this.now;
      }
    }
  }

  readonly read: PadReader = (v) => {
    if (v < PAD.mouse) return this.input.sticks[v] ?? 0;
    if (v < PAD.mouse + 3) return this.input.mouse[v - PAD.mouse];
    if (v === PAD.mouse + 3) return this.held[FROM_KEYS + CLICK] ? 1 : 0;
    const b = v % 100;
    if (v < PAD.held || b >= BUTTONS) return 0;
    if (v < PAD.since) return this.held[b] ? 1 : 0;
    if (v < PAD.up) return Math.min(NEVER, this.now - this.at[b]);
    if (v < PAD.count) return Math.min(NEVER, this.now - this.up[b]);
    if (v < PAD.gap) return this.count[b];
    return this.gap[b];
  };
}

/** What a program uses of the hands: "circle", "leftStick", "k"… (`Program.pad`). */
export type PadUse = string;
const STICK_USES: readonly PadUse[] = ["leftStick", "rightStick", "arrows", "mouse"];

export const padUse = (v: number): PadUse => (v < PAD.held ? STICK_USES[Math.min(MOUSE, Math.floor(v / 2))] : BUTTON_WORDS[v % 100]);

const ofPad = (u: PadUse) => u === "leftStick" || u === "rightStick" || (PAD_WORDS as readonly string[]).includes(u);
const ofMouse = (u: PadUse) => u === "mouse" || u === "click";

/** What a code uses, one list for each device it can be played with; a single empty list when it is not played by hand. */
export function byDevice(uses: readonly PadUse[]): PadUse[][] {
  const lists = [uses.filter(ofPad), uses.filter((u) => !ofPad(u) && !ofMouse(u)), uses.filter(ofMouse)].filter((l) => l.length);
  return lists.length ? lists : [[]];
}

/**
 * Somebody who is not there, for previews: a stick goes round, a button is pressed now and then. One pair of hands: what
 * several devices can do together (`uses`) is done by the controller alone, or else by the keyboard, or by the mouse.
 */
export function pretendPad(uses: readonly PadUse[] = []): (t: number) => PadReader {
  const byPad = !uses.length || uses.some(ofPad);
  const byMouse = !byPad && !uses.includes("arrows") && uses.includes("mouse");
  const presses = (b: number) => (byPad ? b < FROM_KEYS : b >= FROM_KEYS);
  const every = 1.6;
  const press = 0.7;
  return (t) => (v) => {
    const k = Math.floor(t / every);
    const age = t - k * every;
    const round = (t / 9) * Math.PI * 2;
    if (v < 6) return v < 4 === byPad ? (v % 2 ? Math.cos(round) : Math.sin(round)) * 0.9 : 0;
    if (v < PAD.held) return byMouse ? (v === PAD.mouse + 3 ? 1 : 0.5 + 0.4 * (v === PAD.mouse ? Math.sin(round) : Math.cos(round))) : 0;
    if (!presses(v % 100)) return NO_PAD(v);
    if (v < PAD.since) return age < press ? 1 : 0;
    if (v < PAD.up) return age;
    if (v < PAD.count) return age >= press ? age - press : k > 0 ? age + every - press : NEVER;
    if (v < PAD.gap) return k + 1;
    return k > 0 ? every / 2 : 0;
  };
}
