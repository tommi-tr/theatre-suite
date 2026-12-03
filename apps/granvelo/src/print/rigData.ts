import type { TFunc } from "@theatre-suite/core";
import { fixtureType, type SymbolKind } from "../model/fixtureTypes";
import { placeOf, trussesInOrder } from "../model/ops";
import type { Fixture, GranveloDoc, Id } from "../model/types";
import { lightPosition } from "../stage";
import { printTrussName } from "./printData";

/**
 * The plot "by truss", as the one drawn by hand for La Piccola Ribalta: every truss is a line with its black tag at the
 * left (the back of the stage at the top, the house at the bottom), the lights along it in their order from left to right,
 * each with its symbol, its number and its DMX channels ("31·32·33"). It adds to the plan seen from above and to the list,
 * it does not replace them. Pure (tested); `RigSheet` only draws it. Units: the sheet is 1000 wide.
 */

export const RIG_W = 1000;
/** Where the lights can go along a line (after the tags). */
export const RIG_LO = 150;
export const RIG_HI = 975;
const ROW_H = 132;

/** How a light is drawn on this sheet (a schematic, not the plan's symbol). */
export type RigGlyph = "fresnel" | "profile" | "par" | "parBig" | "head" | "headSpot" | "bar" | "other";

export interface RigLight {
  id: Id;
  number: number;
  glyph: RigGlyph;
  /** For "other": the plan's symbol. */
  symbol: SymbolKind;
  /** Written above the symbol ("PAR"), or "" for the lights that carry their number inside (PC, profile). */
  label: string;
  /** Under the symbol: the DMX channels, "31·32·33", "41–56" when many, "—" without address; "" when it says the same as the number. */
  channels: string;
  /** The number is written inside the symbol (PC, halogen, profile). */
  numberInside: boolean;
  unused: boolean;
  /** Centre on the sheet. */
  x: number;
  /** Profiles lean towards the centre of the stage: −1 pointing left, 1 pointing right. */
  lean: -1 | 1;
  /** Width taken on the line (symbol and its words). */
  width: number;
}

export interface RigRow {
  key: string;
  /** Tag: small line above, big line below ("AMERICANA" / "3"). */
  tagSmall: string;
  tagBig: string;
  /** A truss (double line) or a place without a bar (floating, floor, house). */
  bar: boolean;
  /** In the house: outside the dashed outline of the stage, lights pointing up. */
  house: boolean;
  y: number;
  lights: RigLight[];
}

export interface RigData {
  rows: RigRow[];
  /** The dashed outline of the stage: from the top of the first row to the bottom of the last on stage (null if none). */
  stage: { top: number; bottom: number } | null;
  height: number;
}

/** "31·32·33" (each channel), "41–56" when there are more than six, "—" with no address. */
export function rigChannels(f: Pick<Fixture, "address" | "channels">): string {
  if (f.address === null) return "—";
  const n = f.channels.length;
  if (n > 6) return `${f.address}–${f.address + n - 1}`;
  return Array.from({ length: n }, (_, i) => String(f.address! + i)).join("·");
}

function glyphOf(f: Fixture): RigGlyph {
  const ty = fixtureType(f.typeId);
  switch (ty.symbol) {
    case "pc":
      return "fresnel";
    case "profile":
      return "profile";
    case "par":
      return f.channels.length >= 7 ? "parBig" : "par";
    case "wash":
      return "head";
    case "spot":
      return "headSpot";
    case "bar":
      return "bar";
    default:
      return "other";
  }
}

function labelOf(t: TFunc, f: Fixture, g: RigGlyph): string {
  switch (g) {
    case "fresnel":
    case "profile":
      return "";
    case "par":
    case "parBig":
      return t("PAR");
    case "head":
    case "headSpot":
      return t("Moving head");
    case "bar":
      return t("LED bar");
    default: {
      const s = fixtureType(f.typeId).symbol;
      return s === "bulb" ? t("Bulb") : s === "smoke" ? t("Smoke") : t(fixtureType(f.typeId).name);
    }
  }
}

const GLYPH_W: Record<RigGlyph, number> = { fresnel: 34, profile: 52, par: 52, parBig: 66, head: 40, headSpot: 40, bar: 200, other: 44 };
/** Rough width of a word on the sheet (monospace, 9.5 units a letter for the small labels). */
const textW = (s: string, size: number) => s.length * size * 0.62;

