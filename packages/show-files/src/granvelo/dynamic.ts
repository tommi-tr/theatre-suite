import { Play, compile, overlay, pretendPad, pretendSound, programChannels, type Compiled, type Rig, type RigHead } from "@theatre-suite/light-code";
import type { EngineFx } from "./engine";
import { isOnOff } from "./fixtureTypes";
import { headLooksAt, headModel, headSetup, readHeadPosition } from "./heads";
import { intensityMaskOf, litCount, stateUniverse, stateValues } from "./memories";
import { lightPosition } from "./stage";
import type { Fixture, FixtureValues, GranveloDoc, Id, Memory } from "./types";
import { fixtureFactors, valuesOf } from "./universe";

/**
 * Dynamic memories: a memory with a **code** (`light(1-4) = fire()`, see packages/light-code) moves some of its lights
 * by itself. The memory still has its values like any other: the lights the code does not name stay there, and the
 * effects that give only a brightness take the colour from there. The code is worked out here, with the lights of the
 * show as they are now, and sent to the engine, which plays it.
 */

type CodeDoc = Pick<GranveloDoc, "fixtures" | "groups" | "stage" | "trusses">;

/** A memory with something written in its code. */
export const isDynamic = (m: { code?: string }): boolean => !!m.code?.trim();

/** How a moving head is mounted and where it looks now; undefined for the other lights. */
function rigHead(f: Fixture, doc: CodeDoc, row: readonly number[]): RigHead | undefined {
  const near = readHeadPosition(f, row);
  const at = headLooksAt(f, doc, row);
  if (!near || !at) return undefined;
  const [x, y] = [at.x / doc.stage.width + 0.5, at.y / doc.stage.depth];
  const onStage = at.z < 0.01 && x >= 0 && x <= 1 && y >= 0 && y <= 1;
  return { model: headModel(f, doc), calibrated: !!headSetup(f).calibration, near, looksAt: onStage ? { x, y } : null };
}

/** The lights as the code sees them. `values` = the ones on the faders; `groups` false = the groups are not applied. */
export function codeRig(doc: CodeDoc, values: FixtureValues, groups = true): Rig {
  const factors = fixtureFactors(doc);
  const share = (v: number, size: number) => (size > 0 ? Math.min(1, Math.max(0, v / size)) : 0.5);
  return {
    lights: doc.fixtures.map((f) => {
      const at = lightPosition(f, doc);
      return {
        id: f.id,
        number: f.number,
        name: f.name,
        channels: f.channels.map((c) => c.function),
        address: f.address,
        unused: f.unused,
        onOff: isOnOff(f),
        base: valuesOf(f, values),
        factor: groups ? (factors.get(f.id) ?? 1) : 1,
        x: share(at.x + doc.stage.width / 2, doc.stage.width),
        y: share(at.y, doc.stage.depth),
        head: rigHead(f, doc, valuesOf(f, values)),
      };
    }),
    groups: doc.groups.map((g) => ({ name: g.name, ids: g.fixtureIds })),
    stage: { width: doc.stage.width, depth: doc.stage.depth },
  };
}

/** Works out a code over some values. The last ones are kept: the same question is asked at every frame of a preview. */
export function compileFor(doc: CodeDoc, values: FixtureValues, code: string, groups = true): Compiled {
  const hit = recent.find((r) => r.code === code && r.values === values && r.fixtures === doc.fixtures && r.lists === doc.groups && r.stage === doc.stage && r.trusses === doc.trusses && r.groups === groups);
  if (hit) return hit.out;
  const out = compile(code, codeRig(doc, values, groups));
  recent.unshift({ code, values, fixtures: doc.fixtures, lists: doc.groups, stage: doc.stage, trusses: doc.trusses, groups, out });
  recent.length = Math.min(recent.length, 8);
  return out;
}
const recent: { code: string; values: FixtureValues; fixtures: unknown; lists: unknown; stage: unknown; trusses: unknown; groups: boolean; out: Compiled }[] = [];

/** The effect the engine plays over `values`; null when the code says nothing. The key is the code: see `EngineFx`. */
export function codeFx(doc: CodeDoc, values: FixtureValues, code: string | undefined): EngineFx | null {
  if (!code?.trim()) return null;
  const { program } = compileFor(doc, values, code);
  return programChannels(program).length ? { key: code.trim(), program } : null;
}

export const memoryFx = (doc: CodeDoc, memory: Pick<Memory, "state" | "code">): EngineFx | null => (isDynamic(memory) ? codeFx(doc, stateValues(doc, memory.state), memory.code) : null);

/* ------------------------------------------------------------------ */
/* Still pictures                                                       */
/* ------------------------------------------------------------------ */

/** Moments looked at to choose the picture of a memory that moves. */
const MOMENTS = [0.4, 0.9, 1.3, 1.7, 2.2, 3.1, 4.3, 5.9, 8.3, 12.1, 18.7, 27.3];

/** Pictures already made, by the state of the memory. */
const pictures = new WeakMap<object, { code: string; fixtures: unknown; out: Uint8Array }>();

/**
 * The 512 values that show a memory in a still picture (thumbnails, lists), before the groups: its own, and for a
 * dynamic one the brightest among a few moments (a storm is not a dark stage).
 */
export function memoryPicture(doc: CodeDoc, memory: Pick<Memory, "state" | "code">): Uint8Array {
  const still = stateUniverse(doc, memory.state);
  if (!isDynamic(memory)) return still;
  const known = pictures.get(memory.state);
  if (known && known.code === memory.code && known.fixtures === doc.fixtures) return known.out;
  const { program } = compileFor(doc, stateValues(doc, memory.state), memory.code!, false);
  const mask = intensityMaskOf(doc);
  let out = still;
  let best = -1;
  const play = new Play(program, 0, 0, undefined, pretendPad(program.pad));
  for (const t of MOMENTS) {
    // The same time for the hands, which are pretended like the music.
    play.advance(t, pretendSound(t));
    const u = overlay(program, t, pretendSound(t), new Uint8Array(still), play);
    const light = u.reduce((s, v, i) => s + (mask[i] ? v : 0), 0);
    if (light > best) {
      best = light;
      out = u;
    }
  }
  pictures.set(memory.state, { code: memory.code!, fixtures: doc.fixtures, out });
  return out;
}

/** How many used lights give light in a memory, the ones that follow its code included. */
export function memoryLit(doc: CodeDoc, memory: Pick<Memory, "state" | "code">): number {
  if (!isDynamic(memory)) return litCount(doc, memory.state);
  return litCount(doc, { binding: "address", dmx: Array.from(memoryPicture(doc, memory)) });
}

/** The lights whose brightness or colour follows the code. */
export const controlledLights = (doc: CodeDoc, values: FixtureValues, code: string | undefined): Map<Id, Set<number>> => (code?.trim() ? compileFor(doc, values, code).controlled : new Map());
