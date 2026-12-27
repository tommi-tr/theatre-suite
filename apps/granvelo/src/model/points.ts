import { uid } from "@theatre-suite/core";
import { headModel, headSetup, isHead, recalcTies, type RecalcReport, type Ties } from "./heads";
import { type GranveloDoc, type HeadSetup, type Id, type Memory, type StagePoint, type Vec3 } from "./types";

/** Points of the stage and the moving heads tied to them: the changes of the document (pure). The geometry is in heads.ts. */

const round2 = (v: number) => Math.round(v * 100) / 100;
const place = (p: Vec3): Vec3 => ({ x: round2(p.x), y: round2(p.y), z: round2(Math.max(0, p.z)) });

/** Height of a new point: the chest of a person standing there. */
export const POINT_HEIGHT = 1.3;

export function addPoint(doc: GranveloDoc, name: string, position?: Vec3): { doc: GranveloDoc; id: Id } {
  const points = doc.points ?? [];
  const p: StagePoint = { id: uid(), name: name.trim(), position: place(position ?? { x: 0, y: doc.stage.depth / 2, z: POINT_HEIGHT }) };
  return { doc: { ...doc, points: [...points, p] }, id: p.id };
}

export function renamePoint(doc: GranveloDoc, id: Id, name: string): GranveloDoc {
  return { ...doc, points: (doc.points ?? []).map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) };
}

const withPosition = (doc: GranveloDoc, id: Id, position: Vec3): GranveloDoc => ({ ...doc, points: (doc.points ?? []).map((p) => (p.id === id ? { ...p, position: place(position) } : p)) });

/** The point only, without touching the memories: the preview while it is dragged. */
export const previewPoint = withPosition;

/** Moves a point and points again the heads tied to it, in every memory. */
export const movePoint = (doc: GranveloDoc, id: Id, position: Vec3): RecalcReport => recalcTies(withPosition(doc, id, position), id);

const cleanTies = (m: Memory, keep: (fixture: Id, point: Id) => boolean): Memory => {
  if (!m.points) return m;
  const left = Object.entries(m.points).filter(([f, p]) => keep(f, p));
  if (left.length === Object.keys(m.points).length) return m;
  const { points: _gone, ...rest } = m;
  return left.length ? { ...rest, points: Object.fromEntries(left) } : rest;
};

/** Deletes a point: the heads stay where they are, no longer tied. */
export function removePoint(doc: GranveloDoc, id: Id): GranveloDoc {
  const { points, ...rest } = doc;
  const left = (points ?? []).filter((p) => p.id !== id);
  return { ...rest, ...(left.length ? { points: left } : {}), memories: doc.memories.map((m) => cleanTies(m, (_, p) => p !== id)) };
}

/** Drops the ties of lights that are gone or are no longer moving heads. */
export function tidyTies(doc: GranveloDoc): GranveloDoc {
  const heads = new Set(doc.fixtures.filter(isHead).map((f) => f.id));
  const memories = doc.memories.map((m) => cleanTies(m, (f) => heads.has(f)));
  return memories.every((m, i) => m === doc.memories[i]) ? doc : { ...doc, memories };
}

/** The memories (in number order) with a head tied to the point. */
export const memoriesTiedTo = (doc: Pick<GranveloDoc, "memories">, id: Id): Memory[] => doc.memories.filter((m) => Object.values(m.points ?? {}).includes(id)).sort((a, b) => a.number - b.number);

/** The heads tied to the point in some memory. */
export const headsTiedTo = (doc: Pick<GranveloDoc, "memories">, id: Id): Id[] => [...new Set(doc.memories.flatMap((m) => Object.entries(m.points ?? {}).filter(([, p]) => p === id).map(([f]) => f)))];

/** Travels or calibration of a head: its ties are calculated again in every memory. */
export function setHeadSetup(doc: GranveloDoc, id: Id, patch: Partial<HeadSetup>): RecalcReport {
  const next = {
    ...doc,
    fixtures: doc.fixtures.map((f) => {
      if (f.id !== id) return f;
      const head: HeadSetup = { ...headSetup(f), ...patch };
      if (!head.calibration) delete head.calibration;
      return { ...f, head };
    }),
  };
  return recalcTies(next);
}

const sameTies = (a: Ties | undefined, b: Ties | undefined) => {
  const x = Object.entries(a ?? {});
  return x.length === Object.keys(b ?? {}).length && x.every(([f, p]) => b?.[f] === p);
};
export const tiesDiffer = (a: Ties | undefined, b: Ties | undefined) => !sameTies(a, b);

/** "Salva" with the ties of the desk. */
export function saveTies(doc: GranveloDoc, memoryId: Id, ties: Ties): GranveloDoc {
  return {
    ...doc,
    memories: doc.memories.map((m) => {
      if (m.id !== memoryId) return m;
      const { points: _old, ...rest } = m;
      return Object.keys(ties).length ? { ...rest, points: { ...ties } } : rest;
    }),
  };
}


type Placed = Pick<GranveloDoc, "fixtures" | "trusses">;

/** Does some moving head stand, or turn, in another way than before (moved, hung elsewhere, calibrated, another aim)? */
export function headsPosed(before: Placed | null | undefined, after: Placed | null | undefined): boolean {
  if (!before || !after || (before.fixtures === after.fixtures && before.trusses === after.trusses)) return false;
  const old = new Map(before.fixtures.map((f) => [f.id, f]));
  return after.fixtures.some((f) => {
    const was = old.get(f.id);
    return !!was && isHead(f) && isHead(was) && JSON.stringify(headModel(was, before)) !== JSON.stringify(headModel(f, after));
  });
}

/** After any change of the document: heads tied to a point keep looking at it, also when it is the light that moved. */
export const followHeads = (before: GranveloDoc, after: GranveloDoc): GranveloDoc => (after.points?.length && headsPosed(before, after) ? recalcTies(after).doc : after);
