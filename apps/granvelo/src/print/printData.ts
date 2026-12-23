import type { Lang, TFunc } from "@theatre-suite/core";
import { fixtureType } from "../model/fixtureTypes";
import { lastChannel } from "../model/addresses";
import { listGroups, trussOrdinal, type PlaceKey } from "../model/ops";
import type { Fixture, GranveloDoc, Id } from "../model/types";
import { fmtAddress, fmtNum } from "../lib/format";
import { lightPosition } from "../stage/geometry";
import { plotGlyph, type PlotGlyph } from "../plot/glyphs";

/**
 * What the electricians' list says, as plain data (pure, tested); the drawing is `plot/layout`. The sheets
 * (PrintSheets.tsx) only draw it, on white paper.
 */

/** "16 novembre 2026": the date on every sheet. */
export const sheetDate = (date: Date, lang: Lang): string => new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", { dateStyle: "long" }).format(date);

/** Name of a truss: the user's, or the automatic one from its order front to back. */
export function printTrussName(t: TFunc, doc: Pick<GranveloDoc, "trusses">, trussId: Id): string {
  const tr = doc.trusses.find((x) => x.id === trussId);
  return tr?.name || t("Truss {n}", { n: trussOrdinal(doc, trussId) });
}

function placeName(t: TFunc, doc: Pick<GranveloDoc, "trusses">, key: PlaceKey): string {
  switch (key.kind) {
    case "house":
      return t("In the house");
    case "truss":
      return printTrussName(t, doc, key.trussId);
    case "floatingStage":
      return t("Floating over the stage");
    default:
      return t("On the floor");
  }
}

/** "021" or "021–023"; "—" for a light with no address. */
export function addressRange(f: Pick<Fixture, "address" | "channels">): string {
  if (f.address === null) return "—";
  const last = lastChannel(f)!;
  return last === f.address ? fmtAddress(f.address) : `${fmtAddress(f.address)}–${fmtAddress(last)}`;
}

/* ------------------------------------------------------------------ */
/* The list                                                             */
/* ------------------------------------------------------------------ */

export interface ListRow {
  id: Id;
  number: number;
  name: string;
  type: string;
  glyph: PlotGlyph;
  channels: number;
  /** First DMX address ("021") or "—". */
  address: string;
  /** "021–023". */
  range: string;
  /** Where on its bar, or where in the room: "X 1,5 m" for a light on a bar; "X · Y · Z" otherwise. */
  position: string;
  unused: boolean;
}

export interface ListGroup {
  key: string;
  title: string;
  /** More about the place ("2,5 m from the front, 4 m high") or "". */
  detail: string;
  rows: ListRow[];
}

export interface ListData {
  groups: ListGroup[];
  lights: number;
  unused: number;
}

/** The list of lights grouped by position, like the one on screen (house, bars front to back, floating, floor). */
export function listData(doc: GranveloDoc, t: TFunc, lang: Lang): ListData {
  const n = (v: number) => fmtNum(v, lang, 2);
  const groups: ListGroup[] = [];
  let total = 0;
  let unused = 0;
  for (const g of listGroups(doc)) {
    if (g.fixtures.length === 0) continue;
    const truss = g.key.kind === "truss" ? doc.trusses.find((x) => x.id === (g.key as { trussId: Id }).trussId) : undefined;
    const rows: ListRow[] = g.fixtures.map((f) => {
      const p = lightPosition(f, doc);
      total++;
      if (f.unused) unused++;
      return {
        id: f.id,
        number: f.number,
        name: f.name || t(fixtureType(f.typeId).name),
        type: t(fixtureType(f.typeId).name),
        glyph: plotGlyph(f.typeId),
        channels: f.channels.length,
        address: f.address === null ? "—" : fmtAddress(f.address),
        range: addressRange(f),
        position: f.mount.kind === "truss" && truss ? `X ${n(p.x)} m` : `X ${n(p.x)} · Y ${n(p.y)} · Z ${n(p.z)} m`,
        unused: f.unused,
      };
    });
    groups.push({
      key: g.key.kind === "truss" ? `truss:${g.key.trussId}` : g.key.kind,
      title: placeName(t, doc, g.key),
      detail: truss ? `${t(truss.y < 0 ? "{y} m from the stage" : "{y} m from the edge", { y: n(Math.abs(truss.y)) })}, ${t("{z} m high", { z: n(truss.z) })}` : "",
      rows,
    });
  }
  return { groups, lights: total, unused };
}
