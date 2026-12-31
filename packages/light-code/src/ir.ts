import { aimChannels, aimHead, writeAim, type Aim, type PanTilt } from "./aim";
import { NO_PAD, PAD_AT_REST, PadState, padUse, type PadInput, type PadReader, type PadUse } from "./pad";

/**
 * What the code of a dynamic memory becomes before it reaches the lights: a flat list of small operations on numbers
 * ("nodes", each one reading nodes before it) and, for some DMX channels, the node that gives their value (0–1).
 *
 * The compiler (compile.ts) turns every function of the language — fire, television, sin… — into these operations, so
 * the engine that drives the lights (`crates/dmx-engine/src/fx.rs`) knows only this short list and never has to change
 * when a new effect is added. This file is the reference; the Rust one mirrors it, and `vectors.json` is run by both.
 *
 * Everything is a pure function of the time since the memory started (`t`), of the sound and of the hands that play
 * (pad.ts), except two: "sum", which adds up along the way (`t * speed` with a speed that changes while it plays must go
 * faster from there on, not jump to where it would be if it had always been that fast), and "move", a value pushed by a
 * stick that stays where it is left. "Random" is a hash of a seed and a number: the same moment always gives the same
 * light, on any computer.
 */

export type Op =
  | "k" // a constant (v)
  | "t" // seconds since the memory started
  | "snd" // the sound: v = 0 level, 1 bass, 2 mid, 3 treble, 4 beat (1 on the beat, then falls), 5 number of beats
  | "pad" // the hands: v says what of them (see PAD in pad.ts)
  | "sum" // (x) → how much x adds up to in time, a second of 1 = 1; v = its place in `Play.sums`
  | "move" // (speed, start, jump, to) → 0 … 1: it leaves from `start`, moves by `speed` a second, and is `to` while `jump` is not 0; v = its place in `Play.moves`
  | "add"
  | "sub"
  | "mul"
  | "div" // by zero = 0
  | "mod" // always 0 … b; by zero = 0
  | "pow"
  | "min"
  | "max"
  | "lt" // 1 if a < b, else 0
  | "le"
  | "eq"
  | "if" // a ≠ 0 ? b : c
  | "abs"
  | "floor"
  | "sin"
  | "cos"
  | "exp"
  | "rnd" // (seed, k) → 0 … 1, always the same for the same two whole numbers
  | "noise"; // (seed, x) → 0 … 1, moving gently from rnd(seed, 1) to rnd(seed, 2)… as x grows

export interface Node {
  o: Op;
  /** Nodes it reads (always before it in the list). */
  a?: number[];
  /** Value of a constant; which sound for "snd", what of the hands for "pad", which place for "sum" and "move". */
  v?: number;
}

export interface Out {
  /** DMX channel, 0-based. */
  ch: number;
  /** Node with its value, 0–1 (cut there if it goes beyond). */
  n: number;
}

export interface Program {
  nodes: Node[];
  outs: Out[];
  /** The moving heads that follow a point; missing = none. */
  aims?: Aim[];
  /** Some node listens to the sound. */
  sound: boolean;
  /** What it uses of the controller, the keyboard and the mouse; missing = nothing. */
  pad?: PadUse[];
}

/** Every channel a program moves. */
export const programChannels = (p: Pick<Program, "outs" | "aims">): number[] => [...p.outs.map((o) => o.ch), ...(p.aims ?? []).flatMap(aimChannels)];

export interface Sound {
  level: number;
  bass: number;
  mid: number;
  treble: number;
  beat: number;
  beats: number;
}

export const SILENCE: Sound = { level: 0, bass: 0, mid: 0, treble: 0, beat: 0, beats: 0 };

/** A song that is not there, 120 beats a minute: for previews, where nothing is being listened to. */
export function pretendSound(t: number): Sound {
  const beats = Math.floor(t * 2) + 1;
  const age = t * 2 - Math.floor(t * 2);
  const beat = Math.exp(-age * 2.8);
  const mid = 0.35 + 0.35 * noise(7001, t * 3);
  const treble = 0.2 + 0.5 * Math.exp(-((t * 4) % 1) * 5);
  return { level: Math.min(1, 0.35 + 0.5 * beat), bass: beat, mid, treble, beat, beats };
}

