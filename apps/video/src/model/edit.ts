/** Changes to the list of steps. Pure: a show in, a show out. */
import { flatten, isGroup, newGroup, type Entry, type Group, type Show, type Step } from "@theatre-suite/projection";
import { uid } from "@theatre-suite/core";

/** A place in the list: before the n-th entry of the show (`group: null`) or of a group. */
export interface Place {
  group: string | null;
  index: number;
}

export const findGroup = (show: Show, id: string): Group | null => (show.entries.find((e) => e.id === id && isGroup(e)) as Group | undefined) ?? null;

/** The steps of a selection, with groups opened, in the order of the list. */
export const selectedSteps = (show: Show, ids: readonly string[]): Step[] => flatten(show).filter((f) => ids.includes(f.step.id) || (f.group && ids.includes(f.group.id))).map((f) => f.step);

/** Every id of the list in order; steps of the closed groups are left out. */
export const visibleIds = (show: Show, closed: readonly string[]): string[] => show.entries.flatMap((e) => (isGroup(e) && !closed.includes(e.id) ? [e.id, ...e.steps.map((s) => s.id)] : [e.id]));

/**
 * Where something new goes: after what is selected. Inside a group only if it is one of the user's own: a presentation
 * stays as it is.
 */
export function placeAfter(show: Show, id: string | null | undefined, groupsToo: boolean): Place {
  const end = { group: null, index: show.entries.length };
  if (!id) return end;
  for (const [i, e] of show.entries.entries()) {
    if (e.id === id) return isGroup(e) && !e.source && !groupsToo ? { group: e.id, index: e.steps.length } : { group: null, index: i + 1 };
    if (!isGroup(e)) continue;
    const at = e.steps.findIndex((s) => s.id === id);
    if (at >= 0) return e.source || groupsToo ? { group: null, index: i + 1 } : { group: e.id, index: at + 1 };
  }
  return end;
}

export function insert(show: Show, items: Entry[], place: Place): Show {
  if (place.group === null) return { ...show, entries: [...show.entries.slice(0, place.index), ...items, ...show.entries.slice(place.index)] };
  // A group inside a group is opened.
  const steps = items.flatMap((e) => (isGroup(e) ? e.steps : [e]));
  return { ...show, entries: show.entries.map((e) => (e.id === place.group && isGroup(e) ? { ...e, steps: [...e.steps.slice(0, place.index), ...steps, ...e.steps.slice(place.index)] } : e)) };
}

export function remove(show: Show, ids: readonly string[]): Show {
  const gone = new Set(ids);
  const entries: Entry[] = [];
  for (const e of show.entries) {
    if (gone.has(e.id)) continue;
    if (!isGroup(e)) entries.push(e);
    else {
      const steps = e.steps.filter((s) => !gone.has(s.id));
      // Taking the last step away takes the group too; a group born empty stays.
      if (steps.length || !e.steps.length) entries.push(steps.length === e.steps.length ? e : { ...e, steps });
    }
  }
  return { ...show, entries };
}

/** What stays selected after `ids` are removed: the one that follows, or the one before. */
export function neighbour(show: Show, ids: readonly string[], closed: readonly string[]): string | null {
  const after = remove(show, ids);
  const left = new Set(visibleIds(after, closed));
  const all = visibleIds(show, closed);
  const last = Math.max(...ids.map((id) => all.indexOf(id)));
  return all.slice(last + 1).find((id) => left.has(id)) ?? all.slice(0, Math.max(0, last)).reverse().find((id) => left.has(id)) ?? null;
}

/** Moves entries (in the order of the list) to a place of the list as it is before the move. */
export function move(show: Show, ids: readonly string[], place: Place): Show {
  const wanted = new Set(ids);
  if (place.group && wanted.has(place.group)) return show;
  const moved: Entry[] = [];
  for (const e of show.entries) {
    if (wanted.has(e.id)) moved.push(e);
    else if (isGroup(e)) moved.push(...e.steps.filter((s) => wanted.has(s.id)));
  }
  if (!moved.length) return show;
  const target = place.group === null ? show.entries : (findGroup(show, place.group)?.steps ?? []);
  const index = target.slice(0, place.index).filter((e) => !wanted.has(e.id)).length;
  // The group the steps leave may stay empty while it is also the place they go to.
  const without: Show = {
    ...show,
    entries: show.entries
      .filter((e) => !wanted.has(e.id))
      .map((e) => (isGroup(e) && e.steps.some((s) => wanted.has(s.id)) ? { ...e, steps: e.steps.filter((s) => !wanted.has(s.id)) } : e))
      .filter((e) => !isGroup(e) || e.steps.length > 0 || e.id === place.group || !(findGroup(show, e.id)?.steps.length ?? 0)),
  };
  // Groups that vanished before the place shift it.
  const shift = place.group === null ? show.entries.slice(0, place.index).filter((e) => !wanted.has(e.id) && !without.entries.some((x) => x.id === e.id)).length : 0;
  return insert(without, moved, { group: place.group, index: index - shift });
}

