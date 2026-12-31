import { PAD } from "./pad";
import { C, N, type Val } from "./values";

/**
 * Every function of the language: what it is called, what it accepts, how it is explained (in the editor, on the
 * website, to an artificial intelligence: all read from here) and the formula of its light.
 *
 * A formula returns a **colour** (the light takes that colour and that brightness) or a **number** 0–1 (only the
 * brightness: the colour stays the one on the faders). It is a pure function of time: see ir.ts.
 */

export type ParamType = "number" | "time" | "flag" | "color" | "colors" | "values" | "button" | "stick" | "trigger";
export type Lang = "en" | "it";

export interface Param {
  name: string;
  type: ParamType;
  /** As it would be written; missing = nothing unless given. */
  def?: string;
  en: string;
  it: string;
}

export const GROUPS = {
  nature: { en: "Nature", it: "Natura" },
  city: { en: "City and objects", it: "Città e oggetti" },
  party: { en: "Party and music", it: "Festa e musica" },
  live: { en: "Live, with the controller", it: "Dal vivo, con il controller" },
  move: { en: "Up, down, on, off", it: "Su, giù, acceso, spento" },
  colour: { en: "Colours", it: "Colori" },
  math: { en: "Mathematics", it: "Matematica" },
} as const;
export type GroupId = keyof typeof GROUPS;

export interface Fn {
  name: string;
  aliases?: string[];
  group: GroupId;
  gives: "color" | "number" | "either";
  params: Param[];
  /** Takes any number of values after the ones listed. */
  rest?: boolean;
  en: string;
  it: string;
  /** Whole lines, ready to use. */
  examples: string[];
  run: (a: Args, x: Ctx) => Val;
}

/** The light the formula is for. */
export interface Ctx {
  t: N;
  /** 0, 1, 2… among the lights of the line, and how many they are. */
  i: number;
  n: number;
  /** 0–1 along the lights of the line. */
  pos: number;
  num: (v: number) => N;
  snd: (which: number) => N;
  /** Something of the controller: see PAD in pad.ts. */
  pad: (which: number) => N;
  /** Something to tell who writes, without stopping. */
  hint: (code: string) => void;
}

/** The values given to a function, or the ones it has by itself. */
export interface Args {
  has: (name: string) => boolean;
  n: (name: string) => N;
  flag: (name: string) => boolean;
  /** Which button, stick or trigger: its place in the list. */
  pick: (name: string) => number;
  color: (name: string) => C;
  colors: (name: string) => C[];
  /** The positional values, as they are. */
  all: Val[];
  any: (name: string) => Val;
  /** A seed for this place in the code: `k` tells one use from the other; with `sync` every light has the same. */
  seed: (k: number, together?: boolean) => N;
}

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ */
/* Pieces used by many                                                  */
/* ------------------------------------------------------------------ */

/** A colour along a list: 0 = the first, 1 = the last. */
export function gradient(colors: C[], p: N): C {
  const s = p.clamp().mul(colors.length - 1);
  return colors.slice(1).reduce((c, next, i) => c.mix(next, s.sub(i).clamp()), colors[0]);
}

/** The item number `k` of a list (whole number from 0; it goes round). */
export function choose(items: C[], k: N): C {
  const at = k.floor().mod(items.length);
  return items.slice(1).reduce((c, next, i) => next.zip(c, (a, b) => at.eq(i + 1).if(a, b)), items[0]);
}

export function hsv(x: Pick<Ctx, "num">, h: N, s: N | number, v: N | number): C {
  const one = (k0: number) => {
    const k = h.mul(6).add(k0).mod(6);
    const dip = k.min(k.neg().add(4)).min(1).max(0);
    return x.num(1).mul(v).sub(dip.mul(s).mul(v));
  };
  return new C(one(5), one(3), one(1));
}

/** The number of the current stretch of time, when stretches last about `len` but never the same ("cuts"). */
function cut(t: N, len: N | number, seed: N): N {
  const u = t.div(len);
  const c = u.floor();
  return c.sub(u.sub(c).lt(seed.rnd(c).mul(0.8)));
}

/** 0 before zero, then a fall as fast as `k`. */
const decay = (d: N, k: number | N) => d.lt(0).if(0, d.mul(k).neg().exp());

/** Between `min` and `max` of the function. */
const between = (a: Args, v: N) => v.lerp(a.n("min"), a.n("max"));

/** `v` with the colour of the function, or alone (the colour of the faders) when none was given. */
const painted = (a: Args, v: N): Val => (a.has("color") ? a.color("color").mul(v) : v);

/* ------------------------------------------------------------------ */
/* Parameters used by many                                              */
/* ------------------------------------------------------------------ */

const speed: Param = { name: "speed", type: "number", def: "1", en: "1 is normal, 2 twice as fast, 0.5 half", it: "1 è normale, 2 il doppio, 0.5 la metà" };
const level: Param = { name: "level", type: "number", def: "1", en: "how bright at most, 0–1 (or 80%)", it: "luce massima, 0–1 (o 80%)" };
const seed: Param = { name: "seed", type: "number", en: "any number: another number, another chance", it: "un numero qualsiasi: cambiandolo cambia il caso" };
const sync: Param = { name: "sync", type: "flag", en: "all the lights do the same thing", it: "tutte le luci fanno la stessa cosa" };
const colorOr = (en: string, it: string): Param => ({ name: "color", type: "color", en, it });
const faderColor = colorOr("the colour; without it, the one on the faders", "il colore; se manca, quello dei cursori");
const min = (def: string): Param => ({ name: "min", type: "number", def, en: "how bright at least, 0–1", it: "luce minima, 0–1" });
const max: Param = { name: "max", type: "number", def: "1", en: "how bright at most, 0–1", it: "luce massima, 0–1" };
const time = (name: string, def: string, en: string, it: string): Param => ({ name, type: "time", def, en, it });
const colors = (def: string, en = "the colours", it = "i colori"): Param => ({ name: "colors", type: "colors", def, en, it });
const spread: Param = { name: "spread", type: "number", def: "0", en: "0 = all together; 1 = one whole turn from the first light to the last", it: "0 = tutte insieme; 1 = un giro intero dalla prima luce all'ultima" };
const x: Param = { name: "x", type: "number", en: "a number", it: "un numero" };

/** sin and cos: of a number, as in mathematics; or alone, a light that goes up and down. */
const wavy = (name: "sin" | "cos", it: string, en: string, start: number): Fn => ({
  name,
  group: "math",
  gives: "number",
  params: [{ ...x, en: "a number, in radians: the result goes from −1 to 1", it: "un numero, in radianti: il risultato va da −1 a 1" }, time("period", "4s", "without x: seconds of one up and down", "senza x: secondi di una salita e discesa"), min("0"), max, spread],
  en,
  it,
  examples: name === "sin" ? ["light(1-4) = sin(period=3s)", "light(1-4) = 0.5 + 0.5 * sin(t + i)"] : ["light(1-4) = cos(period=3s)"],
  run: (a, c) => {
    if (a.has("x")) {
      if (a.n("x").known !== null) c.hint("stillWave");
      return a.n("x")[name]();
    }
    return between(a, c.t.div(a.n("period")).sub(a.n("spread").mul(c.i / c.n)).mul(TAU).add(start).sin().mul(0.5).add(0.5));
  },
});

const sound = (name: string, which: number, en: string, it: string): Fn => ({
  name,
  group: "party",
  gives: "number",
  params: [{ name: "gain", type: "number", def: "1", en: "2 = twice as sensitive", it: "2 = il doppio più sensibile" }],
  en,
  it,
  examples: [`light(1-4) = ${name}()`],
  run: (a, c) => c.snd(which).mul(a.n("gain")).clamp(),
});

const math1 = (name: string, en: string, it: string, example: string, f: (v: N) => N): Fn => ({ name, group: "math", gives: "number", params: [x], en, it, examples: [example], run: (a) => f(a.n("x")) });

const button = (def: string): Param => ({ name: "button", type: "button", def, en: "which button of the controller", it: "quale pulsante del controller" });
const stick = (def: string): Param => ({ name: "stick", type: "stick", def, en: "which stick: left or right", it: "quale levetta: left (sinistra) o right (destra)" });
const across: Param = { name: "across", type: "flag", en: "the stick moves left and right, instead of up and down", it: "la levetta va a sinistra e a destra, invece che su e giù" };
const from0 = { ...min("0"), en: "the value at the bottom", it: "il valore in basso" };
const to1 = { ...max, en: "the value at the top", it: "il valore in alto" };
/** A stick that stays where it is left, 0–1, from where it starts. */
const kept = (a: Args, c: Ctx, sideways: boolean): N => {
  const k = c.pad(PAD.kept + a.pick("stick") * 2 + (sideways ? 0 : 1));
  const start = a.n("start").clamp();
  return k.lt(0).if(start.mul(k.add(1)), start.inv().mul(k).add(start));
};
/** What a flash of lightning does after it starts, `d` seconds ago: some quick strokes and a tail. `k` tells one from the other. */
const strokes = (d: N, k: N, s: (k: number) => N): N => {
  const second = s(1).rnd(k).mul(0.1).add(0.08);
  const third = second.add(s(2).rnd(k).mul(0.25)).add(0.1);
  return decay(d, 16)
    .mul(0.8)
    .max(decay(d.sub(second), 11))
    .max(decay(d.sub(third), 7).mul(s(3).rnd(k).lt(0.6).mul(0.75)))
    .max(decay(d.sub(second), 2.4).mul(0.22));
};

