import type { Lang, TFunc } from "@theatre-suite/core";
import { fmtNum } from "../lib/format";
import { COLOR_FUNCTIONS, fixtureType } from "../model/fixtureTypes";
import { placeOf } from "../model/ops";
import type { Fixture, GranveloDoc, Id } from "../model/types";
import { printTrussName } from "../print/printData";
import { facing, lightPosition, sceneryOutline } from "../stage/geometry";
import { plotGlyph, type PlotGlyph } from "./glyphs";

/**
 * The light plot ("Schema luci"): the stage seen from above with the bars where they really are and the lights
 * attached to them. Pure (tested): it only decides where everything goes; `PlotDrawing` draws it, the same on the
 * screen, on paper and on the phone.
 *
 * Drawing units: a symbol is always 32 units, so words and symbols read the same whatever the size of the stage; what
 * changes is how many units a metre takes (more when a bar is crowded). Two liberties, both only where needed: bars
 * closer than their words are moved apart, and an empty stretch of the house is shortened (`cut`). A light moved to
 * leave room to its neighbour keeps a thin line to where it really is.
 */

export const SYMBOL = 32;
const BASE_SCALE = 56;
/** Past this many units a metre, the addresses are shortened to the first channel before stretching further. */
const FULL_SCALE = 84;
const NUM_SIZE = 13;
export const SIZE = { number: NUM_SIZE, address: 11, name: 10, bar: 12.5, detail: 10.5 } as const;
/** How far the words reach above and below the middle of a light. */
const UP = SYMBOL / 2 + 4 + NUM_SIZE;
const GAP = 8;

