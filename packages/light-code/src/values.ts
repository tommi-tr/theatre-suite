import type { Builder, Op } from "./ir";

/**
 * Small wrappers to write the effects as formulas: `N` is a number that may change in time (a node of ir.ts), `C` a
 * colour (three of them, 0–1). Nothing is worked out here: every operation adds a node.
 */
export class N {
  constructor(
    readonly b: Builder,
    readonly n: number,
  ) {}
  private op(o: Op, ...x: (N | number)[]): N {
    return new N(this.b, this.b.op(o, this.n, ...x.map((v) => (typeof v === "number" ? this.b.k(v) : v.n))));
  }
  private rev(o: Op, x: number): N {
    return new N(this.b, this.b.op(o, this.b.k(x), this.n));
  }
  /** The value when it never changes. */
  get known(): number | null {
    return this.b.known(this.n);
  }
  add = (x: N | number) => this.op("add", x);
  sub = (x: N | number) => this.op("sub", x);
  mul = (x: N | number) => this.op("mul", x);
  div = (x: N | number) => this.op("div", x);
  mod = (x: N | number) => this.op("mod", x);
  pow = (x: N | number) => this.op("pow", x);
  min = (x: N | number) => this.op("min", x);
  max = (x: N | number) => this.op("max", x);
  lt = (x: N | number) => this.op("lt", x);
  le = (x: N | number) => this.op("le", x);
  eq = (x: N | number) => this.op("eq", x);
  /** This number is not zero ? a : b. */
  if = (a: N | number, b: N | number) => this.op("if", a, b);
  abs = () => this.op("abs");
  floor = () => this.op("floor");
  sqrt = () => this.op("sqrt");
  sin = () => this.op("sin");
  cos = () => this.op("cos");
  exp = () => this.op("exp");
  /** The part after the point. */
  frac = () => this.sub(this.floor());
  neg = () => this.rev("sub", 0);
  /** 1 − this. */
  inv = () => this.rev("sub", 1);
  clamp = (a: N | number = 0, b: N | number = 1) => this.max(a).min(b);
  /** This number as a seed: a random value 0–1 for each whole number `k`. */
  rnd = (k: N | number) => this.op("rnd", k);
  /** This number as a seed: a value 0–1 that moves gently as `x` grows. */
  noise = (x: N | number) => this.op("noise", x);
  /** From `a` (this = 0) to `b` (this = 1). */
  lerp = (a: N | number, b: N | number) => {
    const from = typeof a === "number" ? new N(this.b, this.b.k(a)) : a;
    const to = typeof b === "number" ? new N(this.b, this.b.k(b)) : b;
    return from.add(to.sub(from).mul(this));
  };
}

export class C {
  constructor(
    readonly r: N,
    readonly g: N,
    readonly b: N,
  ) {}
  map = (f: (x: N) => N) => new C(f(this.r), f(this.g), f(this.b));
  zip = (o: C, f: (x: N, y: N) => N) => new C(f(this.r, o.r), f(this.g, o.g), f(this.b, o.b));
  mul = (x: N | number) => this.map((v) => v.mul(x));
  add = (o: C) => this.zip(o, (a, b) => a.add(b));
  mix = (o: C, k: N) => this.zip(o, (a, b) => k.lerp(a, b));
  /** The strongest of the three: how bright it is. */
  peak = () => this.r.max(this.g).max(this.b);
}

export type Val = N | C | Val[];

export const isColor = (v: Val): v is C => v instanceof C;
export const isNumber = (v: Val): v is N => v instanceof N;

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join("") : hex.slice(1);
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The colours that can be written by name. */
export const COLORS: Record<string, string> = {
  red: "#ff0000",
  green: "#00ff00",
  blue: "#0000ff",
  white: "#ffffff",
  black: "#000000",
  yellow: "#ffd800",
  orange: "#ff6a00",
  amber: "#ff9a1f",
  gold: "#ffb52e",
  warm: "#ffc27a",
  cold: "#cfe2ff",
  pink: "#ff5fa2",
  magenta: "#ff00c8",
  purple: "#8a1fff",
  violet: "#5a22ff",
  lavender: "#b9a0ff",
  cyan: "#00e0ff",
  teal: "#00b39a",
  lime: "#9dff00",
};