/** Spreads the lights along the line, keeping their order and as close as possible to where they are. */
export function spread(items: { x: number; width: number }[], lo: number, hi: number): number[] {
  const n = items.length;
  if (n === 0) return [];
  const xs = items.map((i) => i.x);
  const gap = (i: number) => (items[i - 1].width + items[i].width) / 2;
  const total = items.reduce((s, i) => s + i.width, 0);
  if (total > hi - lo) {
    // Too many for the line: same order, evenly spaced.
    const step = (hi - lo) / n;
    return items.map((_, i) => lo + step * (i + 0.5));
  }
  xs[0] = Math.max(xs[0], lo + items[0].width / 2);
  for (let i = 1; i < n; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap(i));
  xs[n - 1] = Math.min(xs[n - 1], hi - items[n - 1].width / 2);
  for (let i = n - 2; i >= 0; i--) xs[i] = Math.min(xs[i], xs[i + 1] - gap(i + 1));
  return xs;
}

/** Everything the sheet by truss draws. */
export function rigData(doc: GranveloDoc, t: TFunc): RigData {
  const pos = new Map(doc.fixtures.map((f) => [f.id, lightPosition(f, doc)]));
  const half = doc.stage.width / 2;
  const allX = [...pos.values()].map((p) => p.x);
  const minX = Math.min(-half, ...allX);
  const maxX = Math.max(half, ...allX);
  const toSheet = (x: number) => RIG_LO + 20 + ((x - minX) / Math.max(0.01, maxX - minX)) * (RIG_HI - RIG_LO - 40);

  const light = (f: Fixture): RigLight => {
    const glyph = glyphOf(f);
    const label = labelOf(t, f, glyph);
    const numberInside = glyph === "fresnel" || glyph === "profile";
    let channels = rigChannels(f);
    if (numberInside && f.channels.length === 1 && f.address === f.number) channels = "";
    const shownLabel = numberInside ? "" : `${f.number} · ${label}`;
    const width = Math.max(GLYPH_W[glyph], glyph === "bar" ? 0 : textW(shownLabel, 9.5), textW(channels, 11)) + 18;
    const p = pos.get(f.id)!;
    return { id: f.id, number: f.number, glyph, symbol: fixtureType(f.typeId).symbol, label: shownLabel, channels, numberInside, unused: f.unused, x: toSheet(p.x), lean: p.x <= 0 ? 1 : -1, width };
  };
  const line = (fixtures: Fixture[]) => {
    const ls = fixtures.map(light).sort((a, b) => a.x - b.x || a.number - b.number);
    const xs = spread(ls, RIG_LO, RIG_HI);
    return ls.map((l, i) => ({ ...l, x: xs[i] }));
  };

  const by = new Map<string, Fixture[]>();
  for (const f of doc.fixtures) {
    const k = placeOf(f, doc);
    const key = k.kind === "truss" ? `truss:${k.trussId}` : k.kind;
    by.set(key, [...(by.get(key) ?? []), f]);
  }
  const tag = (name: string): [string, string] => {
    const up = name.toUpperCase();
    const ord = /^(\d+)ª\s+(.+)$/.exec(up);
    if (ord) return [ord[2], ord[1]];
    const last = /^(.+)\s+(\S{1,6})$/.exec(up);
    if (last) return [last[1], last[2]];
    return ["", up];
  };
  type Pending = Omit<RigRow, "y">;
  const stageRows: Pending[] = [];
  const houseRows: Pending[] = [];
  // On stage: the trusses from the back (top of the sheet) to the front, then the lights floating over the stage, then on the floor.
  const trusses = [...trussesInOrder(doc)].reverse();
  for (const tr of trusses) {
    const fs = by.get(`truss:${tr.id}`) ?? [];
    const [s, b] = tag(printTrussName(t, doc, tr.id));
    const row: Pending = { key: tr.id, tagSmall: s, tagBig: b, bar: true, house: tr.y < 0, lights: line(fs) };
    (tr.y < 0 ? houseRows : stageRows).push(row);
  }
  if (by.has("floatingStage")) stageRows.push({ key: "floatingStage", tagSmall: "", tagBig: t("Floating").toUpperCase(), bar: false, house: false, lights: line(by.get("floatingStage")!) });
  if (by.has("floor")) stageRows.push({ key: "floor", tagSmall: "", tagBig: t("On the floor").toUpperCase(), bar: false, house: false, lights: line(by.get("floor")!) });
  if (by.has("house")) houseRows.push({ key: "house", tagSmall: "", tagBig: t("In the house").toUpperCase(), bar: false, house: true, lights: line(by.get("house")!) });

  const rows: RigRow[] = [];
  let y = 70;
  for (const r of stageRows) {
    rows.push({ ...r, y });
    y += ROW_H;
  }
  const stage = stageRows.length ? { top: 22, bottom: y - ROW_H + 66 } : null;
  if (houseRows.length) y += stageRows.length ? 34 : 0;
  for (const r of houseRows) {
    rows.push({ ...r, y });
    y += ROW_H;
  }
  return { rows, stage, height: y - ROW_H + 80 };
}
