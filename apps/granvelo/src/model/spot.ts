import { aimHead, headLooksAt, headModel, headMoved, readHeadPosition, withHeadPosition } from "./heads";
import type { Fixture, GranveloDoc, Vec3 } from "./types";

/**
 * Moving the lit spot of a head on the plan of the stage (the right stick of the controller): the person thinks of the
 * place on the floor, pan and tilt are worked out from it. Pure.
 */

/** How far outside the stage the spot may go (metres): the wings, the first rows. */
const AROUND = 2;
/** A head never turns faster than this (degrees per second): far or badly placed spots are reached, not jumped to. */
const MAX_TURN = 240;

/** A movement going on: where the spot is wanted, and the exact position behind the rounded channels. */
export interface SpotMove {
  target: Vec3;
  pan: number;
  tilt: number;
  /** The channels as written last: when they differ, something else moved the head and the movement starts again. */
  row: number[];
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** `by`: metres on the plan (x to the right seen from the audience, y towards the back). `f` must be a moving head. */
export function moveSpot(f: Fixture, doc: Pick<GranveloDoc, "trusses" | "stage">, row: readonly number[], by: { x: number; y: number }, dt: number, before?: SpotMove): { row: number[]; move: SpotMove } {
  const model = headModel(f, doc);
  const shown = readHeadPosition(f, row)!;
  const w = doc.stage.width / 2 + AROUND;
  const same = before && !headMoved(f, before.row, row);
  const pos = same ? { pan: before.pan, tilt: before.tilt } : shown;
  let from: Vec3;
  if (same) from = before.target;
  else {
    const at = headLooksAt(f, doc, row)!;
    // A beam that does not reach the floor comes down inside the stage.
    from = at.z < 0.01 ? at : { x: clamp(at.x, -w, w), y: clamp(at.y, -AROUND, doc.stage.depth + AROUND), z: 0 };
  }
  // From outside it may come in, never go further out.
  const to = (x: number, y: number): Vec3 => ({ x: clamp(x, Math.min(-w, from.x), Math.max(w, from.x)), y: clamp(y, Math.min(-AROUND, from.y), Math.max(doc.stage.depth + AROUND, from.y)), z: 0 });
  // At the end of the travel it slides along it instead of stopping.
  const ways = [to(from.x + by.x, from.y + by.y), to(from.x + by.x, from.y), to(from.x, from.y + by.y)];
  const reach = (p: Vec3) => aimHead(model, p, pos).reached;
  const target = ways.find(reach) ?? (reach({ ...from, z: 0 }) ? { ...from, z: 0 } : ways[0]);
  const aim = aimHead(model, target, pos);
  const turn = (a: number, b: number, range: number) => a + clamp(b - a, (-MAX_TURN * dt) / range, (MAX_TURN * dt) / range);
  const next = { pan: turn(pos.pan, aim.pan, model.panRange), tilt: turn(pos.tilt, aim.tilt, model.tiltRange) };
  const out = withHeadPosition(f, row, next);
  return { row: out, move: { target, ...next, row: out } };
}
