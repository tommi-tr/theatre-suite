import { Builder, evaluate, padUses, Play, pretendSound, prune, TooHeavy, type Out, type Program } from "./ir";
import { type Aim, type HeadModel, type PanTilt } from "./aim";
import { BUTTON_WORDS, byDevice, pretendPad, STICK_WORDS } from "./pad";
import { each, FUNCTIONS, hsv, VALUES, type Args, type Ctx, type Fn, type Param } from "./library";
import { CodeError, parse, TARGET_WORDS, type Expr, type Problem, type Statement, type Target } from "./parse";
import { C, COLORS, hexToRgb, isColor, isNumber, N, type Val } from "./values";

/**
 * From the code to what the engine plays (ir.ts), for the lights of one show.
 *
 * - Every line is worked out on its own: one with a mistake does nothing and the others work. What can go wrong during a
 *   show (a light that is no longer there) is only a warning.
 * - Lines are read from the top: on the same channel the last one wins, so `light(1-4) = fire()` and then
 *   `light(4) = strobe()` leaves the fire on the first three.
 * - A **colour** takes the light over: its colour channels and its Main. A **number** is only the brightness: the colour
 *   stays the one on the faders (white if they have none).
 */

/** A light as the code sees it. */
export interface RigLight {
  id: string;
  number: number;
  name: string;
  /** What each channel does, in DMX order ("dimmer", "red", "pan"…). */
  channels: readonly string[];
  address: number | null;
  unused?: boolean;
  /** It can only be on or off. */
  onOff?: boolean;
  /** The values on the faders, 0–255. */
  base?: readonly number[];
  /** What the groups leave of its brightness, 0–1 (missing = 1). */
  factor?: number;
  /** Place on the stage: 0 left – 1 right seen from the audience, 0 front – 1 back. */
  x?: number;
  y?: number;
  /** A moving head whose mounting is known: `follow` turns it. */
  head?: RigHead;
}

export interface RigHead {
  model: HeadModel;
  /** Its real mounting was measured; when not, it is only the one of the drawing. */
  calibrated: boolean;
  /** Pan and tilt on the faders. */
  near: PanTilt;
  /** The place of the stage it looks at there (0–1 from the left and from the front), when it is on the stage. */
  looksAt: { x: number; y: number } | null;
}

export interface Rig {
  lights: readonly RigLight[];
  groups: readonly { name: string; ids: readonly string[] }[];
  /** Metres; missing = a stage of a common size. */
  stage?: { width: number; depth: number };
}

export interface Message extends Problem {
  /** `error`: the line does nothing. `warning`: it works, but look at it. */
  level: "error" | "warning";
}

export interface Compiled {
  program: Program;
  messages: Message[];
  /** For each light, the channels (positions in the light) that follow the code. */
  controlled: Map<string, Set<number>>;
  /** Of each line, the brightness it asks for (for `advice`). */
  watch: { line: number; start: number; end: number; nodes: number[] }[];
  nodes: Program["nodes"];
}

const COLOR_CHANNELS = ["red", "green", "blue", "white", "amber", "uv"];

/** What can follow the dot: light(1).pan. `level` and `color` are not single channels. */
export const PARTS: Record<string, string> = {
  level: "level",
  main: "level",
  dimmer: "level",
  intensity: "level",
  color: "color",
  colour: "color",
  red: "red",
  green: "green",
  blue: "blue",
  white: "white",
  amber: "amber",
  uv: "uv",
  pan: "pan",
  tilt: "tilt",
  strobe: "strobe",
  speed: "speed",
  wheel: "colorWheel",
  gobo: "gobo",
  zoom: "zoom",
  focus: "focus",
  smoke: "smoke",
  fan: "fan",
  macro: "macro",
};

/** Words that cannot be given to a value or a function of one's own. */
const RESERVED = new Set(["t", "pi", "fader", ...Object.keys(TARGET_WORDS)]);
const YES_NO: Record<string, number> = { yes: 1, on: 1, true: 1, no: 0, off: 0, false: 0 };

/** What can be named, by the type of the characteristic. A single letter is always a key of the keyboard. */
const CONTROLS: Record<string, readonly string[]> = { button: BUTTON_WORDS, stick: STICK_WORDS };
/** Other names of the same buttons: those of an Xbox controller. */
const ALSO: Record<string, string> = { lb: "l1", rb: "r1", lt: "l2", rt: "r2", view: "share", menu: "options" };
/** The list without the letters, which are said in words. */
const LETTERS = "a-z";
const controlList = (words: readonly string[]) => [...words.filter((w) => w.length > 1), ...(words.includes("a") ? [LETTERS] : [])].join(", ");