const copyStep = (s: Step, suffix = ""): Step => ({ ...structuredClone(s), id: uid(), name: s.name + suffix });

/** Copies right after the last of the selected ones. */
export function duplicate(show: Show, ids: readonly string[]): { show: Show; ids: string[] } {
  const made: string[] = [];
  const twin = <T extends Entry>(e: T): T => {
    const c = (isGroup(e) ? { ...e, id: uid(), steps: e.steps.map((s) => copyStep(s)) } : copyStep(e)) as T;
    made.push(c.id);
    return c;
  };
  const entries = show.entries.flatMap((e): Entry[] => {
    if (ids.includes(e.id)) return [e, twin(e)];
    if (isGroup(e) && e.steps.some((s) => ids.includes(s.id))) return [{ ...e, steps: e.steps.flatMap((s) => (ids.includes(s.id) ? [s, twin(s)] : [s])) }];
    return [e];
  });
  return { show: { ...show, entries }, ids: made };
}

/** Puts the selected steps in a new group, where the first of them was. */
export function group(show: Show, ids: readonly string[], name: string): { show: Show; id: string } | null {
  const steps = selectedSteps(show, ids);
  if (!steps.length) return null;
  const g = newGroup(name, steps);
  const first = show.entries.findIndex((e) => e.id === steps[0]!.id || (isGroup(e) && e.steps.some((s) => s.id === steps[0]!.id)));
  const marked: Show = { ...show, entries: [...show.entries.slice(0, first), g, ...show.entries.slice(first)] };
  const wanted = new Set(steps.map((s) => s.id));
  return {
    id: g.id,
    show: {
      ...marked,
      entries: marked.entries.flatMap((e): Entry[] => {
        if (e === g) return [g];
        if (!isGroup(e)) return wanted.has(e.id) ? [] : [e];
        const left = e.steps.filter((s) => !wanted.has(s.id));
        return left.length ? [left.length === e.steps.length ? e : { ...e, steps: left }] : [];
      }),
    },
  };
}

export const ungroup = (show: Show, id: string): Show => ({ ...show, entries: show.entries.flatMap((e): Entry[] => (e.id === id && isGroup(e) ? e.steps : [e])) });

export function patchSteps(show: Show, ids: readonly string[], fn: (s: Step) => Step): Show {
  const wanted = new Set(selectedSteps(show, ids).map((s) => s.id));
  if (!wanted.size) return show;
  const one = (s: Step) => (wanted.has(s.id) ? fn(s) : s);
  return { ...show, entries: show.entries.map((e) => (isGroup(e) ? (e.steps.some((s) => wanted.has(s.id)) ? { ...e, steps: e.steps.map(one) } : e) : one(e))) };
}

export const patchGroup = (show: Show, id: string, patch: Partial<Group>): Show => ({ ...show, entries: show.entries.map((e) => (e.id === id && isGroup(e) ? { ...e, ...patch } : e)) });

/** Steps that went only on the screen that is gone go on every screen. */
export function removeOutput(show: Show, id: string): Show {
  const fix = <S extends { outputs: string[] | null }>(s: S): S => {
    if (!s.outputs?.includes(id)) return s;
    const left = s.outputs.filter((x) => x !== id);
    return { ...s, outputs: left.length ? left : null };
  };
  return { ...show, outputs: show.outputs.filter((o) => o.id !== id), entries: show.entries.map((e) => (e.kind === "group" ? { ...e, steps: e.steps.map(fix) } : fix(e))) };
}

/** Files outside the show, as written in it: videos, live presentations, the originals of the slides. */
export const outsideFiles = (show: Show): { videos: string[]; originals: string[] } => {
  const videos = new Set<string>();
  const originals = new Set<string>();
  for (const { step } of flatten(show)) {
    if (step.video?.path) videos.add(step.video.path);
    if (step.live?.path) originals.add(step.live.path);
  }
  for (const e of show.entries) if (isGroup(e) && e.source?.path) originals.add(e.source.path);
  return { videos: [...videos], originals: [...originals] };
};

/** The same show with its outside files under other paths (it was saved in another folder). */
export function renameFiles(show: Show, to: ReadonlyMap<string, string>): Show {
  const at = (p: string) => to.get(p) ?? p;
  const one = (s: Step): Step => ({ ...s, ...(s.video ? { video: { ...s.video, path: at(s.video.path) } } : {}), ...(s.live ? { live: { ...s.live, path: at(s.live.path) } } : {}) });
  return { ...show, entries: show.entries.map((e) => (isGroup(e) ? { ...e, ...(e.source ? { source: { ...e.source, path: at(e.source.path) } } : {}), steps: e.steps.map(one) } : one(e))) };
}