/** Number by number, or on each of red, green and blue. */
export function each(p: Val, q: Val, f: (a: N, b: N) => N): Val {
  if (p instanceof C) return q instanceof C ? p.zip(q, f) : p.map((v) => f(v, q as N));
  return q instanceof C ? q.map((v) => f(p as N, v)) : f(p as N, q as N);
}

/** Goes through a list: the item number `j` (whole number from 0), round and round. */
function along(v: Val, c: Pick<Ctx, "num">): (j: N) => Val {
  const items = Array.isArray(v) ? v.flat() : [v];
  const same = items.some((q) => q instanceof C) ? items.map((q) => (q instanceof C ? q : new C(q as N, q as N, q as N))) : items;
  return (j) => (same.length === 0 ? c.num(0) : same.slice(1).reduce<Val>((q, next, i) => each(next, q, (x1, y1) => j.mod(same.length).eq(i + 1).if(x1, y1)), same[0]));
}

const extreme = (name: "min" | "max", en: string, it: string, example: string): Fn => ({
  name,
  group: "math",
  gives: "either",
  params: [],
  rest: true,
  en,
  it,
  examples: [example],
  run: (a, c) => (a.all.length ? a.all.reduce((p, q) => each(p, q, (u, v) => u[name](v))) : c.num(0)),
});

/* ------------------------------------------------------------------ */
/* The functions                                                        */
/* ------------------------------------------------------------------ */