export interface PlotOptions {
  /** The DMX address under each light. */
  addresses: boolean;
  /** The name of each light under it. */
  names: boolean;
  /** Names of the bars at their left ("side"), or above their left end ("above": narrow screens). */
  labels: "side" | "above";
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PlotLight {
  id: Id;
  number: number;
  glyph: PlotGlyph;
  /** Middle of the symbol. */
  x: number;
  y: number;
  /** Where the light really is, when the symbol had to move (null = it is there). */
  from: { x: number; y: number } | null;
  /** Degrees: the symbol, drawn facing up, turned where the light points. */
  rotate: number;
  /** "21", "21–27", "—" without address; "" when not asked for. */
  address: string;
  /** One or two lines. */
  name: string[];
  unused: boolean;
  /** Stands on the floor (or on a stand), or hangs with no bar. */
  stand: "bar" | "floor" | "free";
  /** Colour of the light: a fixed one, "mix" when it changes colour, null when it makes no light. */
  tint: string | null;
  /** Where it points (null for lights that shine all around or make no light). */
  aim: { x: number; y: number } | null;
  /** Everything of this light: symbol and words. */
  box: Box;
}

export interface PlotRow {
  id: string;
  /** A bar (drawn), or lights of the house that hang at the same depth (only named). */
  bar: boolean;
  y: number;
  x0: number;
  x1: number;
  name: string;
  /** How far from the front edge, and how high. */
  detail: [string, string];
  label: { x: number; y: number; anchor: "start" | "end" };
}

export interface PlotLayout {
  box: Box;
  stage: { x0: number; x1: number; back: number; front: number };
  /** Where "Back of the stage" and "Audience" are written. */
  backY: number;
  audienceY: number;
  /** Stands with more lights one above the other: the pole that joins them. */
  poles: { x: number; y0: number; y1: number }[];
  /** The empty house was shortened here (y of the mark), or null. */
  cut: number | null;
  rows: PlotRow[];
  lights: PlotLight[];
  pieces: { id: Id; points: string }[];
  /** The types used; `short` = the name of the symbol ("PAR"), the same for the types that share it. */
  legend: { glyph: PlotGlyph; name: string; short: string; count: number }[];
  marks: { floor: boolean; free: boolean };
}

/** "21–27", "21" when short or with one channel, "—" with no address. */
export function plotAddress(f: Pick<Fixture, "address" | "channels">, short = false): string {
  if (f.address === null) return "—";
  return short || f.channels.length < 2 ? String(f.address) : `${f.address}–${f.address + f.channels.length - 1}`;
}

/** A name on at most two lines of about 12 letters, cut with "…" when longer. */
export function nameLines(name: string, max = 12): string[] {
  const cut = (s: string) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  let first = words[0];
  let i = 1;
  while (i < words.length && `${first} ${words[i]}`.length <= max) first += ` ${words[i++]}`;
  const rest = words.slice(i).join(" ");
  return rest ? [cut(first), cut(rest)] : [cut(first)];
}

const sansW = (s: string, size: number) => s.length * size * 0.58;
const monoW = (s: string, size: number) => s.length * size * 0.61;

/**
 * Moves the items of a line apart so that none overlaps, each as close as possible to its place (least squares), in the
 * same order, between `lo` and `hi`. When they cannot fit they are spaced evenly.
 */
export function spread(items: { x: number; width: number }[], lo: number, hi: number): number[] {
  const n = items.length;
  if (!n) return [];
  const total = items.reduce((s, i) => s + i.width, 0);
  if (total > hi - lo + 1e-6) return items.map((_, i) => lo + ((hi - lo) / n) * (i + 0.5));
  const off = [0];
  for (let i = 1; i < n; i++) off.push(off[i - 1] + (items[i - 1].width + items[i].width) / 2);
  // Pool adjacent violators: groups that touch share the mean of what they asked for.
  const pools: { sum: number; n: number }[] = [];
  items.forEach((it, i) => {
    pools.push({ sum: it.x - off[i], n: 1 });
    while (pools.length > 1 && pools[pools.length - 2].sum / pools[pools.length - 2].n > pools[pools.length - 1].sum / pools[pools.length - 1].n) {
      const p = pools.pop()!;
      pools[pools.length - 1].sum += p.sum;
      pools[pools.length - 1].n += p.n;
    }
  });
  const min = lo + items[0].width / 2;
  const max = hi - items[n - 1].width / 2 - off[n - 1];
  const z = pools.flatMap((p) => Array<number>(p.n).fill(Math.min(max, Math.max(min, p.sum / p.n))));
  return z.map((v, i) => v + off[i]);
}

export const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.y0 < b.y1 - 0.01 && b.y0 < a.y1 - 0.01;

/** The nearest place to (x, y) where a box of this shape touches nothing. */
function freeSpot(x: number, y: number, shape: Box, taken: Box[]): { x: number; y: number } {
  const at = (dx: number, dy: number): Box => ({ x0: x + dx + shape.x0, y0: y + dy + shape.y0, x1: x + dx + shape.x1, y1: y + dy + shape.y1 });
  for (let r = 0; r <= 1200; r += 4) {
    const steps = r === 0 ? 1 : 24;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      // Outwards first: a light at the side goes further into the wings, not onto the stage.
      const dx = Math.cos(a) * r * (x < 0 ? -1 : 1);
      const dy = Math.sin(a) * r;
      const b = at(dx, dy);
      if (!taken.some((q) => overlap(b, q))) return { x: x + dx, y: y + dy };
    }
  }
  return { x, y };
}

interface Row {
  id: string;
  bar: boolean;
  /** Metres from the front edge, and height. */
  y: number;
  z: number;
  name: string;
  fixtures: Fixture[];
}

/** Bars, and the lights of the house grouped by depth (within 60 cm), from the back of the stage to the audience. */
function rowsOf(doc: GranveloDoc, t: TFunc): { rows: Row[]; loose: Fixture[] } {
  const by = new Map<Id, Fixture[]>();
  const house: Fixture[] = [];
  const loose: Fixture[] = [];
  for (const f of [...doc.fixtures].sort((a, b) => a.number - b.number)) {
    const p = placeOf(f, doc);
    if (p.kind === "truss") by.set(p.trussId, [...(by.get(p.trussId) ?? []), f]);
    else if (p.kind === "house") house.push(f);
    else loose.push(f);
  }
  const rows: Row[] = doc.trusses.map((tr) => ({ id: tr.id, bar: true, y: tr.y, z: tr.z, name: printTrussName(t, doc, tr.id), fixtures: by.get(tr.id) ?? [] }));
  const groups: Fixture[][] = [];
  for (const f of house.sort((a, b) => b.position.y - a.position.y)) {
    const g = groups.at(-1);
    if (g && Math.abs(g[0].position.y - f.position.y) <= 0.6) g.push(f);
    else groups.push([f]);
  }
  const mean = (fs: Fixture[], k: "y" | "z") => Math.round((fs.reduce((s, f) => s + f.position[k], 0) / fs.length) * 10) / 10;
  groups.forEach((g, i) => rows.push({ id: `house-${i}`, bar: false, y: mean(g, "y"), z: mean(g, "z"), name: t("In the house"), fixtures: g }));
  rows.sort((a, b) => b.y - a.y || b.z - a.z);
  return { rows, loose };
}

