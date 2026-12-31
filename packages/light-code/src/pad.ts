/**
 * The game controller for the dynamic memories: what it gives now, and what an effect remembers of it since it started
 * (where a knob was left, when a button was pressed, how fast somebody is tapping).
 *
 * The interface sends only what the controller is doing (`PadInput`); every effect on stage keeps its own `PadState`,
 * moved at every frame, so a memory always starts the same way. `crates/dmx-engine/src/pad.rs` is an exact mirror, and
 * `vectors.json` is run by both.
 */

/** The buttons a code can name, in the order of the bits of `PadInput.down`. The names are those of a PlayStation controller. */
export const PAD_WORDS = ["cross", "circle", "square", "triangle", "l1", "r1", "l2", "r2", "share", "options", "l3", "r3", "up", "down", "left", "right"] as const;
export type PadWord = (typeof PAD_WORDS)[number];
/** The two sticks and the two triggers. */
export const STICK_WORDS = ["left", "right"] as const;
export const TRIGGER_WORDS = ["l2", "r2"] as const;

export interface PadInput {
  /** Left and right stick, across and up: −1 … 1, right and up are positive, 0 at rest. */
  sticks: [number, number, number, number];
  /** L2 and R2, 0–1. */
  triggers: [number, number];
  /** One bit for each button of `PAD_WORDS` that is down. */
  down: number;
}

export const PAD_AT_REST: PadInput = { sticks: [0, 0, 0, 0], triggers: [0, 0], down: 0 };

/** What the node "pad" reads, by its number `v`; for the buttons, add the position in `PAD_WORDS`. */
export const PAD = {
  stick: 0, // + 0…3: where the stick is
  trigger: 4, // + 0…1
  kept: 6, // + 0…3: −1 … 1, moved by the stick and left where it is
  hue: 10, // + 0…1: the last direction of the stick on the colour wheel, 0–1; −1 = not touched yet
  held: 100, // 1 while the button is down
  since: 200, // seconds since it was pressed
  up: 300, // seconds since it was let go
  count: 400, // how many times it was pressed
  gap: 500, // seconds between the last two presses that made a rhythm; 0 = none yet
} as const;

/** "Never pressed": a very long time ago. */
export const NEVER = 1e6;
/** How much of the travel (−1 … 1) a second does, with the stick fully tilted. */
const TRAVEL = 1.2;
/** From here on a stick points at a colour. */
const POINTS = 0.5;
/** Two presses further apart than this are not a rhythm. */
const RHYTHM = 3;

/** How a program reads the controller. */
export type PadReader = (v: number) => number;

/** Nobody touches it, or there is none. */
export const NO_PAD: PadReader = (v) => (v >= PAD.since && v < PAD.count ? NEVER : v === PAD.hue || v === PAD.hue + 1 ? -1 : 0);

const BUTTONS = PAD_WORDS.length;

export class PadState {
  private now = 0;
  private input: PadInput = PAD_AT_REST;
  private kept = [0, 0, 0, 0];
  private hue = [-1, -1];
  /** Only the buttons pressed after the effect started. */
  private held = 0;
  private at = new Array<number>(BUTTONS).fill(-NEVER);
  private up = new Array<number>(BUTTONS).fill(-NEVER);
  private count = new Array<number>(BUTTONS).fill(0);
  private gap = new Array<number>(BUTTONS).fill(0);

  /** `input` = what the controller is doing when the effect starts: a button already down does not count. */
  constructor(now: number, input: PadInput = PAD_AT_REST) {
    this.now = now;
    this.input = input;
  }

  /** Time goes on, with the sticks where they are. */
  advance(now: number): void {
    const dt = now - this.now;
    if (!(dt > 0)) return;
    this.now = now;
    for (let k = 0; k < 4; k++) {
      const s = this.input.sticks[k];
      if (s) this.kept[k] = Math.max(-1, Math.min(1, this.kept[k] + s * Math.abs(s) * TRAVEL * dt));
    }
  }

  /** The controller did something. */
  set(input: PadInput): void {
    const before = this.input.down;
    this.input = input;
    for (let b = 0; b < BUTTONS; b++) {
      const bit = 1 << b;
      if (input.down & bit && !(before & bit)) {
        const gap = this.now - this.at[b];
        if (gap <= RHYTHM) this.gap[b] = gap;
        this.at[b] = this.now;
        this.count[b]++;
        this.held |= bit;
      } else if (!(input.down & bit) && this.held & bit) {
        this.held &= ~bit;
        this.up[b] = this.now;
      }
    }
    for (let k = 0; k < 2; k++) {
      const [x, y] = [input.sticks[k * 2], input.sticks[k * 2 + 1]];
      if (Math.sqrt(x * x + y * y) < POINTS) continue;
      // Up = red, then clockwise, as when the stick chooses a colour on the desk.
      const turn = Math.atan2(x, y) / (Math.PI * 2);
      this.hue[k] = turn < 0 ? turn + 1 : turn;
    }
  }

  readonly read: PadReader = (v) => {
    if (v < PAD.trigger) return this.input.sticks[v] ?? 0;
    if (v < PAD.kept) return this.input.triggers[v - PAD.trigger] ?? 0;
    if (v < PAD.hue) return this.kept[v - PAD.kept] ?? 0;
    if (v < PAD.held) return this.hue[v - PAD.hue] ?? 0;
    const b = v % 100;
    if (b >= BUTTONS) return 0;
    if (v < PAD.since) return this.held & (1 << b) ? 1 : 0;
    if (v < PAD.up) return Math.min(NEVER, this.now - this.at[b]);
    if (v < PAD.count) return Math.min(NEVER, this.now - this.up[b]);
    if (v < PAD.gap) return this.count[b];
    return this.gap[b];
  };
}

/** Somebody who is not there: the sticks go round, the triggers breathe, a button is pressed now and then. For previews. */
export const pretendPad =
  (t: number): PadReader =>
  (v) => {
    const every = 1.6;
    const k = Math.floor(t / every);
    const age = t - k * every;
    const round = (t / 9) * Math.PI * 2;
    const press = 0.7;
    if (v < PAD.trigger) return (v % 2 ? Math.cos(round) : Math.sin(round)) * 0.9;
    if (v < PAD.kept) return 0.5 - 0.5 * Math.cos(t * 1.1 + v);
    if (v < PAD.hue) return v % 2 ? Math.cos(round) : Math.sin(round);
    if (v < PAD.held) return (t / 9) % 1;
    if (v < PAD.since) return age < press ? 1 : 0;
    if (v < PAD.up) return age;
    if (v < PAD.count) return age >= press ? age - press : k > 0 ? age + every - press : NEVER;
    if (v < PAD.gap) return k + 1;
    return k > 0 ? every / 2 : 0;
  };

/** What of the controller a program uses: "circle", "left stick"… (`Program.pad`). */
export type PadUse = PadWord | "leftStick" | "rightStick";

export function padUse(v: number): PadUse {
  if (v < PAD.trigger) return v < 2 ? "leftStick" : "rightStick";
  if (v < PAD.kept) return v === PAD.trigger ? "l2" : "r2";
  if (v < PAD.hue) return v < PAD.kept + 2 ? "leftStick" : "rightStick";
  if (v < PAD.held) return v === PAD.hue ? "leftStick" : "rightStick";
  return PAD_WORDS[v % 100];
}