export const LIBRARY: Fn[] = [
  /* ---------------- Nature ---------------- */
  {
    name: "fire",
    aliases: ["campfire", "flames"],
    group: "nature",
    gives: "color",
    params: [speed, level, min("0.2"), colors("[#ff2200, #ff6a00, #ffb52e]", "from the darkest flame to the brightest", "dalla fiamma più scura alla più chiara"), sync, seed],
    en: "A crackling fire: reds, oranges and yellows that never stay still, each light on its own.",
    it: "Un fuoco che crepita: rossi, arancioni e gialli che non stanno mai fermi, ogni luce per conto suo.",
    examples: ["light(1-4) = fire()", "light(1-4) = fire(speed=0.6, level=70%)"],
    run: (a, c) => {
      const all = a.flag("sync");
      const t = c.t.mul(a.n("speed"));
      const s = (k: number) => a.seed(k, all);
      const flame = s(0).noise(t.mul(2.6)).mul(0.5).add(s(1).noise(t.mul(8)).mul(0.35)).add(s(2).noise(t.mul(0.9)).mul(0.15));
      const pop = s(3).rnd(t.mul(11).floor()).lt(0.05).mul(s(4).noise(t.mul(4)).mul(0.5).add(0.5));
      const v = flame.sub(0.2).div(0.6).clamp().max(pop);
      const p = v.mul(0.65).add(s(5).noise(t.mul(1.8)).mul(0.35));
      return gradient(a.colors("colors"), p).mul(v.lerp(a.n("min"), 1).mul(a.n("level")));
    },
  },
  {
    name: "candle",
    group: "nature",
    gives: "color",
    params: [{ ...colorOr("the colour of the flame", "il colore della fiamma"), def: "#ff8a2a" }, speed, level, sync, seed],
    en: "A candle: almost still, a small tremble, now and then a breath of air.",
    it: "Una candela: quasi ferma, un piccolo tremolio, ogni tanto un soffio d'aria.",
    examples: ["light(1) = candle()"],
    run: (a, c) => {
      const s = (k: number) => a.seed(k, a.flag("sync"));
      const t = c.t.mul(a.n("speed"));
      const wind = s(0).noise(t.mul(0.35)).sub(0.68).mul(3).clamp();
      const tremble = s(1).noise(t.mul(6)).mul(wind.lerp(0.12, 0.6));
      return a.color("color").mul(tremble.inv().sub(wind.mul(0.12)).mul(a.n("level")));
    },
  },
  {
    name: "embers",
    group: "nature",
    gives: "color",
    params: [speed, level, colors("[#5a0800, #ff3a00]"), seed],
    en: "What is left of a fire: dark reds that glow slowly.",
    it: "Le braci: rossi scuri che respirano piano.",
    examples: ["light(1-4) = embers()"],
    run: (a, c) => {
      const t = c.t.mul(a.n("speed"));
      const v = a.seed(0).noise(t.mul(0.5)).mul(0.75).add(a.seed(1).noise(t.mul(1.7)).mul(0.25));
      return gradient(a.colors("colors"), v).mul(v.lerp(0.25, 0.85).mul(a.n("level")));
    },
  },
  {
    name: "lightning",
    aliases: ["storm"],
    group: "nature",
    gives: "color",
    params: [
      speed,
      { ...colorOr("the colour of the flash", "il colore del lampo"), def: "#e4ecff" },
      time("every", "7s", "about how much time between two of them", "ogni quanto, più o meno"),
      level,
      { ...sync, en: "the same strength on every light (without it, each strike is stronger on some)", it: "la stessa forza su ogni luce (senza, ogni fulmine è più forte su alcune)" },
      seed,
    ],
    en: "A storm: lightning at random moments, each with its own flashes and its own strength. Dark in between.",
    it: "Una tempesta: fulmini a intervalli casuali, ognuno con i suoi lampi e la sua forza. Tra uno e l'altro buio.",
    examples: ["light(1-4) = lightning()", "light(1-4) = lightning(speed=0.9, color=#fffcf5)", "light(1-4) = #0a1a40 * 0.3 + lightning(every=10s)"],
    run: (a, c) => {
      const s = (k: number) => a.seed(k, true);
      const len = a.n("every").div(a.n("speed")).max(0.5);
      const u = c.t.div(len);
      const k = u.floor();
      // The first one comes soon, or it would seem that nothing works.
      const start = s(0).rnd(k).mul(k.eq(0).if(c.num(1.5).min(len.mul(0.5)), len.sub(1.5).max(0)));
      const d = u.sub(k).mul(len).sub(start);
      const flashes = strokes(d, k, s);
      const power = s(4).rnd(k).mul(0.5).add(0.5);
      const mine = a.flag("sync") ? c.num(1) : a.seed(5).rnd(k).mul(0.6).add(0.4);
      return a.color("color").mul(flashes.mul(power).mul(mine).mul(a.n("level")));
    },
  },
  {
    name: "water",
    group: "nature",
    gives: "color",
    params: [speed, level, colors("[#063a6b, #1291c8, #9fe6f5]", "from the deepest to the reflections", "dal più profondo ai riflessi"), seed],
    en: "Light reflected by water: blues that ripple.",
    it: "I riflessi dell'acqua: azzurri che ondeggiano.",
    examples: ["light(1-4) = water()", "light(1-4) = water(speed=0.4)"],
    run: (a, c) => {
      const t = c.t.mul(a.n("speed"));
      const p = a.seed(0).noise(t.mul(0.9)).mul(0.6).add(a.seed(1).noise(t.mul(2.3)).mul(0.4)).sub(0.25).mul(2).clamp();
      return gradient(a.colors("colors"), p).mul(p.lerp(0.4, 1).mul(a.n("level")));
    },
  },
  {
    name: "clouds",
    group: "nature",
    gives: "number",
    params: [time("every", "10s", "about how much time between two clouds", "ogni quanto passa una nuvola, più o meno"), min("0.35"), max, seed],
    en: "Clouds passing in front of the sun: the lights go down and up slowly, from the first to the last.",
    it: "Le nuvole davanti al sole: le luci calano e risalgono piano, dalla prima all'ultima.",
    examples: ["light(1-4) = clouds()", "light(1-4) = warm * clouds(every=15s)"],
    run: (a, c) => between(a, a.seed(0, true).noise(c.t.div(a.n("every")).mul(2).sub(c.pos).add(50)).sub(0.2).mul(1.8).clamp()),
  },
  {
    name: "sunrise",
    aliases: ["dawn"],
    group: "nature",
    gives: "color",
    params: [time("duration", "60s", "how long it takes", "quanto dura"), level],
    en: "Night becomes day, once: blue, pink, orange, warm white. Then it stays.",
    it: "Dalla notte al giorno, una volta sola: blu, rosa, arancione, bianco caldo. Poi resta così.",
    examples: ["light(1-4) = sunrise(3min)"],
    run: (a, c) => gradient(SUN(c), c.t.div(a.n("duration"))).mul(a.n("level")),
  },
  {
    name: "sunset",
    aliases: ["dusk"],
    group: "nature",
    gives: "color",
    params: [time("duration", "60s", "how long it takes", "quanto dura"), level],
    en: "Day becomes night, once. At the end the lights are off.",
    it: "Dal giorno alla notte, una volta sola. Alla fine le luci sono spente.",
    examples: ["light(1-4) = sunset(2min)"],
    run: (a, c) => gradient(SUN(c), c.t.div(a.n("duration")).inv()).mul(a.n("level")),
  },
  {
    name: "aurora",
    group: "nature",
    gives: "color",
    params: [speed, level, colors("[#00ff88, #00b3c8, #7a2bff]"), seed],
    en: "Northern lights: veils of green, blue and violet that drift from light to light.",
    it: "L'aurora boreale: veli verdi, azzurri e viola che scivolano da una luce all'altra.",
    examples: ["light(1-8) = aurora()"],
    run: (a, c) => {
      const t = c.t.mul(a.n("speed"));
      const p = a.seed(0, true).noise(t.mul(0.16).add(c.pos * 1.6));
      const v = a.seed(1, true).noise(t.mul(0.3).sub(c.pos * 2.2).add(100));
      return gradient(a.colors("colors"), p.sub(0.15).mul(1.45)).mul(v.lerp(0.2, 1).mul(a.n("level")));
    },
  },

  /* ---------------- City and objects ---------------- */
  {
    name: "television",
    aliases: ["tv"],
    group: "city",
    gives: "color",
    params: [speed, level, { ...colors("", "the colours of the pictures; without them, by chance", "i colori delle immagini; se mancano, a caso"), def: undefined }, sync, seed],
    en: "The light of a television on who is watching it: a colour for each shot, sudden cuts, back to the shot before, and a slight flicker. Every so often the scene changes, and its colours with it.",
    it: "La luce di un televisore addosso a chi lo guarda: un colore per ogni inquadratura, stacchi improvvisi, il ritorno all'inquadratura di prima, un leggero sfarfallio. Ogni tanto cambia la scena, e con lei i colori.",
    examples: ["light(1,2) = television()", "light(1,2) = tv(speed=0.7, level=60%)"],
    run: (a, c) => {
      const s = (k: number) => a.seed(k, true);
      const t = c.t.mul(a.n("speed"));
      const shot = cut(t, 2.6, s(0));
      const scene = shot.div(7).floor();
      const r = s(1).rnd(shot);
      // Within a scene three looks: the first comes back often, as the face of who is speaking does.
      const which = r.lt(0.5).if(0, r.lt(0.82).if(1, 2));
      const look = scene.mul(3).add(which);
      const given = a.has("colors") ? a.colors("colors") : [];
      const hue = given.length ? choose(given, s(2).rnd(look).mul(given.length).floor()) : hsv(c, s(2).rnd(look), s(3).rnd(look).mul(0.5).add(0.12), 1).zip(hsv(c, c.num(0.61), 0.45, 1), (p, q) => c.num(0.35).lerp(p, q));
      const bright = s(4).rnd(look).mul(0.6).add(0.4);
      const flick = s(5).noise(c.t.mul(9)).mul(0.16).add(s(6).noise(t.mul(1.1)).mul(0.2)).inv();
      const mine = a.flag("sync") ? c.num(1) : a.seed(7).noise(t.mul(0.7)).mul(0.2).inv();
      return hue.mul(bright.mul(flick).mul(mine).mul(a.n("level")));
    },
  },
  {
    name: "traffic",
    aliases: ["trafficlights", "cars"],
    group: "city",
    gives: "color",
    params: [
      speed,
      time("every", "3s", "about how much time between two cars", "ogni quanto passa un'auto, più o meno"),
      colors("[#fff0cc, #ff1608]", "the first for the cars that come, the second for the ones that go", "il primo per le auto che arrivano, il secondo per quelle che se ne vanno"),
      level,
      { name: "reverse", type: "flag", en: "they come from the other side", it: "arrivano dall'altra parte" },
      seed,
    ],
    en: "Cars going by: white headlights one way, red tail lights the other, from one light to the next.",
    it: "Le auto che passano: fari bianchi in un verso, luci rosse nell'altro, da una luce alla successiva.",
    examples: ["light(1-4) = traffic()", "light(1-4) = traffic(every=1.5s, speed=2)"],
    run: (a, c) => {
      const len = a.n("every").max(0.3);
      const u = c.t.div(len);
      const now = u.floor();
      const lanes = a.colors("colors").map((color, j) => {
        const s = (k: number) => a.seed(10 * j + k, true);
        const at = (j % 2 === 1) !== a.flag("reverse") ? 1 - c.pos : c.pos;
        const car = (k: N) => {
          const dur = s(0).rnd(k).add(1.3).div(a.n("speed"));
          const x = u.sub(k.add(s(1).rnd(k).mul(0.7))).mul(len).div(dur).mul(1.7).sub(0.35);
          const d = x.sub(at).div(0.17);
          return d.mul(d).neg().exp().mul(s(2).rnd(k).lt(0.85));
        };
        return color.mul([now, now.sub(1), now.sub(2)].map(car).reduce((p, q) => p.max(q)));
      });
      return lanes.reduce((p, q) => p.add(q)).mul(a.n("level"));
    },
  },
  {
    name: "semaphore",
    group: "city",
    gives: "color",
    params: [time("green", "6s", "seconds of green", "secondi di verde"), time("yellow", "2s", "seconds of yellow", "secondi di giallo"), time("red", "6s", "seconds of red", "secondi di rosso"), level],
    en: "A real traffic light at the crossroads: green, yellow, red.",
    it: "Il semaforo di un incrocio: verde, giallo, rosso.",
    examples: ["light(1) = semaphore()", "light(1) = semaphore(green=10s, red=4s)"],
    run: (a, c) => {
      const g = a.n("green");
      const y = g.add(a.n("yellow"));
      const all = y.add(a.n("red"));
      const p = c.t.div(all).frac().mul(all);
      const [green, yellow, red] = ["#00ff50", "#ff9a00", "#ff0000"].map((h) => rgb(c, h));
      return green.zip(yellow, (u, v) => p.lt(g).if(u, v)).zip(red, (u, v) => p.lt(y).if(u, v)).mul(a.n("level"));
    },
  },
  {
    name: "police",
    aliases: ["ambulance", "siren"],
    group: "city",
    gives: "color",
    params: [speed, colors("[#0a30ff]", "one colour, or more to share among the lights", "un colore, o più colori da dividere tra le luci"), level],
    en: "The flashing light of the police or an ambulance: quick bursts, one light and then the next.",
    it: "Il lampeggiante di polizia e ambulanza: raffiche veloci, una luce e poi l'altra.",
    examples: ["light(1,2) = police()", "light(1,2) = police(colors=[blue, red])"],
    run: (a, c) => {
      const p = c.t.mul(a.n("speed")).div(0.9).add(c.i % 2 ? 0.5 : 0).frac();
      const flash = (from: number) => c.num(from).le(p).mul(p.lt(from + 0.08));
      const list = a.colors("colors");
      return list[c.i % list.length].mul(flash(0).max(flash(0.15)).max(flash(0.3)).mul(a.n("level")));
    },
  },
  {
    name: "beacon",
    aliases: ["lighthouse"],
    group: "city",
    gives: "color",
    params: [time("period", "2s", "seconds of one turn", "secondi di un giro"), { ...colorOr("the colour", "il colore"), def: "amber" }, level, { name: "width", type: "number", def: "1", en: "2 = a beam twice as wide", it: "2 = un fascio largo il doppio" }],
    en: "A lamp that turns: a breakdown truck, a lighthouse. The beam goes round from light to light.",
    it: "Una luce che gira: il carro attrezzi, il faro. Il fascio passa da una luce all'altra.",
    examples: ["light(1-4) = beacon()", "light(1-4) = beacon(period=6s, color=white)"],
    run: (a, c) => {
      const v = c.t.div(a.n("period")).sub(c.i / c.n).mul(TAU).cos().max(0).pow(c.num(8).div(a.n("width").max(0.1)));
      return a.color("color").mul(v.mul(a.n("level")));
    },
  },
  {
    name: "neon",
    group: "city",
    gives: "either",
    params: [faderColor, speed, level, sync, seed],
    en: "A neon sign that is about to break: it stays on, buzzes, goes off, comes back.",
    it: "Un'insegna al neon che si sta rompendo: resta accesa, sfrigola, si spegne, torna.",
    examples: ["light(1) = neon(color=pink)"],
    run: (a, c) => {
      const s = (k: number) => a.seed(k, a.flag("sync"));
      const t = c.t.mul(a.n("speed"));
      const r = s(0).rnd(cut(t, 1.6, s(1)));
      const buzz = s(2).rnd(t.mul(14).floor()).lt(0.5).if(1, 0.06);
      const v = r.lt(0.6).if(s(3).noise(t.mul(12)).mul(0.08).inv(), r.lt(0.78).if(0.03, buzz));
      return painted(a, v.mul(a.n("level")));
    },
  },
  {
    name: "flicker",
    aliases: ["badbulb"],
    group: "city",
    gives: "either",
    params: [{ name: "amount", type: "number", def: "0.5", en: "0 = never, 1 = all the time", it: "0 = mai, 1 = di continuo" }, speed, level, faderColor, sync, seed],
    en: "A bulb with a bad contact: steady, then a few seconds of trembling.",
    it: "Una lampadina che fa contatto male: ferma, poi qualche secondo di tremolio.",
    examples: ["light(1) = flicker()", "light(1) = flicker(amount=0.9, speed=1.5)"],
    run: (a, c) => {
      const s = (k: number) => a.seed(k, a.flag("sync"));
      const t = c.t.mul(a.n("speed"));
      const bad = s(0).rnd(cut(t, 1.3, s(1))).lt(a.n("amount"));
      const v = bad.if(s(2).rnd(t.mul(16).floor()).mul(0.85).add(0.1), s(3).noise(t.mul(5)).mul(0.06).inv());
      return painted(a, v.mul(a.n("level")));
    },
  },
  {
    name: "cinema",
    aliases: ["projector"],
    group: "city",
    gives: "either",
    params: [faderColor, speed, level, seed],
    en: "The old film projector: a quick, light tremble and some darker frames.",
    it: "Il vecchio proiettore del cinema: un tremolio veloce e leggero, e qualche fotogramma più scuro.",
    examples: ["light(1) = cinema(color=#fff4dc)"],
    run: (a, c) => {
      const f = c.t.mul(a.n("speed")).mul(16).floor();
      const v = a.seed(0, true).rnd(f).mul(0.22).inv().sub(a.seed(1, true).rnd(f.div(3).floor()).lt(0.08).mul(0.35));
      return painted(a, v.mul(a.n("level")));
    },
  },
  {
    name: "welding",
    group: "city",
    gives: "color",
    params: [speed, { ...colorOr("the colour of the sparks", "il colore delle scintille"), def: "#cfe4ff" }, level, sync, seed],
    en: "A welder at work: bursts of violent, irregular flashes, then a pause.",
    it: "Un saldatore al lavoro: raffiche di lampi violenti e irregolari, poi una pausa.",
    examples: ["light(1) = welding()"],
    run: (a, c) => {
      const s = (k: number) => a.seed(k, a.flag("sync"));
      const t = c.t.mul(a.n("speed"));
      const on = s(0).rnd(cut(t, 1.7, s(1))).lt(0.6);
      return a.color("color").mul(on.mul(s(2).rnd(t.mul(22).floor()).pow(1.5).mul(0.85).add(0.15)).mul(a.n("level")));
    },
  },
  {
    name: "train",
    group: "city",
    gives: "color",
    params: [speed, { ...colorOr("the colour", "il colore"), def: "#ffe6b0" }, level],
    en: "The windows of a train going by (or the lamps of a tunnel, seen from the train).",
    it: "I finestrini di un treno che passa (o le lampade di una galleria, viste dal treno).",
    examples: ["light(1-4) = train(speed=1.5)"],
    run: (a, c) => {
      const p = c.t.mul(a.n("speed")).mul(1.6).sub(c.pos * 1.4).mul(TAU).cos();
      return a.color("color").mul(p.mul(1.6).add(0.1).clamp().mul(a.n("level")));
    },
  },
  {
    name: "paparazzi",
    aliases: ["photographers"],
    group: "city",
    gives: "color",
    params: [time("every", "1s", "for each light, about how much time between two flashes", "per ogni luce, ogni quanto scatta, più o meno"), { ...colorOr("the colour", "il colore"), def: "#f0f5ff" }, level, seed],
    en: "Camera flashes from every side, at random.",
    it: "I flash dei fotografi da ogni parte, a caso.",
    examples: ["light(1-6) = paparazzi()"],
    run: (a, c) => {
      const len = a.n("every").max(0.2);
      const u = c.t.div(len);
      const k = u.floor();
      const d = u.sub(k).sub(a.seed(0).rnd(k).mul(0.75)).mul(len);
      return a.color("color").mul(d.lt(0).if(0, d.sub(0.05).max(0).mul(-22).exp()).mul(a.seed(1).rnd(k).lt(0.65)).mul(a.n("level")));
    },
  },
  {
    name: "alarm",
    group: "city",
    gives: "color",
    params: [time("period", "1.2s", "seconds from one pulse to the next", "secondi tra un impulso e l'altro"), { ...colorOr("the colour", "il colore"), def: "red" }, level],
    en: "The light of an alarm that rises and falls.",
    it: "La luce di un allarme, che sale e scende.",
    examples: ["light(1-4) = alarm()"],
    run: (a, c) => a.color("color").mul(c.t.div(a.n("period")).mul(TAU).cos().mul(-0.5).add(0.5).pow(1.6).mul(a.n("level"))),
  },
  {
    name: "explosion",
    group: "city",
    gives: "color",
    params: [time("after", "0s", "when, from the start of the memory", "quando, dall'inizio della memoria"), { name: "size", type: "number", def: "1", en: "2 = it lasts twice as long", it: "2 = dura il doppio" }, level, seed],
    en: "One explosion: white, then orange, then red that goes out trembling.",
    it: "Un'esplosione, una sola: bianco, poi arancione, poi un rosso che si spegne tremando.",
    examples: ["light(1-4) = explosion(after=2s)"],
    run: (a, c) => {
      const d = c.t.sub(a.n("after")).div(a.n("size").max(0.05));
      const v = d.lt(0).if(0, d.mul(-0.9).exp().mul(a.seed(0).noise(c.t.mul(14)).mul(d.clamp()).mul(0.45).inv())).mul(d.div(5).clamp().inv());
      return gradient(["#ffffff", "#ffb84d", "#ff4a00", "#b01000"].map((h) => rgb(c, h)), d.div(2)).mul(v.mul(a.n("level")));
    },
  },
  {
    name: "fireworks",
    group: "party",
    gives: "color",
    params: [time("every", "2s", "for each light, about how much time between two", "per ogni luce, ogni quanto, più o meno"), colors("[red, gold, #00ff70, #2a7bff, magenta, white]"), level, seed],
    en: "Fireworks: a burst of colour that falls sparkling, now here, now there.",
    it: "I fuochi d'artificio: uno scoppio di colore che si spegne scintillando, ora qui, ora là.",
    examples: ["light(1-8) = fireworks()"],
    run: (a, c) => {
      const len = a.n("every").max(0.3);
      const u = c.t.div(len);
      const k = u.floor();
      const d = u.sub(k).sub(a.seed(0).rnd(k).mul(0.6)).mul(len);
      const list = a.colors("colors");
      const color = choose(list, a.seed(1).rnd(k).mul(list.length).floor());
      const v = decay(d, 2.4).mul(a.seed(2).noise(c.t.mul(22)).mul(0.5).inv()).mul(a.seed(3).rnd(k).lt(0.75));
      return color.mul(v.mul(a.n("level")));
    },
  },

  /* ---------------- Party and music ---------------- */
  {
    name: "disco",
    aliases: ["party"],
    group: "party",
    gives: "color",
    params: [
      { name: "listen", type: "flag", en: "follow the music that is playing", it: "segui la musica che suona" },
      time("every", "120bpm", "without listen: the beat (120bpm, or 0.5s)", "senza listen: il tempo (120bpm, oppure 0.5s)"),
      colors("[red, #00ff40, #1030ff, magenta, #ff7a00, cyan]"),
      { ...sync, en: "all the lights the same colour at the same moment", it: "tutte le luci dello stesso colore nello stesso momento" },
      { name: "gain", type: "number", def: "1", en: "with listen: 2 = twice as sensitive", it: "con listen: 2 = il doppio più sensibile" },
      level,
      seed,
    ],
    en: "A dance floor: a new colour on every beat, each light its own (or all the same, with sync).",
    it: "La discoteca: a ogni battito un colore nuovo, diverso per ogni luce (o uguale per tutte, con sync).",
    examples: ["light(1-4) = disco()", "light(1-4) = disco(listen)", "light(1-4) = disco(every=128bpm, sync)"],
    run: (a, c) => {
      const listen = a.flag("listen");
      const u = c.t.div(a.n("every"));
      const beat = listen ? c.snd(5) : u.floor();
      const list = a.colors("colors");
      // Another way of sharing the colours every eight beats; never the same colour twice in a row on a light.
      const step = a.seed(0, true).rnd(beat.div(8).floor()).mul(Math.max(1, list.length - 1)).floor().add(1);
      const color = choose(list, beat.add(step.mul(a.flag("sync") ? 0 : c.i)));
      const v = listen ? c.snd(4).max(c.snd(1).mul(0.8)).max(c.snd(0).mul(0.35)).mul(a.n("gain")).clamp() : u.frac().mul(-2.6).exp().mul(0.8).add(0.2);
      return color.mul(v.mul(a.n("level")));
    },
  },
  {
    name: "strobe",
    group: "party",
    gives: "either",
    params: [
      { name: "rate", type: "number", def: "8", en: "flashes a second, up to 20", it: "lampi al secondo, fino a 20" },
      { ...speed, en: "multiplies the rate", it: "moltiplica i lampi" },
      faderColor,
      { name: "duty", type: "number", def: "0.4", en: "how much of the time it is on, 0–1", it: "per quanto tempo resta accesa, 0–1" },
      level,
      { name: "random", type: "flag", en: "flashes at irregular moments, each light on its own", it: "lampi irregolari, ogni luce per conto suo" },
    ],
    en: "A strobe, on any light: also the ones without a strobe channel. Warn the audience.",
    it: "Una strobo con qualsiasi luce, anche senza il canale dedicato. Avvisa il pubblico.",
    examples: ["light(1-4) = strobe()", "light(1-4) = strobe(rate=12, color=white)"],
    run: (a, c) => {
      c.hint("strobe");
      const rate = a.n("rate").mul(a.n("speed")).clamp(0.05, 20);
      const u = c.t.mul(rate);
      // Never shorter than two frames, or some flashes would be lost.
      const on = u.frac().lt(a.n("duty").max(rate.mul(0.045)).min(0.8));
      return painted(a, on.mul(a.flag("random") ? a.seed(0).rnd(u.floor()).lt(0.5) : 1).mul(a.n("level")));
    },
  },
  {
    name: "christmas",
    aliases: ["fairylights", "xmas"],
    group: "party",
    gives: "color",
    params: [time("every", "1s", "how long each colour lasts", "quanto dura ogni colore"), colors("[red, #00ff30, #1030ff, gold]"), level, sync, { name: "chase", type: "flag", en: "the colours run along the lights", it: "i colori corrono lungo le luci" }, seed],
    en: "Christmas lights: every light its own colour, coming on and going off in turn.",
    it: "Le lucine di Natale: ogni luce il suo colore, che si accende e si spegne a turno.",
    examples: ["light(1-8) = christmas()", "light(1-8) = christmas(chase, every=0.5s)"],
    run: (a, c) => {
      const list = a.colors("colors");
      const together = a.flag("sync") || a.flag("chase");
      const u = c.t.div(a.n("every")).add(together ? 0 : a.seed(0).rnd(1));
      const color = choose(list, u.floor().sub(a.flag("sync") ? 0 : c.i));
      const v = a.flag("chase") ? c.num(1) : u.frac().mul(Math.PI).sin().max(0).pow(0.6);
      return color.mul(v.mul(a.n("level")));
    },
  },
  {
    name: "twinkle",
    aliases: ["stars", "sparkle"],
    group: "party",
    gives: "either",
    params: [faderColor, time("every", "1.5s", "how long each sparkle lasts", "quanto dura ogni scintillio"), { name: "amount", type: "number", def: "0.5", en: "how many lights at a time, 0–1", it: "quante luci alla volta, 0–1" }, min("0"), max, seed],
    en: "Stars: a light here and there comes on gently and goes off.",
    it: "Le stelle: qua e là una luce si accende piano e si spegne.",
    examples: ["light(1-8) = twinkle(color=#dfe9ff)"],
    run: (a, c) => {
      const u = c.t.div(a.n("every")).add(a.seed(0).rnd(1).mul(7));
      const s = u.frac().mul(Math.PI).sin();
      return painted(a, between(a, s.mul(s).mul(a.seed(1).rnd(u.floor()).lt(a.n("amount")))));
    },
  },
  sound("sound", 0, "How loud the music is now, 0–1.", "Quanto è forte la musica adesso, 0–1."),
  sound("bass", 1, "The low sounds: drums, bass.", "I suoni bassi: cassa, basso."),
  sound("mid", 2, "The middle sounds: voices, guitars.", "I suoni medi: voci, chitarre."),
  sound("treble", 3, "The high sounds: cymbals.", "I suoni acuti: piatti."),
  sound("beat", 4, "1 on every beat of the music, then it falls.", "1 a ogni battito della musica, poi scende."),
  {
    name: "vu",
    aliases: ["meter"],
    group: "party",
    gives: "color",
    params: [colors("[#00ff40, yellow, red]"), { name: "gain", type: "number", def: "1", en: "2 = twice as sensitive", it: "2 = il doppio più sensibile" }, level],
    en: "The bars of a stereo: the louder the music, the more lights come on.",
    it: "Le barre dello stereo: più la musica è forte, più luci si accendono.",
    examples: ["light(1-8) = vu()"],
    run: (a, c) => gradient(a.colors("colors"), c.num(c.pos)).mul(c.snd(0).mul(a.n("gain")).mul(c.n).sub(c.i).clamp().mul(a.n("level"))),
  },

  /* ---------------- Live, with the controller ---------------- */
  {
    name: "knob",
    group: "live",
    gives: "number",
    params: [stick("right"), { name: "start", type: "number", def: "50%", en: "where it is when the memory starts, 0–1", it: "dov'è quando parte la memoria, 0–1" }, from0, to1, across],
    en: "A knob moved by a stick: push it up or down, and when you let go it stays there. It can be the value of anything: how bright, how fast, how wide.",
    it: "Una manopola mossa con una levetta: la spingi su o giù, e quando la lasci resta lì. Può essere il valore di qualsiasi cosa: quanta luce, quanto veloce, quanto largo.",
    examples: ["light(1-4) = fire(level=knob())", "light(1-8) = chase(color=cyan) * knob(start=80%)", "light(1-8) = fire(speed=knob(right, min=0.3, max=4))"],
    run: (a, c) => between(a, kept(a, c, a.flag("across"))),
  },
  {
    name: "trigger",
    group: "live",
    gives: "number",
    params: [{ name: "which", type: "trigger", def: "r2", en: "which trigger: l2 or r2", it: "quale grilletto: l2 o r2" }, { ...from0, en: "the value when it is released", it: "il valore quando è rilasciato" }, { ...to1, en: "the value when it is pulled all the way", it: "il valore quando è premuto fino in fondo" }],
    en: "How far a trigger is pulled: the light follows your finger, and goes back when you let go.",
    it: "Quanto è premuto un grilletto: la luce segue il dito, e torna indietro quando lo lasci.",
    examples: ["light(1-8) = red * trigger()", "light(1-4) = fire(level=trigger(l2, min=20%))"],
    run: (a, c) => between(a, c.pad(PAD.trigger + a.pick("which"))),
  },
  {
    name: "strike",
    group: "live",
    gives: "color",
    params: [button("circle"), { ...colorOr("the colour of the flash", "il colore del lampo"), def: "#e4ecff" }, level, { ...sync, en: "the same strength on every light", it: "la stessa forza su ogni luce" }, seed],
    en: "Lightning on command: a stroke every time you press the button, never twice the same.",
    it: "Un fulmine a comando: un lampo ogni volta che premi il pulsante, mai due uguali.",
    examples: ["light(1-8) = strike()", "light(1-8) = #0a1a40 * 0.3 + strike(circle)"],
    run: (a, c) => {
      const b = a.pick("button");
      const k = c.pad(PAD.count + b);
      const s = (q: number) => a.seed(q, true);
      const mine = a.flag("sync") ? c.num(1) : a.seed(5).rnd(k).mul(0.5).add(0.5);
      return a.color("color").mul(strokes(c.pad(PAD.since + b), k, s).mul(mine).mul(a.n("level")));
    },
  },
  {
    name: "flash",
    group: "live",
    gives: "either",
    params: [button("circle"), faderColor, time("fade", "0.6s", "how long it takes to go out", "quanto ci mette a spegnersi"), { ...level }],
    en: "A flash every time you press the button, then it goes out.",
    it: "Un colpo di luce ogni volta che premi il pulsante, poi si spegne.",
    examples: ["light(1-4) = flash(circle, color=red)", "light(1-8) = blue * 30% + flash(square, color=white, fade=2s)"],
    run: (a, c) => {
      const left = c.pad(PAD.since + a.pick("button")).div(a.n("fade").max(0.03)).inv().clamp();
      return painted(a, left.mul(left).mul(a.n("level")));
    },
  },
  {
    name: "hold",
    group: "live",
    gives: "either",
    params: [button("square"), faderColor, time("in", "0s", "how long it takes to come on", "quanto ci mette ad accendersi"), time("out", "0.3s", "how long it takes to go out", "quanto ci mette a spegnersi"), { ...level }],
    en: "On while you hold the button down.",
    it: "Acceso finché tieni premuto il pulsante.",
    examples: ["light(1-4) = hold(square)", "light(1-4) = hold(l1, color=amber, in=1s, out=3s)"],
    run: (a, c) => {
      const b = a.pick("button");
      const [since, up] = [c.pad(PAD.since + b), c.pad(PAD.up + b)];
      const rise = (d: N) => d.div(a.n("in").max(0.001)).clamp();
      const fall = up.div(a.n("out").max(0.001)).inv().clamp();
      return painted(a, c.pad(PAD.held + b).if(rise(since), rise(since.sub(up)).mul(fall)).mul(a.n("level")));
    },
  },
  {
    name: "toggle",
    group: "live",
    gives: "either",
    params: [button("triangle"), faderColor, time("fade", "0.3s", "how long it takes to change", "quanto ci mette a cambiare"), { name: "on", type: "flag", en: "it starts on", it: "all'inizio è acceso" }, { ...level }],
    en: "One press turns it on, the next one off.",
    it: "Una pressione lo accende, la successiva lo spegne.",
    examples: ["light(1-4) = toggle(triangle)", "light(1-8) = toggle(triangle, on) * fire()"],
    run: (a, c) => {
      const b = a.pick("button");
      const p = c.pad(PAD.since + b).div(a.n("fade").max(0.001)).clamp();
      const odd = c.pad(PAD.count + b).add(a.flag("on") ? 1 : 0).mod(2);
      return painted(a, odd.if(p, p.inv()).mul(a.n("level")));
    },
  },
  {
    name: "next",
    group: "live",
    gives: "either",
    params: [
      { name: "values", type: "values", def: "[red, blue, green, gold]", en: "the list, in square brackets: colours, numbers or effects", it: "l'elenco, tra parentesi quadre: colori, numeri o effetti" },
      button("triangle"),
      time("fade", "0.5s", "how long to go to the next (0 = at once)", "quanto ci mette a passare al successivo (0 = di colpo)"),
    ],
    en: "A list you go through yourself: every press goes to the next, and after the last comes the first.",
    it: "Un elenco che scorri tu: ogni pressione passa al successivo, e dopo l'ultimo torna il primo.",
    examples: ["light(1-8) = next([red, blue, green])", "light(1-8) = next([fire(), water(), aurora()], square, fade=2s)"],
    run: (a, c) => {
      const b = a.pick("button");
      const k = c.pad(PAD.count + b);
      const p = c.pad(PAD.since + b).div(a.n("fade").max(0.001)).clamp();
      const at = along(a.any("values"), c);
      return each(at(k.sub(1).max(0)), at(k), (u, v) => p.lerp(u, v));
    },
  },
  {
    name: "tap",
    group: "live",
    gives: "either",
    params: [button("circle"), faderColor, time("every", "120bpm", "the rhythm before you tap yours", "il ritmo prima che tu batta il tuo"), min("0"), max],
    en: "Tap the button in time with the music, twice or more: the lights go on beating at your rhythm.",
    it: "Batti il pulsante a tempo con la musica, due volte o più: le luci continuano a pulsare al tuo ritmo.",
    examples: ["light(1-8) = tap()", "light(1-8) = tap(circle, color=magenta, min=10%)"],
    run: (a, c) => {
      const b = a.pick("button");
      const gap = c.pad(PAD.gap + b);
      const len = gap.lt(0.01).if(a.n("every"), gap).max(0.1);
      const from = c.pad(PAD.count + b).lt(1).if(c.t, c.pad(PAD.since + b));
      return painted(a, between(a, from.div(len).frac().mul(-2.8).exp()));
    },
  },
  {
    name: "pickcolor",
    aliases: ["colorwheel"],
    group: "live",
    gives: "color",
    params: [stick("left"), { name: "start", type: "color", def: "white", en: "the colour before you touch the stick", it: "il colore prima che tocchi la levetta" }, level],
    en: "The colour is where the stick points: up red, right green, left blue and violet. When you let go it stays.",
    it: "Il colore è dove punta la levetta: in alto rosso, a destra verde, a sinistra blu e viola. Quando la lasci resta quello.",
    examples: ["light(1-8) = pickcolor()", "light(1-8) = pickcolor(left, start=blue) * wave(3s, min=30%)"],
    run: (a, c) => {
      const hue = c.pad(PAD.hue + a.pick("stick"));
      return hsv(c, hue, 1, 1).zip(a.color("start"), (u, v) => hue.lt(0).if(v, u)).mul(a.n("level"));
    },
  },
  {
    name: "follow",
    group: "live",
    gives: "either",
    params: [stick("left"), { name: "width", type: "number", def: "2", en: "how many lights on at a time", it: "quante luci accese alla volta" }, faderColor, { name: "start", type: "number", def: "50%", en: "where it is when the memory starts: 0 the first light, 1 the last", it: "dov'è quando parte la memoria: 0 la prima luce, 1 l'ultima" }],
    en: "A light you carry from one lamp to the other with the stick, left and right: to follow somebody who walks.",
    it: "Una luce che porti da un faro all'altro con la levetta, a sinistra e a destra: per seguire chi cammina.",
    examples: ["light(1-8) = follow()", "light(1-8) = blue * 20% + follow(left, width=3, color=warm)"],
    run: (a, c) => painted(a, a.n("width").add(1).div(2).sub(kept(a, c, true).mul(c.n - 1).sub(c.i).abs()).clamp()),
  },
  {
    name: "stick",
    group: "live",
    gives: "number",
    params: [stick("left"), across],
    en: "Where a stick is, for formulas: 0 at rest, 1 all the way up (or right), −1 all the way down (or left).",
    it: "Dov'è una levetta, per le formule: 0 a riposo, 1 tutta in su (o a destra), −1 tutta in giù (o a sinistra).",
    examples: ["light(1-4) = abs(stick(left))", "light(1-4) = 0.5 + 0.5 * stick(right, across)"],
    run: (a, c) => c.pad(PAD.stick + a.pick("stick") * 2 + (a.flag("across") ? 0 : 1)),
  },
  {
    name: "presses",
    group: "live",
    gives: "number",
    params: [button("circle")],
    en: "How many times a button was pressed since the memory started, for formulas.",
    it: "Quante volte è stato premuto un pulsante da quando è partita la memoria, per le formule.",
    examples: ["light(1-8) = i <= presses(circle)"],
    run: (a, c) => c.pad(PAD.count + a.pick("button")),
  },

  /* ---------------- Up, down, on, off ---------------- */
  {
    name: "wave",
    group: "move",
    gives: "either",
    params: [time("period", "4s", "seconds of one up and down", "secondi di una salita e discesa"), min("0"), max, spread, faderColor],
    en: "Up and down, gently. With spread the wave runs along the lights.",
    it: "Su e giù, dolcemente. Con spread l'onda corre lungo le luci.",
    examples: ["light(1-4) = wave(3s)", "light(1-4) = wave(5s, min=20%, spread=1)"],
    run: (a, c) => painted(a, between(a, c.t.div(a.n("period")).sub(a.n("spread").mul(c.i / c.n)).mul(TAU).cos().mul(-0.5).add(0.5))),
  },
  {
    name: "breathe",
    group: "move",
    gives: "either",
    params: [time("period", "5s", "seconds of one breath", "secondi di un respiro"), min("0.1"), max, faderColor],
    en: "The breath of someone asleep: a short rise, a long fall.",
    it: "Il respiro di chi dorme: sale in fretta, scende con calma.",
    examples: ["light(1) = breathe(6s)"],
    run: (a, c) => painted(a, between(a, c.t.div(a.n("period")).mul(TAU).sub(Math.PI / 2).sin().exp().sub(1 / Math.E).div(Math.E - 1 / Math.E))),
  },
  {
    name: "heartbeat",
    group: "move",
    gives: "either",
    params: [time("every", "70bpm", "the heartbeat (70bpm)", "il battito (70bpm)"), min("0.1"), max, faderColor],
    en: "A heart: two beats close together, then a pause.",
    it: "Un cuore: due colpi vicini, poi una pausa.",
    examples: ["light(1) = heartbeat(color=red)", "light(1) = heartbeat(110bpm, color=red)"],
    run: (a, c) => {
      const p = c.t.div(a.n("every")).frac();
      return painted(a, between(a, decay(p, 7).max(decay(p.sub(0.3), 7).mul(0.7))));
    },
  },
  {
    name: "blink",
    aliases: ["square"],
    group: "move",
    gives: "either",
    params: [
      time("period", "1s", "seconds from one switching on to the next (or 120bpm)", "secondi tra un'accensione e l'altra (o 120bpm)"),
      { name: "duty", type: "number", def: "0.5", en: "how much of the time it is on, 0–1", it: "per quanto tempo resta accesa, 0–1" },
      { name: "alternate", type: "flag", en: "one light on, the next one off", it: "una luce accesa, la successiva spenta" },
      min("0"),
      max,
      faderColor,
    ],
    en: "On, off, on, off.",
    it: "Acceso, spento, acceso, spento.",
    examples: ["light(1-4) = blink()", "light(1-4) = blink(0.5s, alternate)"],
    run: (a, c) => painted(a, between(a, c.t.div(a.n("period")).add(a.flag("alternate") && c.i % 2 ? 0.5 : 0).frac().lt(a.n("duty")))),
  },
  {
    name: "chase",
    group: "move",
    gives: "either",
    params: [
      time("period", "2s", "seconds to go along all the lights", "secondi per percorrere tutte le luci"),
      { name: "width", type: "number", def: "1", en: "how many lights on at a time", it: "quante luci accese alla volta" },
      faderColor,
      { name: "bounce", type: "flag", en: "there and back", it: "avanti e indietro" },
      { name: "reverse", type: "flag", en: "from the last to the first", it: "dall'ultima alla prima" },
      { name: "hard", type: "flag", en: "without fading from one to the next", it: "senza sfumare tra una e l'altra" },
      min("0"),
      max,
    ],
    en: "One light after the other, in the order in which they are written.",
    it: "Una luce dopo l'altra, nell'ordine in cui sono scritte.",
    examples: ["light(1-8) = chase()", "light(1-8) = chase(1s, width=2, bounce, color=cyan)"],
    run: (a, c) => {
      const i = a.flag("reverse") ? c.n - 1 - c.i : c.i;
      const u = c.t.div(a.n("period"));
      let head: N;
      let d: N;
      if (a.flag("bounce")) {
        head = u.mod(2).sub(1).abs().inv().mul(c.n - 1);
        if (a.flag("hard")) head = head.add(0.5).floor();
        d = head.sub(i).abs();
      } else {
        head = u.frac().mul(c.n);
        if (a.flag("hard")) head = head.floor();
        const far = head.sub(i).abs();
        d = far.min(far.neg().add(c.n));
      }
      return painted(a, between(a, a.n("width").sub(1).div(2).add(1).sub(d).clamp()));
    },
  },
  {
    name: "triangle",
    group: "move",
    gives: "either",
    params: [time("period", "2s", "seconds of one up and down", "secondi di una salita e discesa"), min("0"), max, spread, faderColor],
    en: "Up and down in a straight line.",
    it: "Su e giù in linea retta.",
    examples: ["light(1-4) = triangle(2s)"],
    run: (a, c) => painted(a, between(a, c.t.div(a.n("period")).sub(a.n("spread").mul(c.i / c.n)).frac().mul(2).sub(1).abs().inv())),
  },
  {
    name: "saw",
    group: "move",
    gives: "either",
    params: [time("period", "2s", "seconds of one rise", "secondi di una salita"), min("0"), max, spread, faderColor],
    en: "It rises, and falls all at once. With min=1, max=0 it does the opposite.",
    it: "Sale, e cade di colpo. Con min=1, max=0 fa il contrario.",
    examples: ["light(1-4) = saw(2s)"],
    run: (a, c) => painted(a, between(a, c.t.div(a.n("period")).sub(a.n("spread").mul(c.i / c.n)).frac())),
  },
  {
    name: "rand",
    aliases: ["random"],
    group: "move",
    gives: "number",
    params: [speed, min("0"), max, time("every", "0.5s", "how long each value lasts", "quanto dura ogni valore"), { name: "smooth", type: "flag", en: "it slides from one value to the next", it: "scivola da un valore all'altro" }, sync, seed],
    en: "A random value, then another. On dmx() every channel has its own: so colour and brightness change at random.",
    it: "Un valore a caso, poi un altro. Su dmx() ogni canale ha il suo: così cambiano a caso intensità e colore.",
    examples: ["dmx(1-16) = rand(speed=0.7)", "light(1-4) = rand(smooth, every=2s, min=30%)"],
    run: (a, c) => {
      const s = a.seed(0, a.flag("sync"));
      const u = c.t.mul(a.n("speed")).div(a.n("every"));
      return between(a, a.flag("smooth") ? s.noise(u) : s.rnd(u.floor()));
    },
  },
  {
    name: "noise",
    group: "move",
    gives: "number",
    params: [speed, min("0"), max, sync, seed],
    en: "It wanders without ever repeating itself and without jumps: good for breaking the stillness of a scene.",
    it: "Vaga senza mai ripetersi e senza salti: utile per togliere immobilità a una scena.",
    examples: ["light(1-4) = noise(speed=0.3, min=70%)"],
    run: (a, c) => {
      const t = c.t.mul(a.n("speed"));
      const s = (k: number) => a.seed(k, a.flag("sync"));
      return between(a, s(0).noise(t).mul(0.7).add(s(1).noise(t.mul(2.7)).mul(0.3)));
    },
  },
  {
    name: "fade",
    group: "move",
    gives: "either",
    params: [
      { name: "from", type: "values", def: "0", en: "where it starts: a number or a colour", it: "da dove parte: un numero o un colore" },
      { name: "to", type: "values", def: "1", en: "where it ends", it: "dove arriva" },
      time("duration", "5s", "how long it takes", "quanto dura"),
      time("after", "0s", "when it starts", "quando comincia"),
    ],
    en: "From one value to another, once. Then it stays there.",
    it: "Da un valore a un altro, una volta sola. Poi resta lì.",
    examples: ["light(1-4) = fade(0, 1, 10s)", "light(1-4) = fade(blue, orange, 30s, after=5s)"],
    run: (a, c) => {
      const p = c.t.sub(a.n("after")).div(a.n("duration").max(0.001)).clamp();
      return each(a.any("from"), a.any("to"), (u, v) => p.lerp(u, v));
    },
  },
  {
    name: "after",
    group: "move",
    gives: "either",
    params: [time("start", "5s", "when, from the start of the memory", "quando, dall'inizio della memoria"), { name: "value", type: "values", def: "1", en: "what happens from then on", it: "che cosa succede da lì in poi" }, { name: "before", type: "values", def: "0", en: "what there is until then", it: "che cosa c'è fino ad allora" }],
    en: "First one thing, then another from a given moment.",
    it: "Prima una cosa, poi un'altra da un certo momento.",
    examples: ["light(1-4) = after(10s, fire(), before=candle())"],
    run: (a, c) => {
      const yet = c.t.lt(a.n("start"));
      return each(a.any("value"), a.any("before"), (u, v) => yet.if(v, u));
    },
  },
  {
    name: "cycle",
    group: "move",
    gives: "either",
    params: [
      { name: "values", type: "values", def: "[red, blue]", en: "the list, in square brackets: colours or numbers", it: "l'elenco, tra parentesi quadre: colori o numeri" },
      time("hold", "2s", "how long each one stays", "quanto resta ognuno"),
      time("fade", "0.5s", "how long to go to the next (0 = at once)", "quanto ci mette a passare al successivo (0 = di colpo)"),
      { name: "spread", type: "number", def: "0", en: "1 = each light one step ahead of the one before", it: "1 = ogni luce un passo avanti rispetto alla precedente" },
    ],
    en: "A list of colours (or brightnesses) one after the other, over and over.",
    it: "Un elenco di colori (o di intensità) uno dopo l'altro, e poi da capo.",
    examples: ["light(1-4) = cycle([red, amber, blue], hold=3s, fade=1s)", "light(1-4) = cycle([red, white], hold=1s, fade=0, spread=1)"],
    run: (a, c) => {
      const len = a.n("hold").add(a.n("fade")).max(0.02);
      const u = c.t.div(len).add(a.n("spread").mul(c.i));
      const k = u.floor();
      const p = u.sub(k).mul(len).sub(a.n("hold")).div(a.n("fade").max(0.0001)).clamp();
      const at = along(a.any("values"), c);
      return each(at(k), at(k.add(1)), (x1, y1) => p.lerp(x1, y1));
    },
  },

  /* ---------------- Colours ---------------- */
  {
    name: "rainbow",
    group: "colour",
    gives: "color",
    params: [time("period", "10s", "seconds to go through all the colours", "secondi per passare tutti i colori"), { ...spread, def: "1", en: "1 = the whole rainbow along the lights, 0 = all the same colour", it: "1 = tutto l'arcobaleno lungo le luci, 0 = tutte dello stesso colore" }, level],
    en: "All the colours, one into the other.",
    it: "Tutti i colori, uno dentro l'altro.",
    examples: ["light(1-8) = rainbow()", "light(1-4) = rainbow(30s, spread=0)"],
    run: (a, c) => hsv(c, c.t.div(a.n("period")).sub(a.n("spread").mul(c.i / c.n)), 1, a.n("level")),
  },
  {
    name: "randcolor",
    aliases: ["randomcolor"],
    group: "colour",
    gives: "color",
    params: [time("every", "1s", "how long each colour lasts", "quanto dura ogni colore"), { name: "smooth", type: "flag", en: "it slides from one colour to the next", it: "scivola da un colore all'altro" }, level, sync, seed],
    en: "A random colour, then another.",
    it: "Un colore a caso, poi un altro.",
    examples: ["light(1-4) = randcolor()", "light(1-4) = randcolor(5s, smooth, sync)"],
    run: (a, c) => {
      const s = a.seed(0, a.flag("sync"));
      const u = c.t.div(a.n("every"));
      const k = u.floor();
      const one = (q: N) => hsv(c, s.rnd(q), 0.9, a.n("level"));
      if (!a.flag("smooth")) return one(k);
      const p = u.sub(k);
      return one(k).mix(one(k.add(1)), p.mul(p).mul(p.mul(-2).add(3)));
    },
  },
  {
    name: "rgb",
    group: "colour",
    gives: "color",
    params: ["red", "green", "blue"].map((name) => ({ name, type: "number" as const, def: "0", en: "0–255", it: "0–255" })),
    en: "A colour from its red, green and blue. The same as writing #ff8000.",
    it: "Un colore dal suo rosso, verde e blu. È come scrivere #ff8000.",
    examples: ["light(1) = rgb(255, 128, 0)"],
    run: (a) => new C(a.n("red").div(255), a.n("green").div(255), a.n("blue").div(255)),
  },
  {
    name: "hsv",
    aliases: ["hsb"],
    group: "colour",
    gives: "color",
    params: [
      { name: "hue", type: "number", def: "0", en: "the colour on the wheel, 0–360: 0 red, 120 green, 240 blue", it: "il colore sulla ruota, 0–360: 0 rosso, 120 verde, 240 blu" },
      { name: "saturation", type: "number", def: "1", en: "0 = white, 1 = full colour", it: "0 = bianco, 1 = colore pieno" },
      { name: "value", type: "number", def: "1", en: "how bright, 0–1", it: "quanta luce, 0–1" },
    ],
    en: "A colour from its place on the colour wheel: easy to make it turn.",
    it: "Un colore dalla sua posizione sulla ruota dei colori: comodo per farlo girare.",
    examples: ["light(1-4) = hsv(20 * t, 1, 1)", "light(1-4) = hsv(200 + 30 * sin(t), 0.8, 1)"],
    run: (a, c) => hsv(c, a.n("hue").div(360), a.n("saturation").clamp(), a.n("value").max(0)),
  },
  {
    name: "kelvin",
    group: "colour",
    gives: "color",
    params: [{ name: "temperature", type: "number", def: "3200", en: "2000 candle, 3200 halogen, 5600 daylight, 8000 cold", it: "2000 candela, 3200 alogena, 5600 luce del giorno, 8000 freddo" }],
    en: "A white, warm or cold, from its temperature.",
    it: "Un bianco, caldo o freddo, dalla sua temperatura.",
    examples: ["light(1-4) = kelvin(3200) * 80%"],
    run: (a, c) => {
      const stops: [number, string][] = [[1500, "#ff6c00"], [2000, "#ff8912"], [2700, "#ffa757"], [3200, "#ffb87b"], [4000, "#ffcea6"], [5000, "#ffe4ce"], [6500, "#fff9fd"], [8000, "#dde6ff"], [12000, "#bfd3ff"]];
      const k = a.n("temperature");
      return stops.slice(1).reduce((col, [at, h], i) => col.mix(rgb(c, h), k.sub(stops[i][0]).div(at - stops[i][0]).clamp()), rgb(c, stops[0][1]));
    },
  },
  {
    name: "mix",
    aliases: ["lerp"],
    group: "colour",
    gives: "either",
    params: [
      { name: "a", type: "values", def: "0", en: "a colour or a number", it: "un colore o un numero" },
      { name: "b", type: "values", def: "1", en: "another one", it: "un altro" },
      { name: "amount", type: "number", def: "0.5", en: "0 = only the first, 1 = only the second", it: "0 = solo il primo, 1 = solo il secondo" },
    ],
    en: "Halfway between two colours (or two numbers).",
    it: "Una via di mezzo tra due colori (o due numeri).",
    examples: ["light(1-4) = mix(blue, magenta, wave(6s))"],
    run: (a) => each(a.any("a"), a.any("b"), (u, v) => a.n("amount").lerp(u, v)),
  },
  {
    name: "gradient",
    group: "colour",
    gives: "color",
    params: [{ name: "x", type: "number", def: "0", en: "0 = the first colour, 1 = the last", it: "0 = il primo colore, 1 = l'ultimo" }, colors("[blue, red]")],
    en: "A colour along a list of colours. With pos, a shade from the first light to the last.",
    it: "Un colore lungo un elenco di colori. Con pos, una sfumatura dalla prima luce all'ultima.",
    examples: ["light(1-8) = gradient(pos, [blue, magenta, orange])"],
    run: (a) => gradient(a.colors("colors"), a.n("x")),
  },
  {
    name: "brightness",
    group: "colour",
    gives: "number",
    params: [{ name: "color", type: "color", def: "white", en: "a colour", it: "un colore" }],
    en: "How bright a colour is, 0–1: takes the light of an effect without its colours.",
    it: "Quanta luce fa un colore, 0–1: prende la luce di un effetto senza i suoi colori.",
    examples: ["light(1-4) = blue * brightness(fire())"],
    run: (a) => a.color("color").peak(),
  },

  /* ---------------- Mathematics ---------------- */
  wavy("sin", "Il seno. Con un numero tra parentesi è quello della matematica; senza, una luce che sale e scende.", "The sine. With a number in the brackets it is the one of mathematics; without, a light that goes up and down.", 0),
  wavy("cos", "Il coseno: come il seno, ma parte dal massimo.", "The cosine: as the sine, but it starts from the top.", Math.PI / 2),
  math1("tan", "The tangent.", "La tangente.", "light(1) = abs(tan(t / 4)) / 5", (v) => v.sin().div(v.cos())),
  math1("abs", "The number without its sign.", "Il numero senza il segno.", "light(1) = abs(sin(t))", (v) => v.abs()),
  math1("sqrt", "The square root.", "La radice quadrata.", "light(1) = sqrt(wave(4s))", (v) => v.sqrt()),
  math1("exp", "e to the power of x.", "e elevato a x.", "light(1) = exp(-t / 3)", (v) => v.exp()),
  math1("floor", "The whole number just below.", "Il numero intero appena sotto.", "light(1) = floor(t) / 10", (v) => v.floor()),
  math1("ceil", "The whole number just above.", "Il numero intero appena sopra.", "light(1) = ceil(wave(4s) * 4) / 4", (v) => v.neg().floor().neg()),
  math1("round", "The nearest whole number.", "Il numero intero più vicino.", "light(1) = round(wave(4s))", (v) => v.add(0.5).floor()),
  math1("frac", "Only the part after the point: it makes anything start over.", "Solo la parte dopo la virgola: fa ricominciare da capo.", "light(1) = frac(t / 2)", (v) => v.frac()),
  extreme("min", "The smallest of the values.", "Il più piccolo dei valori.", "light(1) = min(t / 10, 0.8)"),
  extreme("max", "The largest of the values: two effects together, without adding up.", "Il più grande dei valori: due effetti insieme, senza sommarsi.", "light(1-4) = max(candle(), lightning())"),
  {
    name: "mod",
    group: "math",
    gives: "number",
    params: [x, { name: "y", type: "number", def: "1", en: "another number", it: "un altro numero" }],
    en: "What is left dividing x by y.",
    it: "Il resto di x diviso y.",
    examples: ["light(1-4) = mod(floor(t) + i, 2)"],
    run: (a) => a.n("x").mod(a.n("y")),
  },
  {
    name: "pow",
    group: "math",
    gives: "number",
    params: [x, { name: "y", type: "number", def: "2", en: "the power", it: "l'esponente" }],
    en: "x to the power of y. The same as x ^ y.",
    it: "x elevato a y. È come scrivere x ^ y.",
    examples: ["light(1) = pow(wave(2s), 3)"],
    run: (a) => a.n("x").pow(a.n("y")),
  },
  {
    name: "clamp",
    group: "math",
    gives: "number",
    params: [x, { ...min("0"), en: "never below this", it: "mai sotto questo" }, { ...max, en: "never above this", it: "mai sopra questo" }],
    en: "The number, kept between two others.",
    it: "Il numero, tenuto fra altri due.",
    examples: ["light(1) = clamp(sin(t) * 2, 0.1, 0.9)"],
    run: (a) => a.n("x").clamp(a.n("min"), a.n("max")),
  },
  {
    name: "smooth",
    aliases: ["smoothstep"],
    group: "math",
    gives: "number",
    params: [x, { name: "from", type: "number", def: "0", en: "where it starts to rise", it: "dove comincia a salire" }, { name: "to", type: "number", def: "1", en: "where it gets to 1", it: "dove arriva a 1" }],
    en: "0 before, 1 after, and a gentle passage between the two.",
    it: "0 prima, 1 dopo, e in mezzo un passaggio dolce.",
    examples: ["light(1) = smooth(t, 2, 6)"],
    run: (a) => {
      const p = a.n("x").sub(a.n("from")).div(a.n("to").sub(a.n("from"))).clamp();
      return p.mul(p).mul(p.mul(-2).add(3));
    },
  },
  {
    name: "if",
    group: "math",
    gives: "either",
    params: [
      { name: "condition", type: "number", def: "1", en: "a comparison: t < 5, i == 2", it: "un confronto: t < 5, i == 2" },
      { name: "yes", type: "values", def: "1", en: "the value when it is true", it: "il valore se è vero" },
      { name: "no", type: "values", def: "0", en: "the value when it is not", it: "il valore se non lo è" },
    ],
    en: "One thing or another, as the IF of Excel.",
    it: "Una cosa oppure un'altra, come il SE di Excel.",
    examples: ["light(1-4) = if(i == 1, fire(), candle())", "light(1-4) = if(t < 10, blue, red)"],
    run: (a) => each(a.any("yes"), a.any("no"), (u, v) => a.n("condition").if(u, v)),
  },
  ...(["and", "or"] as const).map(
    (name): Fn => ({
      name,
      group: "math",
      gives: "number",
      params: [x, { name: "y", type: "number", def: "1", en: "another comparison", it: "un altro confronto" }],
      en: name === "and" ? "True when both are." : "True when at least one is.",
      it: name === "and" ? "Vero se lo sono tutti e due." : "Vero se lo è almeno uno.",
      examples: [name === "and" ? "light(1-4) = if(and(t > 5, t < 10), 1, 0)" : "light(1-4) = if(or(i == 1, i == 4), 1, 0.3)"],
      run: (a) => {
        const p = a.n("x").eq(0).inv();
        const q = a.n("y").eq(0).inv();
        return name === "and" ? p.min(q) : p.max(q);
      },
    }),
  ),
  math1("not", "True becomes false, and the other way round.", "Il vero diventa falso, e viceversa.", "light(1-4) = not(mod(i, 2))", (v) => v.eq(0)),
];

