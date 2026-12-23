/**
 * What another app (Cue) lists when it reads a `.tvideo`: the steps in order with name, picture, duration and kind.
 * To project them it uses `parseShow` + `Projector` with the ids found here.
 */
import { flatten, stepLength } from "./playback";
import { parseShow } from "./parse";
import type { LayerId, Show, StepKind } from "./types";

export interface LibraryItem {
  id: string;
  name: string;
  kind: StepKind;
  layer: LayerId;
  notes: string;
  /** Picture of the list: a part of the `.tvideo`, if there is one. */
  thumb: string | null;
  /** Seconds, when it has an end. */
  duration: number | null;
  skip: boolean;
  group: { id: string; name: string; index: number; count: number; auto: number | null; loop: boolean } | null;
}

export interface VideoLibrary {
  id: string;
  title: string;
  items: LibraryItem[];
  /** The show as the `Projector` wants it. */
  show: Show;
}

/** The icon of each kind of step (names of `packages/ui`), the same in Video and in Cue. */
export const KIND_ICON = { image: "image", video: "video", color: "droplet", text: "type", timer: "clock", camera: "camera", black: "blackout", live: "slides" } as const satisfies Record<StepKind, string>;

/** `showJson`: the parsed `show.json` of a `.tvideo`. Throws `ParseError`. */
export function readLibrary(showJson: unknown): VideoLibrary {
  const show = parseShow(showJson);
  const items = flatten(show).map(({ step, group, index }): LibraryItem => ({
    id: step.id,
    name: step.name,
    kind: step.kind,
    layer: step.layer,
    notes: step.notes,
    thumb: step.thumb ?? step.image?.part ?? null,
    duration: stepLength(step),
    skip: step.skip,
    group: group && { id: group.id, name: group.name, index, count: group.steps.length, auto: group.auto, loop: group.loop },
  }));
  return { id: show.id, title: show.title, items, show };
}

/** Files outside the `.tvideo` that the show needs, once each (paths as written in the show). */
export function neededFiles(show: Show): { path: string; kind: "video" | "live"; steps: string[] }[] {
  const out = new Map<string, { path: string; kind: "video" | "live"; steps: string[] }>();
  for (const { step } of flatten(show)) {
    const path = step.video?.path ?? (step.kind === "live" ? step.live?.path : undefined);
    if (!path) continue;
    const e = out.get(path) ?? { path, kind: step.kind === "live" ? ("live" as const) : ("video" as const), steps: [] };
    e.steps.push(step.id);
    out.set(path, e);
  }
  return [...out.values()];
}

/** Parts of the `.tvideo` the show uses: the others can be dropped at the next save. */
export function usedParts(show: Show): Set<string> {
  const parts = new Set<string>();
  const add = (p: string | undefined | null) => p && parts.add(p);
  for (const { step } of flatten(show)) {
    add(step.image?.part);
    add(step.thumb);
  }
  add(show.safety.image?.part);
  add(show.safety.thumb);
  return parts;
}