/** A number as an unsigned 32-bit whole number (wraps around; not a number = 0). */
function u32(x: number): number {
  if (!Number.isFinite(x)) return 0;
  const f = Math.floor(x) % 4294967296;
  return (f < 0 ? f + 4294967296 : f) >>> 0;
}

export function rnd(seed: number, k: number): number {
  let h = (Math.imul(u32(seed), 0x9e3779b1) ^ Math.imul(u32(k) ^ 0x5bd1e995, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function noise(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = rnd(seed, i);
  return a + (rnd(seed, i + 1) - a) * (f * f * (3 - 2 * f));
}

export function apply(o: Op, a: number, b: number, c: number): number {
  switch (o) {
    case "add":
      return a + b;
    case "sub":
      return a - b;
    case "mul":
      return a * b;
    case "div":
      return b === 0 ? 0 : a / b;
    case "mod":
      return b === 0 ? 0 : a - b * Math.floor(a / b);
    case "pow": {
      const p = Math.pow(a, b);
      return Number.isFinite(p) ? p : 0;
    }
    case "min":
      return a < b ? a : b;
    case "max":
      return a > b ? a : b;
    case "lt":
      return a < b ? 1 : 0;
    case "le":
      return a <= b ? 1 : 0;
    case "eq":
      return a === b ? 1 : 0;
    case "if":
      return a !== 0 ? b : c;
    case "abs":
      return Math.abs(a);
    case "floor":
      return Math.floor(a);
    case "sin":
      return Math.sin(a);
    case "cos":
      return Math.cos(a);
    case "exp":
      return Math.exp(a < 50 ? a : 50);
    case "rnd":
      return rnd(a, b);
    case "noise":
      return noise(a, b);
    default:
      return 0;
  }
}

const SOUND_KEYS = ["level", "bass", "mid", "treble", "beat", "beats"] as const;

/** What a program knows besides the time and the sound. Without them, "sum" is as if its number had never changed, and "move" is where it starts. */
export interface Live {
  pad: PadReader;
  sums?: ArrayLike<number>;
  moves?: ArrayLike<number>;
  heads?: readonly PanTilt[];
}
const share = (x: number) => (x > 0 ? (x < 1 ? x : 1) : 0);
const ALONE: Live = { pad: NO_PAD };

/** The value of every node at a moment. `into` is reused when it has the right size. */
export function evaluate(p: Pick<Program, "nodes">, t: number, sound: Sound = SILENCE, live: Live = ALONE, into?: Float64Array): Float64Array {
  const v = into?.length === p.nodes.length ? into : new Float64Array(p.nodes.length);
  for (let i = 0; i < p.nodes.length; i++) {
    const n = p.nodes[i];
    if (n.o === "k") v[i] = n.v ?? 0;
    else if (n.o === "t") v[i] = t;
    else if (n.o === "snd") v[i] = sound[SOUND_KEYS[n.v ?? 0] ?? "level"];
    else if (n.o === "pad") v[i] = live.pad(n.v ?? 0);
    else if (n.o === "sum") v[i] = live.sums ? (live.sums[n.v ?? 0] ?? 0) : t * v[n.a![0]];
    else if (n.o === "move") {
      const at = live.moves?.[n.v ?? 0] ?? Number.NaN;
      v[i] = Number.isNaN(at) ? share(v[n.a![1]]) : at;
    } else {
      const a = n.a!;
      v[i] = apply(n.o, v[a[0]], a.length > 1 ? v[a[1]] : 0, a.length > 2 ? v[a[2]] : 0);
    }
  }
  return v;
}

/** 0–1 → the DMX value (not a number = 0). */
export const toDmx = (x: number): number => (x > 0 ? (x < 1 ? Math.floor(x * 255 + 0.5) : 255) : 0);

/** Writes the channels of a program over `universe` at a moment. */
export function overlay(p: Program, t: number, sound: Sound, universe: Uint8Array, live: Live = ALONE): Uint8Array {
  const v = evaluate(p, t, sound, live);
  for (const { ch, n } of p.outs) if (ch >= 0 && ch < universe.length) universe[ch] = toDmx(v[n]);
  p.aims?.forEach((a, k) => writeAim(a, aimOf(a, v, live.heads?.[k]), universe));
  return universe;
}

/** Where a head turns now, by the way nearest to where it was. */
const aimOf = (a: Aim, v: ArrayLike<number>, near: PanTilt = a.near) => aimHead(a.head, { x: v[a.x], y: v[a.y], z: a.z }, near);

/**
 * An effect while it plays: what it remembers of the hands, its totals and where its heads are turned. `now` is any clock in seconds, `since`
 * the moment the effect starts (it may still have to come). Mirrored by `Play` in `fx.rs`.
 */
export class Play implements Live {
  private state: PadState;
  readonly sums: Float64Array;
  /** Not a number = still where it starts. */
  readonly moves: Float64Array;
  heads: PanTilt[];
  private last: number;
  /** `pretend`: hands that are not there (previews), instead of the ones told with `set`. */
  constructor(
    private readonly program: Pick<Program, "nodes" | "aims">,
    now: number,
    private readonly since: number,
    input: PadInput = PAD_AT_REST,
    private readonly pretend?: (t: number) => PadReader,
  ) {
    const places = (o: Op) => new Float64Array(program.nodes.reduce((n, x) => (x.o === o ? Math.max(n, (x.v ?? 0) + 1) : n), 0));
    this.state = new PadState(now, input);
    this.sums = places("sum");
    this.moves = places("move").fill(Number.NaN);
    this.heads = (program.aims ?? []).map((a) => a.near);
    this.last = now;
  }

  /** The same effect goes on with a new program (its faders changed): it keeps what it knew. */
  goOn(program: Pick<Program, "nodes" | "aims">): Play {
    const next = new Play(program, this.last, this.since, PAD_AT_REST, this.pretend);
    next.sums.set(this.sums.subarray(0, next.sums.length));
    next.moves.set(this.moves.subarray(0, next.moves.length));
    next.heads = next.heads.map((h, k) => (this.program.aims?.[k]?.pan === program.aims![k].pan ? this.heads[k] : h));
    next.state = this.state;
    return next;
  }

  get pad(): PadReader {
    return this.pretend ? this.pretend(Math.max(0, this.last - this.since)) : this.state.read;
  }

  set(input: PadInput): void {
    this.state.set(input);
  }

  advance(now: number, sound: Sound): void {
    if (!(now > this.last)) return;
    const t = Math.max(0, now - this.since);
    const dt = t - Math.max(0, this.last - this.since);
    this.last = now;
    this.state.advance(now);
    if (!(this.sums.length || this.moves.length || this.heads.length) || dt <= 0) return;
    const v = evaluate(this.program, t, sound, this);
    this.heads = this.heads.map((h, k) => {
      const { pan, tilt } = aimOf(this.program.aims![k], v, h);
      return { pan, tilt };
    });
    this.program.nodes.forEach((n, i) => {
      if (n.o === "sum") this.sums[n.v ?? 0] += v[n.a![0]] * dt;
      else if (n.o === "move") this.moves[n.v ?? 0] = share(v[n.a![2]] !== 0 ? v[n.a![3]] : v[i] + v[n.a![0]] * dt);
    });
  }
}

/** Too many operations for a frame: the compiler refuses such a program. */
export const MAX_NODES = 40_000;

export class TooHeavy extends Error {}

/** Builds the list of nodes: the same operation is written once, and what is known already is worked out now. */
export class Builder {
  readonly nodes: Node[] = [];
  private readonly seen = new Map<string, number>();
  /** Nodes that change with the music or the hands. */
  private readonly live = new Set<number>();
  /** Nodes that are the time, or the time by a number that never changes: which number. */
  private readonly slope = new Map<number, number>();
  private sums = 0;
  private moves = 0;
  sound = false;

  private put(key: string, node: Node): number {
    const known = this.seen.get(key);
    if (known !== undefined) return known;
    if (this.nodes.length >= MAX_NODES) throw new TooHeavy();
    this.nodes.push(node);
    const at = this.nodes.length - 1;
    this.seen.set(key, at);
    if (node.o === "snd" || node.o === "pad" || node.a?.some((x) => this.live.has(x))) this.live.add(at);
    if (node.o === "t") this.slope.set(at, 1);
    return at;
  }

  k(v: number): number {
    const x = Number.isFinite(v) ? v : 0;
    return this.put(`k${x}`, { o: "k", v: x });
  }

  t(): number {
    return this.put("t", { o: "t" });
  }

  snd(v: number): number {
    this.sound = true;
    return this.put(`s${v}`, { o: "snd", v });
  }

  pad(v: number): number {
    return this.put(`p${v}`, { o: "pad", v });
  }

  move(...a: [speed: number, start: number, jump: number, to: number]): number {
    const key = `move:${a.join()}`;
    return this.seen.get(key) ?? this.put(key, { o: "move", a, v: this.moves++ });
  }

  /** The value of a node when it is a constant. */
  known(n: number): number | null {
    const x = this.nodes[n];
    return x.o === "k" ? x.v! : null;
  }

  op(o: Op, ...a: number[]): number {
    const c = a.map((x) => this.known(x));
    if (c.every((x) => x !== null)) return this.k(apply(o, c[0]!, c[1] ?? 0, c[2] ?? 0));
    if (o === "if" && c[0] !== null) return c[0] !== 0 ? a[1] : a[2];
    if (o === "mul") {
      if (c[0] === 1) return a[1];
      if (c[1] === 1) return a[0];
      if (c[0] === 0 || c[1] === 0) return this.k(0);
    }
    if (o === "add") {
      if (c[0] === 0) return a[1];
      if (c[1] === 0) return a[0];
    }
    if (o === "sub" && c[1] === 0) return a[0];
    if (o === "div" && c[1] === 1) return a[0];
    if (o === "mul" || o === "div") {
      const [p, q] = a;
      const time = this.slope.has(p) ? p : o === "mul" && this.slope.has(q) ? q : null;
      if (time !== null) {
        const by = time === p ? q : p;
        const slope = this.slope.get(time)!;
        // The time by a speed that changes: see "sum" above.
        if (this.live.has(by)) {
          const x = o === "mul" ? this.op("mul", by, this.k(slope)) : this.op("div", this.k(slope), by);
          const key = `sum:${x}`;
          return this.seen.get(key) ?? this.put(key, { o: "sum", a: [x], v: this.sums++ });
        }
        const c1 = this.known(by);
        if (c1 !== null) {
          const n = this.put(`${o}:${a.join()}`, { o, a });
          this.slope.set(n, o === "mul" ? slope * c1 : c1 === 0 ? 0 : slope / c1);
          return n;
        }
      }
    }
    return this.put(`${o}:${a.join()}`, { o, a });
  }
}

/** What some nodes use of the controller, the keyboard and the mouse. */
export const padUses = (nodes: readonly Node[]): PadUse[] => [...new Set(nodes.flatMap((n) => (n.o === "pad" ? [padUse(n.v ?? 0)] : [])))];

/** Only the nodes the outputs need, in the same order. */
export function prune(nodes: readonly Node[], outs: readonly Out[], aims: readonly Aim[] = []): { nodes: Node[]; outs: Out[]; aims: Aim[] } {
  const keep = new Uint8Array(nodes.length);
  for (const o of outs) keep[o.n] = 1;
  for (const a of aims) keep[a.x] = keep[a.y] = 1;
  for (let i = nodes.length - 1; i >= 0; i--) if (keep[i]) nodes[i].a?.forEach((x) => (keep[x] = 1));
  const at = new Int32Array(nodes.length).fill(-1);
  const out: Node[] = [];
  nodes.forEach((n, i) => {
    if (!keep[i]) return;
    at[i] = out.length;
    out.push(n.a ? { ...n, a: n.a.map((x) => at[x]) } : n);
  });
  return { nodes: out, outs: outs.map((o) => ({ ch: o.ch, n: at[o.n] })), aims: aims.map((a) => ({ ...a, x: at[a.x], y: at[a.y] })) };
}