/** Everything the light plot draws. */
export function plotLayout(doc: GranveloDoc, t: TFunc, lang: Lang, opts: PlotOptions): PlotLayout {
  const { rows, loose } = rowsOf(doc, t);
  const half = doc.stage.width / 2;
  const reach = half + 0.15;
  const n = (v: number) => fmtNum(v, lang, 1);

  /* The words of a light and the room they take. */
  const words = (f: Fixture, short: boolean) => {
    const glyph = plotGlyph(f.typeId);
    const address = opts.addresses ? plotAddress(f, short) : "";
    const name = opts.names ? nameLines(f.name || t(fixtureType(f.typeId).name)) : [];
    const symbolW = glyph === "bar" ? SYMBOL * 1.75 : SYMBOL;
    // The colour mark sits at the right of the number, so the number takes its room on both sides.
    const width = Math.max(symbolW, sansW(String(f.number), SIZE.number) + 18, monoW(address, SIZE.address), ...name.map((l) => sansW(l, SIZE.name)));
    const down = SYMBOL / 2 + 4 + (address ? SIZE.address + 1 : 0) + name.length * (SIZE.name + 1.5);
    return { glyph, address, name, width: width + GAP, down };
  };

  /* How many units a metre takes. */
  const scaleFor = (short: boolean) => {
    let m = 0;
    for (const r of rows) {
      const xs = r.fixtures.map((f) => lightPosition(f, doc).x);
      const length = Math.max(reach, ...xs) - Math.min(-reach, ...xs);
      m = Math.max(m, r.fixtures.reduce((s, f) => s + words(f, short).width, 0) / length);
    }
    return m;
  };
  const full = scaleFor(false);
  const short = full > FULL_SCALE;
  const mx = Math.max(BASE_SCALE, short ? scaleFor(true) : full);
  const my = Math.min(mx, FULL_SCALE);

  /* Depth: true to scale, then opened where the words of two bars would touch and shortened where the house is empty. */
  const labelUp = opts.labels === "above" ? SIZE.bar + 6 : 0;
  const downOf = (r: Row) => Math.max(SYMBOL / 2, ...r.fixtures.map((f) => words(f, short).down));
  type Stop = { m: number; up: number; down: number; row?: Row };
  const stops: Stop[] = rows.map((r) => ({ m: r.y, up: (r.fixtures.length ? UP : 8) + labelUp, down: downOf(r), row: r }));
  stops.push({ m: doc.stage.depth, up: 0, down: 0 }, { m: 0, up: 0, down: 26 });
  stops.sort((a, b) => b.m - a.m);
  const ys: number[] = [];
  let cut: number | null = null;
  stops.forEach((s, i) => {
    if (i === 0) return void ys.push(-s.m * my);
    const prev = stops[i - 1];
    const need = prev.down + s.up + 8;
    let d = Math.max((prev.m - s.m) * my, prev.m === s.m && !(prev.row && s.row) ? 0 : need);
    if (s.m < 0) {
      const most = Math.max(need, 106);
      if (d > most) {
        d = most;
        // In the middle of what is left between the words above and below.
        cut ??= ys[i - 1] + (prev.down + d - s.up) / 2;
      }
    }
    ys.push(ys[i - 1] + d);
  });
  const toY = (m: number): number => {
    if (m >= stops[0].m) return ys[0] - (m - stops[0].m) * my;
    for (let i = 1; i < stops.length; i++) if (m >= stops[i].m) return ys[i - 1] + ((stops[i - 1].m - m) / (stops[i - 1].m - stops[i].m || 1)) * (ys[i] - ys[i - 1]);
    return ys.at(-1)! + Math.min(120, (stops.at(-1)!.m - m) * my);
  };
  const toX = (m: number) => m * mx;
  const yOfRow = new Map(stops.flatMap((s, i) => (s.row ? [[s.row.id, ys[i]] as const] : [])));
  const front = ys[stops.findIndex((s) => !s.row && s.m === 0)];
  const back = ys[stops.findIndex((s) => !s.row && s.m === doc.stage.depth)];

  /* The lights: along their bar first, then the others where there is room. */
  const lights: PlotLight[] = [];
  const taken: Box[] = [];
  const add = (f: Fixture, x: number, y: number, trueX: number, trueY: number, stand: PlotLight["stand"]) => {
    const w = words(f, short);
    const ty = fixtureType(f.typeId);
    const p = lightPosition(f, doc);
    const shines = !ty.point && ty.symbol !== "smoke";
    const box: Box = { x0: x - (w.width - GAP) / 2, y0: y - UP, x1: x + (w.width - GAP) / 2, y1: y + w.down };
    taken.push(box);
    lights.push({
      id: f.id,
      number: f.number,
      glyph: w.glyph,
      x,
      y,
      from: Math.hypot(trueX - x, trueY - y) > 5 ? { x: trueX, y: trueY } : null,
      rotate: ty.point ? 0 : facing(p, f.aim, "plan", 180),
      address: w.address,
      name: w.name,
      unused: f.unused,
      stand,
      tint: f.channels.some((c) => COLOR_FUNCTIONS.includes(c.function) && c.function !== "white") ? "mix" : ty.baseColor,
      aim: shines ? { x: toX(f.aim.x), y: toY(f.aim.y) } : null,
      box,
    });
  };
  const outRows: PlotRow[] = [];
  for (const r of rows) {
    const y = yOfRow.get(r.id)!;
    const items = r.fixtures.map((f) => ({ f, x: toX(lightPosition(f, doc).x), width: words(f, short).width })).sort((a, b) => a.x - b.x || a.f.number - b.f.number);
    const lo = Math.min(-reach * mx, ...items.map((i) => i.x - i.width / 2));
    const hi = Math.max(reach * mx, ...items.map((i) => i.x + i.width / 2));
    const xs = spread(items, lo, hi);
    items.forEach((it, i) => add(it.f, xs[i], y, it.x, y, r.bar ? "bar" : "free"));
    const [x0, x1] = r.bar ? [Math.min(-reach * mx, (xs[0] ?? 0) - SYMBOL / 2 - 4), Math.max(reach * mx, (xs.at(-1) ?? 0) + SYMBOL / 2 + 4)] : [xs[0], xs.at(-1)!];
    if (r.bar) taken.push({ x0, y0: y - 5, x1, y1: y + 5 });
    const far = n(Math.abs(r.y));
    const detail: PlotRow["detail"] = [r.y < 0 ? t("{y} m from the stage", { y: far }) : t("{y} m from the edge", { y: far }), t("{z} m high", { z: n(r.z) })];
    outRows.push({ id: r.id, bar: r.bar, y, x0, x1, name: r.name, detail, label: { x: x0, y: y - UP - 7, anchor: "start" } });
    if (opts.labels === "above") taken.push({ x0, y0: y - UP - 6 - SIZE.bar, x1: x0 + sansW(r.name, SIZE.bar) + sansW(detail.join(" · "), SIZE.detail) + 12, y1: y - UP - 3 });
  }
  /* The loose ones; those on the same stand (within 35 cm) go together, the highest first: up and down in the wings, side by side on stage. */
  const stands: { x: number; y: number; items: Fixture[] }[] = [];
  for (const f of [...loose].sort((a, b) => lightPosition(b, doc).z - lightPosition(a, doc).z || a.number - b.number)) {
    const p = lightPosition(f, doc);
    const s = stands.find((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 0.35 && q.items[0].mount.kind === f.mount.kind);
    if (s) s.items.push(f);
    else stands.push({ x: p.x, y: p.y, items: [f] });
  }
  const poles: PlotLayout["poles"] = [];
  for (const s of stands.sort((a, b) => a.items.length - b.items.length)) {
    const ws = s.items.map((f) => words(f, short));
    const w = Math.max(...ws.map((q) => q.width));
    const down = Math.max(...ws.map((q) => q.down)) + 4;
    const step = UP + down + 2;
    const k = s.items.length;
    const vertical = k > 1 && Math.abs(s.x) >= half;
    const [spanX, spanY] = vertical ? [0, step * (k - 1)] : [w * (k - 1), 0];
    const x = toX(s.x);
    const y = toY(s.y);
    const spot = freeSpot(x, y, { x0: -spanX / 2 - w / 2, y0: -spanY / 2 - UP, x1: spanX / 2 + w / 2, y1: spanY / 2 + down }, taken);
    s.items.forEach((f, i) => {
      const lx = spot.x + (vertical ? 0 : (i - (k - 1) / 2) * w);
      const ly = spot.y + (vertical ? (i - (k - 1) / 2) * step : 0);
      const moved = k === 1 || (!vertical && Math.hypot(spot.x - x, spot.y - y) > 5);
      add(f, lx, ly, moved ? x : lx, moved ? y : ly, f.mount.kind === "floor" ? "floor" : "free");
    });
    if (vertical) poles.push({ x: spot.x, y0: spot.y - spanY / 2, y1: spot.y + spanY / 2 });
  }
  lights.sort((a, b) => a.number - b.number);

  /* The paper around it. */
  const pieces = doc.scenery.map((s) => ({ id: s.id, points: sceneryOutline(s, "plan").map((q) => `${r1(toX(q.x))},${r1(toY(-q.y))}`).join(" ") }));
  const boxes = lights.map((l) => l.box);
  const left = Math.min(-half * mx - 40, ...boxes.map((b) => b.x0), ...outRows.map((r) => r.x0));
  if (opts.labels === "side") for (const r of outRows) r.label = { x: left - 14, y: r.y, anchor: "end" };
  const labelW = opts.labels === "side" && outRows.length ? Math.max(...outRows.map((r) => Math.max(sansW(r.name, SIZE.bar), ...r.detail.map((d) => sansW(d, SIZE.detail))))) + 14 : 0;
  const right = Math.max(half * mx + 40, ...boxes.map((b) => b.x1), ...outRows.map((r) => r.x1));
  const lastRow = outRows.at(-1);
  const box: Box = {
    x0: left - labelW - 10,
    y0: Math.min(back - 26, ...boxes.map((b) => b.y0), ...outRows.map((r) => r.y - 10 - labelUp)) - 8,
    x1: right + 10,
    y1: Math.max(front + 34, lastRow ? lastRow.y + 16 : 0, ...boxes.map((b) => b.y1)) + 8,
  };
  // The quiet words of the stage step aside when a light is on them.
  const wordAt = (y: number, dir: -1 | 1, text: string) => {
    const w = text.length * 4.6 + 8;
    for (;;) {
      const hit = boxes.find((b) => overlap({ x0: -w, y0: y - 10, x1: w, y1: y + 3 }, b));
      if (!hit) return y;
      y = dir < 0 ? hit.y0 - 5 : hit.y1 + 12;
    }
  };
  const backY = wordAt(back - 9, -1, t("Back of the stage"));
  const audienceY = wordAt(front + 19, 1, t("Audience"));
  box.y0 = Math.min(box.y0, backY - 20);
  box.y1 = Math.max(box.y1, audienceY + 14);
  const legend: PlotLayout["legend"] = [];
  for (const f of doc.fixtures) {
    const ty = fixtureType(f.typeId);
    const name = t(ty.name);
    const e = legend.find((x) => x.name === name);
    if (e) e.count++;
    else legend.push({ glyph: plotGlyph(f.typeId), name, short: glyphName(t, plotGlyph(f.typeId)), count: 1 });
  }
  return {
    box,
    stage: { x0: -half * mx, x1: half * mx, back, front },
    backY,
    audienceY,
    poles,
    cut,
    rows: outRows,
    lights,
    pieces,
    legend,
    marks: { floor: lights.some((l) => l.stand === "floor"), free: lights.some((l) => l.stand === "free") },
  };
}

/** The name of a symbol, for the key on the screen. */
function glyphName(t: TFunc, g: PlotGlyph): string {
  switch (g) {
    case "pc":
      return t("PC");
    case "flood":
      return t("Halogen");
    case "profile":
      return t("Profile");
    case "par":
      return t("PAR");
    case "wash":
      return t("Moving head wash");
    case "spot":
      return t("Moving head spot");
    case "bar":
      return t("LED bar");
    case "strobe":
      return t("Strobe");
    case "bulb":
      return t("Bulb");
    case "smoke":
      return t("Smoke");
  }
}

const r1 = (v: number) => Math.round(v * 10) / 10;
