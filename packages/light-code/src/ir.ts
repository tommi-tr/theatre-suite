/**
 * What the code of a dynamic memory becomes before it reaches the lights: a flat list of small operations on numbers
 * ("nodes", each one reading nodes before it) and, for some DMX channels, the node that gives their value (0–1).
 *
 * The compiler (compile.ts) turns every function of the language — fire, television, sin… — into these operations, so
 * the engine that drives the lights (`crates/dmx-engine/src/fx.rs`) knows only this short list and never has to change
 * when a new effect is added. This file is the reference; the Rust one mirrors it, and `vectors.json` is run by both.
 *
 * Everything is a pure function of the time since the memory started (`t`) and of the sound: no state from one frame to
 * the next. "Random" is a hash of a seed and a number: the same moment always gives the same light, on any computer.
 */

export type Op =
  | "k" // a constant (v)
  | "t" // seconds since the memory started
  | "snd" // the sound: v = 0 level, 1 bass, 2 mid, 3 treble, 4 beat (1 on the beat, then falls), 5 number of beats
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
  | "sqrt" // of a negative number = 0
  | "sin"
  | "cos"
  | "exp"
  | "rnd" // (seed, k) → 0 … 1, always the same for the same two whole numbers
  | "noise"; // (seed, x) → 0 … 1, moving gently from rnd(seed, 1) to rnd(seed, 2)… as x grows

export interface Node {
  o: Op;
  /** Nodes it reads (always before it in the list). */
  a?: number[];
  /** Value of a constant; which sound for "snd". */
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
  /** Some node listens to the sound. */
  sound: boolean;
}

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
    case "sqrt":
      return a > 0 ? Math.sqrt(a) : 0;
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

/** The value of every node at a moment. `into` is reused when it has the right size. */
export function evaluate(p: Pick<Program, "nodes">, t: number, sound: Sound = SILENCE, into?: Float64Array): Float64Array {
  const v = into?.length === p.nodes.length ? into : new Float64Array(p.nodes.length);
  for (let i = 0; i < p.nodes.length; i++) {
    const n = p.nodes[i];
    if (n.o === "k") v[i] = n.v ?? 0;
    else if (n.o === "t") v[i] = t;
    else if (n.o === "snd") v[i] = sound[SOUND_KEYS[n.v ?? 0] ?? "level"];
    else {
      const a = n.a!;
      v[i] = apply(n.o, v[a[0]], a.length > 1 ? v[a[1]] : 0, a.length > 2 ? v[a[2]] : 0);
    }
  }
  return v;
}

/** 0–1 → the DMX value (not a number = 0). */
export const toDmx = (x: number): number => (x > 0 ? (x < 1 ? Math.floor(x * 255 + 0.5) : 255) : 0);

/** Writes the channels of a program over `universe` at a moment. */
export function overlay(p: Program, t: number, sound: Sound, universe: Uint8Array): Uint8Array {
  const v = evaluate(p, t, sound);
  for (const { ch, n } of p.outs) if (ch >= 0 && ch < universe.length) universe[ch] = toDmx(v[n]);
  return universe;
}

/** Too many operations for a frame: the compiler refuses such a program. */
export const MAX_NODES = 40_000;

export class TooHeavy extends Error {}

/** Builds the list of nodes: the same operation is written once, and what is known already is worked out now. */
export class Builder {
  readonly nodes: Node[] = [];
  private readonly seen = new Map<string, number>();
  sound = false;

  private put(key: string, node: Node): number {
    const known = this.seen.get(key);
    if (known !== undefined) return known;
    if (this.nodes.length >= MAX_NODES) throw new TooHeavy();
    this.nodes.push(node);
    this.seen.set(key, this.nodes.length - 1);
    return this.nodes.length - 1;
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
    return this.put(`${o}:${a.join()}`, { o, a });
  }
}

/** Only the nodes the outputs need, in the same order. */
export function prune(nodes: readonly Node[], outs: readonly Out[]): { nodes: Node[]; outs: Out[] } {
  const keep = new Uint8Array(nodes.length);
  for (const o of outs) keep[o.n] = 1;
  for (let i = nodes.length - 1; i >= 0; i--) if (keep[i]) nodes[i].a?.forEach((x) => (keep[x] = 1));
  const at = new Int32Array(nodes.length).fill(-1);
  const out: Node[] = [];
  nodes.forEach((n, i) => {
    if (!keep[i]) return;
    at[i] = out.length;
    out.push(n.a ? { ...n, a: n.a.map((x) => at[x]) } : n);
  });
  return { nodes: out, outs: outs.map((o) => ({ ch: o.ch, n: at[o.n] })) };
}