function rgb(c: Pick<Ctx, "num">, hex: string): C {
  const n = parseInt(hex.slice(1), 16);
  return new C(c.num(((n >> 16) & 255) / 255), c.num(((n >> 8) & 255) / 255), c.num((n & 255) / 255));
}

/** The sky from night to day: brightness included. */
const SUN = (c: Ctx) => ["#000000", "#05071c", "#1c1640", "#5a2338", "#c2491f", "#ff8a3a", "#ffc583", "#fff0da"].map((h) => rgb(c, h));

/** Every name of a function, small letters → its function. */
export const FUNCTIONS = new Map<string, Fn>(LIBRARY.flatMap((f) => [f.name, ...(f.aliases ?? [])].map((n) => [n, f] as const)));

/** What can be written without brackets, besides the colours. */
export const VALUES: Record<string, { en: string; it: string }> = {
  t: { en: "seconds since the memory started", it: "i secondi da quando è partita la memoria" },
  i: { en: "the place of the light in the line: 1, 2, 3…", it: "il posto della luce nella riga: 1, 2, 3…" },
  n: { en: "how many lights there are in the line", it: "quante luci ci sono nella riga" },
  pos: { en: "the place of the light from 0 (the first) to 1 (the last)", it: "il posto della luce da 0 (la prima) a 1 (l'ultima)" },
  x: { en: "where the light is on the stage: 0 left, 1 right, seen from the audience", it: "dov'è la luce sul palco: 0 sinistra, 1 destra, viste dal pubblico" },
  y: { en: "where the light is on the stage: 0 front, 1 back", it: "dov'è la luce sul palco: 0 davanti, 1 in fondo" },
  fader: { en: "the light as it is on the faders", it: "la luce com'è sui cursori" },
  pi: { en: "3.14159…", it: "3.14159…" },
};