/** The nearest word, for "did you mean…?"; null when nothing is close. */
export function nearest(word: string, words: Iterable<string>): string | null {
  let best: string | null = null;
  let far = Math.max(1, Math.floor(word.length / 3)) + 1;
  for (const w of words) {
    let before: number[] = [];
    let row = Array.from({ length: w.length + 1 }, (_, i) => i);
    for (let i = 1; i <= word.length; i++) {
      const next = [i];
      for (let j = 1; j <= w.length; j++) {
        next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (word[i - 1] === w[j - 1] ? 0 : 1));
        // Two letters the wrong way round are one mistake.
        if (i > 1 && j > 1 && word[i - 1] === w[j - 2] && word[i - 2] === w[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
      }
      before = row;
      row = next;
    }
    if (row[w.length] < far) {
      far = row[w.length];
      best = w;
    }
  }
  return best;
}

/** Words of one's own language that come naturally: the answer is the one to write, not "I do not know it". */
const ITALIAN: Record<string, string> = {
  fuoco: "fire", candela: "candle", fulmine: "lightning", fulmini: "lightning", lampi: "lightning", tempesta: "lightning", temporale: "lightning", acqua: "water", nuvole: "clouds", alba: "sunrise", tramonto: "sunset",
  televisione: "television", televisore: "television", traffico: "traffic", auto: "traffic", semaforo: "semaphore", polizia: "police", ambulanza: "police", seguipersona: "follow", segui: "follow", allarme: "alarm", esplosione: "explosion", fuochi: "fireworks",
  strobo: "strobe", natale: "christmas", stelle: "twinkle", discoteca: "disco", onda: "wave", respiro: "breathe", cuore: "heartbeat", battito: "heartbeat", lampeggio: "blink", inseguimento: "chase", caso: "rand", casuale: "rand", arcobaleno: "rainbow", dissolvenza: "fade", seno: "sin", coseno: "cos", se: "if",
  rosso: "red", verde: "green", blu: "blue", bianco: "white", nero: "black", giallo: "yellow", arancione: "orange", ambra: "amber", oro: "gold", caldo: "warm", freddo: "cold", rosa: "pink", viola: "violet", azzurro: "cyan", ciano: "cyan",
  velocita: "speed", "velocità": "speed", colore: "color", colori: "colors", "intensità": "level", ascolta: "listen", tempo: "t", musica: "sound",
};

/** What to suggest for a word nobody knows. */
const suggest = (word: string, words: string[]): string | null => (words.includes(ITALIAN[word]) ? ITALIAN[word] : nearest(word, words));

interface Place {
  light: RigLight | null;
  i: number;
  n: number;
}

interface Scope {
  place: Place;
  locals: Map<string, Val> | null;
  /** Tells apart the randomness of a function of one's own used in two places. */
  salt: number;
  depth: number;
  /** Values with a name, already worked out for this light. */
  lets: Map<string, Val>;
}

export function compile(source: string, rig: Rig): Compiled {
  const b = new Builder();
  const { statements, problems } = parse(source);
  const messages: Message[] = problems.map((p) => ({ ...p, level: "error" }));
  const said = new Set<string>();
  let quiet = false;
  const warn = (code: string, at: { line: number; start: number; end: number }, params?: Problem["params"]) => {
    const key = `${code}:${at.start}:${JSON.stringify(params ?? {})}`;
    if (quiet || said.has(key)) return;
    said.add(key);
    messages.push({ level: "warning", code, params, line: at.line, start: at.start, end: at.end });
  };
  const num = (v: number) => new N(b, b.k(v));
  const stage = { width: Math.max(1, rig.stage?.width ?? 10), depth: Math.max(1, rig.stage?.depth ?? 8) };
  /** The heads that a line turns towards a point (0–1 of the stage), while the line is being worked out. */
  let turning = new Map<RigLight, { x: N; y: N }>();
  let steps = 0;

  /* ---------------- Names given by who writes ---------------- */

  const lets = new Map<string, Expr>();
  const defs = new Map<string, Extract<Statement, { k: "def" }>>();
  for (const s of statements) {
    if (s.k === "set") continue;
    const taken = RESERVED.has(s.name) || FUNCTIONS.has(s.name) || s.name in COLORS;
    if (taken) messages.push({ level: "error", code: "reserved", params: { name: s.name }, line: s.line, start: s.start, end: s.start + s.name.length });
    else if (s.k === "let") lets.set(s.name, s.value);
    else defs.set(s.name, s);
  }

  /* ---------------- Values ---------------- */

  const fail = (code: string, at: Expr | Target, params?: Problem["params"]): never => {
    throw new CodeError({ code, params, line: at.line, start: at.start, end: at.end });
  };

  const asNumber = (v: Val, at: Expr): N => (isNumber(v) ? v : fail(isColor(v) ? "wantNumber" : "wantOne", at));
  const asColor = (v: Val, at: Expr): C => (isColor(v) ? v : isNumber(v) ? new C(v, v, v) : fail("wantOne", at));
  const colorOf = (hex: string) => {
    const [r, g, bl] = hexToRgb(hex);
    return new C(num(r), num(g), num(bl));
  };

  /** The light as the faders have it: a colour for the lights that make colours, a brightness for the others. */
  const faderOf = (l: RigLight | null): Val => {
    if (!l) return num(1);
    const v = (fn: string) => l.channels.reduce((m, c, i) => (c === fn ? Math.max(m, l.base?.[i] ?? 0) : m), 0) / 255;
    const main = l.channels.includes("dimmer") ? v("dimmer") : 1;
    if (!l.channels.some((c) => COLOR_CHANNELS.includes(c))) return num(main);
    const w = v("white");
    const a = v("amber");
    return new C(num(Math.min(1, v("red") + w + a) * main), num(Math.min(1, v("green") + w + a * 0.75) * main), num(Math.min(1, v("blue") + w) * main));
  };

  const value = (e: Expr, sc: Scope): Val => {
    if (++steps > 400_000) throw new TooHeavy();
    switch (e.k) {
      case "num":
        return num(e.v);
      case "color":
        return colorOf(e.hex);
      case "str":
        return fail("textAlone", e);
      case "list":
        return e.items.map((x) => value(x, sc));
      case "neg": {
        const v = value(e.a, sc);
        return isColor(v) ? v.mul(-1) : asNumber(v, e.a).neg();
      }
      case "op": {
        const p = value(e.a, sc);
        const q = value(e.b, sc);
        if (Array.isArray(p)) return fail("listMath", e.a);
        if (Array.isArray(q)) return fail("listMath", e.b);
        const flat = (v: Val) => (isColor(v) ? v.peak() : (v as N));
        switch (e.op) {
          case "+":
            return each(p, q, (u, v) => u.add(v));
          case "-":
            return each(p, q, (u, v) => u.sub(v));
          case "*":
            return each(p, q, (u, v) => u.mul(v));
          case "/":
            return each(p, q, (u, v) => u.div(v));
          case "^":
            return each(p, q, (u, v) => u.pow(v));
          case "<":
            return flat(p).lt(flat(q));
          case ">":
            return flat(q).lt(flat(p));
          case "<=":
            return flat(p).le(flat(q));
          case ">=":
            return flat(q).le(flat(p));
          case "==":
            return flat(p).eq(flat(q));
          default:
            return flat(p).eq(flat(q)).inv();
        }
      }
      case "name":
        return named(e, sc);
      case "call":
        return call(e, e.name, e.args, e.id, sc);
    }
  };

  const named = (e: Extract<Expr, { k: "name" }>, sc: Scope): Val => {
    const name = e.name;
    const local = sc.locals?.get(name);
    if (local) return local;
    const known = sc.lets.get(name);
    if (known) return known;
    const mine = lets.get(name);
    if (mine) {
      if (sc.depth > 60) return fail("itself", e, { name });
      const v = value(mine, { ...sc, locals: null, depth: sc.depth + 1 });
      sc.lets.set(name, v);
      return v;
    }
    const { i, n, light } = sc.place;
    switch (name) {
      case "t":
        return new N(b, b.t());
      case "i":
        return num(i + 1);
      case "n":
        return num(n);
      case "pos":
        return num(n > 1 ? i / (n - 1) : 0.5);
      case "x":
        return num(light?.x ?? 0.5);
      case "y":
        return num(light?.y ?? 0.5);
      case "pi":
        return num(Math.PI);
      case "fader":
        return faderOf(light);
    }
    if (name in COLORS) return colorOf(COLORS[name]);
    if (name in YES_NO) return num(YES_NO[name]);
    // fire = fire()
    if (FUNCTIONS.has(name) || defs.has(name)) return call(e, name, [], e.start + 1, sc);
    if (name in TARGET_WORDS) return fail("targetInside", e);
    const near = suggest(name, [...Object.keys(VALUES), ...Object.keys(COLORS), ...lets.keys(), ...defs.keys(), ...FUNCTIONS.keys()]);
    return near ? fail("unknownNear", e, { name, near }) : fail("unknown", e, { name });
  };

  const call = (e: Expr, name: string, args: Extract<Expr, { k: "call" }>["args"], id: number, sc: Scope): Val => {
    const own = defs.get(name);
    if (own) {
      if (sc.depth > 60) return fail("itself", e, { name });
      const locals = new Map<string, Val>();
      args.forEach((a, k) => {
        if (!a.name && args.slice(0, k).some((q) => q.name)) return fail("nameArgs", a.value);
        const p = a.name ? own.params.find((x) => x.name === a.name) : own.params[k];
        if (!p) return a.name ? fail("noParam", a.value, { name, param: a.name, list: own.params.map((x) => x.name).join(", ") || "–" }) : fail("tooMany", a.value, { name, n: own.params.length });
        locals.set(p.name, value(a.value, sc));
      });
      for (const p of own.params) {
        if (locals.has(p.name)) continue;
        if (!p.def) return fail("missing", e, { name, param: p.name });
        locals.set(p.name, value(p.def, { ...sc, locals: null, depth: sc.depth + 1 }));
      }
      return value(own.value, { ...sc, locals, depth: sc.depth + 1, salt: sc.salt * 31 + id });
    }
    const f = FUNCTIONS.get(name);
    if (!f) {
      if (name in TARGET_WORDS) return fail("targetInside", e);
      const near = suggest(name, [...FUNCTIONS.keys(), ...defs.keys()]);
      return near ? fail("unknownNear", e, { name: `${name}()`, near: `${near}()` }) : fail("unknown", e, { name: `${name}()` });
    }
    const given = new Map<string, Val>();
    const places = new Map<string, Expr>();
    const picks = new Map<string, number[]>();
    const all: Val[] = [];
    // Flags can stand anywhere without counting: strobe(random, 5).
    const slots = f.params.filter((p) => p.type !== "flag");
    let at = 0;
    let byName = false;
    for (const a of args) {
      const word = a.value.k === "name" ? a.value.name : null;
      const flag = !a.name && word ? f.params.find((p) => p.type === "flag" && p.name === word) : undefined;
      if (flag && !sc.locals?.has(word!) && !lets.has(word!)) {
        given.set(flag.name, num(1));
        continue;
      }
      if (!a.name && byName) return fail("nameArgs", a.value);
      if (a.name) byName = true;
      const part = a.name ? f.params.find((x) => x.name === a.name) : slots[at];
      if (part && part.type in CONTROLS) {
        // The names of what the hands do: only here, so "left" and "k" stay free elsewhere.
        picks.set(part.name, picked(part, a.value));
        if (!a.name) at++;
        continue;
      }
      const v = value(a.value, sc);
      if (f.rest) {
        if (a.name) return fail("noParam", a.value, { name, param: a.name, list: "–" });
        if (Array.isArray(v)) return fail("wantOne", a.value);
        all.push(v);
        continue;
      }
      const p = a.name ? f.params.find((x) => x.name === a.name || (a.name === "colour" && x.name === "color") || (a.name === "colours" && x.name === "colors") || (a.name === "color" && x.name === "colors")) : slots[at++];
      if (!p) return a.name ? fail("noParam", a.value, { name, param: a.name, list: f.params.map((x) => x.name).join(", ") || "–" }) : fail("tooMany", a.value, { name, n: slots.length });
      given.set(p.name, v);
      places.set(p.name, a.value);
    }
    return f.run(argsOf(f, e, given, places, picks, all, id, sc), ctxOf(e, sc));
  };

  /** The default of a parameter, written in the language itself. */
  const defaults = new Map<string, Expr>();
  const written = (def: string): Expr => {
    let e = defaults.get(def);
    if (!e) {
      const s = parse(`d = ${def}`).statements[0];
      e = (s as Extract<Statement, { k: "let" }>).value;
      defaults.set(def, e);
    }
    return e;
  };
  const defaultOf = (p: Param, sc: Scope): Val => value(written(p.def!), { ...sc, locals: null, lets: new Map() });

  const picked = (p: Param, e: Expr): number[] => {
    const words = CONTROLS[p.type];
    const items = e.k === "list" && e.items.length ? e.items : [e];
    return items.map((x) => {
      const at = x.k === "name" ? words.indexOf(ALSO[x.name] ?? x.name) : -1;
      return at < 0 ? fail("noControl", x, { list: controlList(words) }) : at;
    });
  };

  const argsOf = (f: Fn, e: Expr, given: Map<string, Val>, places: Map<string, Expr>, picks: Map<string, number[]>, all: Val[], id: number, sc: Scope): Args => {
    const any = (name: string): Val => {
      const v = given.get(name);
      if (v !== undefined) return v;
      const p = f.params.find((q) => q.name === name)!;
      if (p.def === undefined) return fail("missing", e, { name: f.name, param: name });
      return defaultOf(p, sc);
    };
    const where = (name: string) => places.get(name) ?? e;
    const base = () => (given.has("seed") ? asNumber(given.get("seed")!, where("seed")) : num(sc.salt * 7919 + id));
    return {
      all,
      any: (name) => {
        const v = any(name);
        return Array.isArray(v) && name !== "values" ? fail("wantOne", where(name)) : v;
      },
      has: (name) => given.has(name),
      picks: (name) => {
        const p = f.params.find((q) => q.name === name)!;
        return picks.get(name) ?? picked(p, written(p.def!));
      },
      n: (name) => asNumber(any(name), where(name)),
      flag: (name) => {
        const v = given.get(name);
        return v !== undefined && isNumber(v) && v.known !== 0;
      },
      color: (name) => asColor(any(name), where(name)),
      colors: (name) => {
        const v = any(name);
        const list = Array.isArray(v) ? v.flat(3) : [v];
        return list.length ? list.map((c) => asColor(c as Val, where(name))) : fail("emptyList", where(name));
      },
      seed: (k, together) => base().mul(1009).add((together ? 0 : sc.place.i + 1) * 101 + k),
    };
  };

  const ctxOf = (e: Expr, sc: Scope): Ctx => ({
    t: new N(b, b.t()),
    i: sc.place.i,
    n: sc.place.n,
    pos: sc.place.n > 1 ? sc.place.i / (sc.place.n - 1) : 0.5,
    num,
    snd: (k) => new N(b, b.snd(k)),
    pad: (k) => new N(b, b.pad(k)),
    move: (speed, start, jump, to) => new N(b, b.move(speed.n, start.n, jump.n, to.n)),
    stage,
    person: person(),
    aim: sc.place.light?.head ? (x, y) => void turning.set(sc.place.light!, { x, y }) : null,
    hint: (code) => warn(code, e),
  });

  /** Does it come to calling `name`, also through names and functions of one's own? */
  const calls = (e: Expr, name: string, seen = new Set<string>()): boolean => {
    if (e.k === "list") return e.items.some((x) => calls(x, name, seen));
    if (e.k === "op") return calls(e.a, name, seen) || calls(e.b, name, seen);
    if (e.k === "neg") return calls(e.a, name, seen);
    if (e.k !== "name" && e.k !== "call") return false;
    if (e.k === "call" && e.args.some((a) => calls(a.value, name, seen))) return true;
    if (seen.has(e.name)) return false;
    seen.add(e.name);
    const mine = lets.get(e.name) ?? defs.get(e.name)?.value;
    return mine ? calls(mine, name, seen) : FUNCTIONS.get(e.name)?.name === name;
  };

  /** Where the person to follow is at the start: where the first head that follows looks, or in the middle. The same for every line. */
  let someone: { x: number; y: number } | null = null;
  const person = () => {
    if (someone) return someone;
    // The warnings about these lights are said by their line.
    quiet = true;
    const heads = statements.flatMap((s) => (s.k === "set" && calls(s.value, "follow") ? s.targets.flatMap((g) => (g.kind === "dmx" ? [] : lightsOf(g))) : []));
    quiet = false;
    return (someone = heads.find((l) => l.head?.looksAt)?.head!.looksAt ?? { x: 0.5, y: 0.5 });
  };

  const scope = (place: Place): Scope => ({ place, locals: null, salt: 0, depth: 0, lets: new Map() });

  /* ---------------- Lights ---------------- */

  const out = new Map<number, number>();
  /** White given to a light that has no colour on the faders: any line that says something about its colour wins. */
  const weak = new Map<number, number>();
  const controlled = new Map<string, Set<number>>();
  const aims = new Map<string, Aim>();

  const intensity = (l: RigLight): number[] => {
    const dim = l.channels.flatMap((c, i) => (c === "dimmer" ? [i] : []));
    return dim.length ? dim : l.channels.flatMap((c, i) => (COLOR_CHANNELS.includes(c) ? [i] : []));
  };

  const put = (l: RigLight, index: number, v: N, into = out) => {
    if (l.address === null || l.unused) return;
    const ch = l.address - 1 + index;
    if (ch >= 512) return;
    if (intensity(l).includes(index)) v = v.clamp().mul(l.factor ?? 1);
    if (l.onOff && l.channels[index] === "dimmer") v = v.lt(0.5).inv();
    into.set(ch, v.n);
    // The last line wins, also over a head that was following.
    if (/^(pan|tilt)/.test(l.channels[index])) aims.delete(l.id);
    follows(l, index);
  };

  const follows = (l: RigLight, index: number) => {
    let set = controlled.get(l.id);
    if (!set) controlled.set(l.id, (set = new Set()));
    set.add(index);
  };

  /** From now on a head looks at a point of the stage (0–1), on the floor. */
  const turn = (l: RigLight, p: { x: N; y: N }) => {
    if (l.address === null || !l.head) return;
    const ch = (fn: string) => {
      const k = l.channels.indexOf(fn);
      const at = l.address! - 1 + k;
      if (k < 0 || at >= 512) return -1;
      out.delete(at);
      follows(l, k);
      return at;
    };
    aims.set(l.id, {
      x: p.x.sub(0.5).mul(stage.width).n,
      y: p.y.mul(stage.depth).n,
      z: 0,
      pan: ch("pan"),
      panFine: ch("panFine"),
      tilt: ch("tilt"),
      tiltFine: ch("tiltFine"),
      head: l.head.model,
      near: l.head.near,
    });
  };

  const each1 = (l: RigLight, fn: string, v: N, into = out) => l.channels.forEach((c, i) => c === fn && put(l, i, v, into));
  const has = (l: RigLight, fn: string) => l.channels.includes(fn);

  /** A colour on the colour channels of a light: white takes the part common to the three, then amber (as the palette does). */
  const paint = (l: RigLight, c: C, into = out) => {
    let { r, g, b: bl } = c.map((v) => v.clamp());
    if (has(l, "white") && has(l, "red") && has(l, "green") && has(l, "blue")) {
      const w = r.min(g).min(bl);
      r = r.sub(w);
      g = g.sub(w);
      bl = bl.sub(w);
      each1(l, "white", w, into);
    } else each1(l, "white", has(l, "red") ? num(0) : c.peak(), into);
    if (has(l, "amber") && has(l, "red") && has(l, "green")) {
      const a = r.min(g.div(191 / 255));
      r = r.sub(a);
      g = g.sub(a.mul(191 / 255)).max(0);
      each1(l, "amber", a, into);
    }
    each1(l, "red", r, into);
    each1(l, "green", g, into);
    each1(l, "blue", bl, into);
    each1(l, "uv", num(0), into);
  };

  const shines = (l: RigLight) => l.channels.some((c) => c === "dimmer" || COLOR_CHANNELS.includes(c));
  const colours = (l: RigLight) => l.channels.some((c) => COLOR_CHANNELS.includes(c));

  /** Only the brightness: the colour stays the one of the faders, or white. */
  const brightness = (l: RigLight, v: N) => {
    const row = l.channels.map((c, i) => (COLOR_CHANNELS.includes(c) ? (l.base?.[i] ?? 0) / 255 : 0));
    const top = Math.max(...row, 0);
    const white = new C(num(1), num(1), num(1));
    if (has(l, "dimmer")) {
      each1(l, "dimmer", v);
      if (colours(l) && top === 0) paint(l, white, weak);
    } else if (top === 0) paint(l, white.mul(v.clamp()));
    else row.forEach((x, i) => COLOR_CHANNELS.includes(l.channels[i]) && put(l, i, v.clamp().mul(x / top)));
  };

  const give = (l: RigLight, v: N | C, part: string | null, at: Target): void => {
    if (part === null || part === "level") {
      if (!shines(l)) {
        // A smoke machine: how much smoke.
        if (isNumber(v)) return put(l, Math.max(0, l.channels.indexOf("smoke")), v);
        return warn("noLight", at, { light: label(l) });
      }
      if (isNumber(v) || part === "level") return brightness(l, isNumber(v) ? v : v.peak());
      if (!has(l, "dimmer")) return paint(l, v);
      const top = v.map((q) => q.clamp()).peak();
      each1(l, "dimmer", top);
      if (colours(l)) paint(l, v.map((q) => q.clamp().div(top)));
      return;
    }
    if (part === "color") return colours(l) ? paint(l, isColor(v) ? v : new C(v, v, v)) : warn("noPart", at, { light: label(l), part: "color" });
    if (!has(l, part)) return warn("noPart", at, { light: label(l), part });
    const x = isNumber(v) ? v : v.peak();
    const fine = `${part}Fine`;
    if (!has(l, fine)) return each1(l, part, x);
    // Pan and tilt in two channels: the second one is the detail of the first.
    const whole = x.clamp().mul(65535).add(0.5).floor();
    each1(l, part, whole.div(256).floor().div(255));
    each1(l, fine, whole.mod(256).div(255));
  };

  const label = (l: RigLight) => (l.name ? `${l.number} (${l.name})` : String(l.number));

  const same = (p: string, q: string) => p.trim().toLowerCase().replace(/\s+/g, " ") === q.trim().toLowerCase().replace(/\s+/g, " ");
  const byNumber = [...rig.lights].sort((p, q) => p.number - q.number);
  const byId = new Map(rig.lights.map((l) => [l.id, l]));

  /** The lights of a target, in the order in which they are written, each once. */
  const lightsOf = (g: Target): RigLight[] => {
    if (g.kind === "all") return byNumber.filter((l) => !l.unused && shines(l));
    const found = new Set<RigLight>();
    for (const p of g.picks) {
      if (g.kind === "group") {
        const name = p.k === "name" ? p.name : String(p.from);
        const group = rig.groups.find((x) => same(x.name, name)) ?? (p.k === "num" ? rig.groups[p.from - 1] : undefined);
        if (group) for (const l of byNumber) group.ids.includes(l.id) && !l.unused && found.add(l);
        else {
          const near = nearest(name.toLowerCase(), rig.groups.map((x) => x.name.toLowerCase()));
          warn(near ? "noGroupNear" : "noGroup", p, { name, near: near ?? "" });
        }
      } else if (p.k === "num") {
        const step = p.to < p.from ? -1 : 1;
        const missing: number[] = [];
        for (let k = p.from, left = 1000; left-- > 0 && (step > 0 ? k <= p.to : k >= p.to); k += step) {
          const l = rig.lights.find((q) => q.number === k) ?? rig.lights.find((q) => same(q.name, String(k)));
          if (l) found.add(l);
          else missing.push(k);
        }
        // In a range the numbers that nobody uses do not matter, unless there is nothing else.
        if (missing.length && (p.from === p.to || missing.length === Math.abs(p.to - p.from) + 1)) warn("noLightNumber", p, { n: p.from === p.to ? p.from : `${p.from}-${p.to}` });
      } else {
        const l = rig.lights.filter((q) => same(q.name, p.name));
        l.forEach((q) => found.add(q));
        if (!l.length) {
          const near = nearest(p.name.toLowerCase(), rig.lights.map((q) => q.name.toLowerCase()).filter(Boolean));
          warn(near ? "noLightNear" : "noLightName", p, { name: p.name, near: near ?? "" });
        }
      }
    }
    for (const l of found) if (l.address === null && !l.unused) warn("noAddress", g, { light: label(l) });
    return [...found].filter((l) => !l.unused);
  };

  const watch: Compiled["watch"] = [];

  for (const s of statements) {
    if (s.k !== "set") continue;
    const seen: number[] = [];
    turning = new Map();
    try {
      const parts = s.targets.map((g) => {
        if (g.part !== null && g.kind === "dmx") return fail("dmxPart", g);
        if (g.part !== null && !(g.part in PARTS)) {
          const near = suggest(g.part, Object.keys(PARTS));
          return near ? fail("unknownNear", g, { name: `.${g.part}`, near: `.${near}` }) : fail("unknownPart", g, { part: g.part, list: "color, level, red, green, blue, white, amber, uv, pan, tilt, strobe, zoom, focus, gobo, wheel, speed, smoke, fan, macro" });
        }
        return g.part === null ? null : PARTS[g.part];
      });
      const lists = s.targets.map((g) => (g.kind === "dmx" ? null : lightsOf(g)));
      const n = lists.reduce((k, l) => k + (l?.length ?? 0), 0);
      let i = 0;
      // Worked out for every light before anything is written: a line with a mistake must not work by half.
      const todo: (() => void)[] = [];
      s.targets.forEach((g, k) => {
        const list = lists[k];
        if (!list) return void todo.push(...raw(g, s.value, seen));
        for (const l of list) {
          const v = value(s.value, scope({ light: l, i: i++, n }));
          if (Array.isArray(v)) return fail("listLight", s.value);
          seen.push((isColor(v) ? v.peak() : v).n);
          todo.push(() => give(l, v, parts[k], g));
        }
      });
      todo.forEach((f) => f());
      for (const [l, p] of turning) turn(l, p);
      const rough = [...turning.keys()].filter((l) => !l.head!.calibrated);
      if (rough.length) warn("roughHead", s, { list: rough.map((l) => l.number).join(", ") });
      watch.push({ line: s.line, start: s.start, end: s.end, nodes: s.targets.some((g) => g.part === "pan" || g.part === "tilt") ? [] : seen });
    } catch (e) {
      if (e instanceof TooHeavy) {
        messages.push({ level: "error", code: "tooHeavy", line: s.line, start: s.start, end: s.end });
        break;
      }
      if (!(e instanceof CodeError)) throw e;
      messages.push({ ...e.problem, level: "error" });
    }
  }

  // Names that no line uses are checked too, so that a mistake is seen while writing.
  for (const s of statements) {
    if (s.k !== "let" || !lets.has(s.name)) continue;
    try {
      value(s.value, scope({ light: null, i: 0, n: 1 }));
    } catch (e) {
      if (!(e instanceof CodeError)) continue;
      const { line, start, code } = e.problem;
      if (!messages.some((m) => m.line === line && m.start === start && m.code === code)) messages.push({ ...e.problem, level: "error" });
    }
  }

  /** Channels one by one: a number goes on each as it is; a colour goes on the lights that live there. */
  function raw(g: Target, e: Expr, seen: number[]): (() => void)[] {
    const chans: number[] = [];
    for (const p of g.picks) {
      if (p.k === "name") return fail("dmxName", g);
      if (p.from < 1 || p.to < 1 || p.from > 512 || p.to > 512) return fail("dmxRange", g);
      const step = p.to < p.from ? -1 : 1;
      for (let c = p.from; step > 0 ? c <= p.to : c >= p.to; c += step) if (Number.isInteger(c) && !chans.includes(c)) chans.push(c);
    }
    const owner = (c: number) => rig.lights.find((l) => !l.unused && l.address !== null && c >= l.address && c < l.address + l.channels.length);
    const lights = [...new Set(chans.map(owner).filter((l) => !!l))] as RigLight[];
    const todo: (() => void)[] = [];
    const wanted = new Set(chans.map((c) => c - 1));
    const done = new Set<RigLight>();
    chans.forEach((c, i) => {
      const l = owner(c);
      if (l && done.has(l)) return;
      const v = value(e, scope({ light: l ?? null, i, n: chans.length }));
      if (Array.isArray(v)) return fail("listLight", e);
      if (l && isColor(v)) {
        done.add(l);
        const mine = value(e, scope({ light: l, i: lights.indexOf(l), n: lights.length })) as C;
        seen.push(mine.peak().n);
        todo.push(() => {
          // Only the channels that were written: the others of the same light keep what they had.
          const [o, w] = [new Map(out), new Map(weak)];
          give(l, mine, null, g);
          for (const [m, was] of [[out, o], [weak, w]] as const)
            for (const ch of [...m.keys()])
              if (!wanted.has(ch) && m.get(ch) !== was.get(ch)) {
                if (was.has(ch)) m.set(ch, was.get(ch)!);
                else m.delete(ch);
              }
          const set = controlled.get(l.id);
          set?.forEach((k) => !out.has(l.address! - 1 + k) && !weak.has(l.address! - 1 + k) && set.delete(k));
        });
        return;
      }
      const x = isColor(v) ? v.peak() : v;
      seen.push(x.n);
      todo.push(() => (l ? put(l, c - l.address!, x) : void out.set(c - 1, x.n)));
    });
    return todo;
  }

  for (const [ch, n] of weak) if (!out.has(ch)) out.set(ch, n);
  // A light with a strong channel and a weak one: `controlled` already has both.
  const outs: Out[] = [...out].sort((p, q) => p[0] - q[0]).map(([ch, n]) => ({ ch, n }));
  const small = prune(b.nodes, outs, [...aims.values()]);
  const uses = padUses(small.nodes);
  messages.sort((p, q) => p.line - q.line || p.start - q.start);
  for (const l of byId.values()) if (!controlled.get(l.id)?.size) controlled.delete(l.id);
  const program: Program = { nodes: small.nodes, outs: small.outs, ...(small.aims.length ? { aims: small.aims } : {}), sound: small.nodes.some((x) => x.o === "snd"), ...(uses.length ? { pad: uses } : {}) };
  return { program, messages, controlled, watch, nodes: b.nodes };
}

/**
 * Advice while writing, from looking at the first two minutes: a line whose lights never come on, or that goes below
 * zero (off) for a good part of the time, as `sin(t)` alone does.
 */
export function advice(c: Compiled): Message[] {
  const low = new Array<number>(c.watch.length).fill(0);
  const high = new Array<number>(c.watch.length).fill(0);
  let moments = 0;
  // One device at a time: a line may be played only with the keys, another only with the controller.
  for (const uses of byDevice(c.program.pad ?? [])) {
    let into: Float64Array | undefined;
    const play = new Play({ nodes: c.nodes }, 0, 0, undefined, pretendPad(uses));
    for (let t = 0.013; t < 120; t += t < 20 ? 0.093 : 0.71) {
      play.advance(t, pretendSound(t));
      into = evaluate({ nodes: c.nodes }, t, pretendSound(t), play, into);
      moments++;
      c.watch.forEach((w, k) => {
        let top = 0;
        let bottom = 0;
        for (const n of w.nodes) {
          if (into![n] > top) top = into![n];
          if (into![n] < bottom) bottom = into![n];
        }
        if (top > high[k]) high[k] = top;
        if (bottom < -0.05) low[k]++;
      });
    }
  }
  return c.watch.flatMap((w, k): Message[] => {
    if (!w.nodes.length) return [];
    const at = { level: "warning" as const, line: w.line, start: w.start, end: w.end };
    if (high[k] < 0.004) return [{ ...at, code: "alwaysDark" }];
    if (low[k] / moments > 0.2) return [{ ...at, code: "belowZero" }];
    return [];
  });
}

export { hsv };
