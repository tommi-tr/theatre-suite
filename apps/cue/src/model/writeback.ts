import { stringify } from "@theatre-suite/show-files/granvelo";
import type { Action, ActionTimes, AudioAction, Go, ItemRef } from "./gos";
import { numberGos } from "./gos";
import { usable, type Library } from "./sources";

/**
 * "Scrivi nei file": what was changed in Cue (levels, fades, times) carried into the Diaframma and Granvelo files it comes
 * from. Pure functions: what can be written (`fileChanges`), the new text of a file (`editSourceText`, everything Cue does
 * not know is kept), and the GOs once it is written (`withoutWritten`: the value is in the file now, Cue follows it again).
 */

export type ChangeField = "volume" | "audioFadeIn" | "audioFadeOut" | "lightFadeIn" | "lightFadeOut" | "lightDelay";

export interface FileChange {
  /** One per GO action and value. */
  key: string;
  goId: string;
  actionId: string;
  /** "14" */
  number: string;
  ref: ItemRef;
  field: ChangeField;
  /** The memory or the track. */
  item: string;
  /** The value in the file, and the one Cue uses. dB or seconds. */
  from: number;
  to: number;
  /** Changed since the first GO of the evening. */
  tonight: boolean;
  /** The other GOs that use the same item without a value of their own: they change too. */
  also: string[];
}

/** A change that has no place in the file of the other app: it stays in Cue. */
export interface CueOnly {
  key: string;
  number: string;
  item: string;
  why: "audioDelay" | "stopAll" | "noFadeOut";
}

/** The place in the file a change goes to: two changes of the same place exclude each other. */
export const placeOf = (c: Pick<FileChange, "ref" | "field">) => `${c.ref.sourceId}\u0000${c.ref.itemId}\u0000${c.field}`;

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round = (v: number, step: number) => Math.round(v / step) * step;
/** dB to a tenth, seconds to a hundredth (as the two apps show them). */
const tidy = (field: ChangeField, v: number) => Number((field === "volume" ? round(v, 0.1) : Math.max(0, round(v, 0.01))).toFixed(2));

/** The values an action overrides, with the one each has in the file. Null: the item is not there. */
function overrides(a: Action, library: Library): { field: ChangeField; from: number; to: number }[] {
  const out: { field: ChangeField; from: number; to: number }[] = [];
  const add = (field: ChangeField, from: number, to: number | undefined) => {
    if (num(to) && tidy(field, to) !== tidy(field, from)) out.push({ field, from: tidy(field, from), to: tidy(field, to) });
  };
  if (a.kind === "light") {
    const m = library.light(a.ref);
    if (!m) return out;
    add("lightFadeIn", m.times.fadeIn, a.times?.fadeIn ?? a.times?.fade);
    add("lightFadeOut", m.times.fadeOut, a.times?.fadeOut ?? a.times?.fade);
    add("lightDelay", m.times.delay, a.times?.delay);
  } else if (a.kind === "audio") {
    const track = library.track(a.ref);
    if (!track) return out;
    if (num(a.levelDb)) add("volume", track.volumeDb, track.volumeDb + a.levelDb);
    add("audioFadeIn", track.fadeInSec, a.times?.fade ?? a.times?.fadeIn);
  } else if (a.kind === "audioStop" && a.ref) {
    const track = library.track(a.ref);
    if (track?.exit === "fadeOut") add("audioFadeOut", track.exitSec, a.times?.fade);
  }
  return out;
}

const itemName = (a: Action, library: Library): string =>
  a.kind === "light" ? (library.light(a.ref)?.name ?? "") : (a.kind === "audio" || a.kind === "audioStop") && a.ref ? (library.track(a.ref)?.name ?? "") : "";

/** Every value Cue changes over the files of the show, in the order of the GOs. */
export function fileChanges(baseline: readonly Go[] | null, gos: readonly Go[], library: Library): { changes: FileChange[]; cueOnly: CueOnly[] } {
  const numbers = new Map(numberGos(gos).map((n) => [n.id, n.text]));
  const before = new Map((baseline ?? []).flatMap((g) => g.actions).map((a) => [a.id, a]));
  const changes: FileChange[] = [];
  const cueOnly: CueOnly[] = [];
  for (const g of gos)
    for (const a of g.actions) {
      if (a.kind !== "light" && a.kind !== "audio" && a.kind !== "audioStop") continue;
      const number = numbers.get(g.id) ?? "?";
      const item = itemName(a, library);
      if (a.ref && usable(library.source(a.ref.sourceId) ?? NO_SOURCE)) {
        const ref = a.ref;
        const old = before.get(a.id);
        const was = old ? new Map(overrides(old, library).map((o) => [o.field, o.to])) : null;
        for (const o of overrides(a, library)) {
          const place = placeOf({ ref, field: o.field });
          changes.push({ key: `${a.id}:${o.field}`, goId: g.id, actionId: a.id, number, ref, item, ...o, tonight: baseline !== null && was?.get(o.field) !== o.to, also: followers(place, a.id, gos, numbers, library) });
        }
      }
      const fade = a.kind === "audioStop" && num(a.times?.fade);
      if (a.kind === "audio" && (a.times?.delay ?? 0) > 0) cueOnly.push({ key: `${a.id}:delay`, number, item, why: "audioDelay" });
      else if (fade && !a.ref) cueOnly.push({ key: `${a.id}:stop`, number, item, why: "stopAll" });
      else if (fade && a.ref && library.track(a.ref) && library.track(a.ref)!.exit !== "fadeOut") cueOnly.push({ key: `${a.id}:stop`, number, item, why: "noFadeOut" });
    }
  return { changes, cueOnly };
}

const NO_SOURCE = { status: { state: "missing" as const } } as Parameters<typeof usable>[0];

const FIELDS: Record<"light" | "audio" | "audioStop", ChangeField[]> = { light: ["lightFadeIn", "lightFadeOut", "lightDelay"], audio: ["volume", "audioFadeIn"], audioStop: ["audioFadeOut"] };

function followers(place: string, actionId: string, gos: readonly Go[], numbers: ReadonlyMap<string, string>, library: Library): string[] {
  const out: string[] = [];
  for (const g of gos)
    for (const a of g.actions) {
      if (a.id === actionId || (a.kind !== "light" && a.kind !== "audio" && a.kind !== "audioStop") || !a.ref) continue;
      const ref = a.ref;
      const field = FIELDS[a.kind].find((f) => placeOf({ ref, field: f }) === place);
      if (field && !hasOwn(a, field) && !overrides(a, library).some((o) => o.field === field)) out.push(numbers.get(g.id) ?? "?");
    }
  return [...new Set(out)];
}

/** The action says this value itself (even if it is the same as in the file). */
function hasOwn(a: Action, field: ChangeField): boolean {
  const times = (a as { times?: ActionTimes }).times;
  switch (field) {
    case "volume":
      return num((a as AudioAction).levelDb);
    case "audioFadeIn":
      return num(times?.fade) || num(times?.fadeIn);
    case "audioFadeOut":
      return num(times?.fade);
    case "lightFadeIn":
      return num(times?.fadeIn) || num(times?.fade);
    case "lightFadeOut":
      return num(times?.fadeOut) || num(times?.fade);
    case "lightDelay":
      return num(times?.delay);
  }
}

/** Ticks a change; the others for the same place are unticked (a track has one volume). */
export function toggleChange(ticked: ReadonlySet<string>, change: FileChange, all: readonly FileChange[], on: boolean): Set<string> {
  const next = new Set(ticked);
  if (on) for (const c of all) if (placeOf(c) === placeOf(change)) next.delete(c.key);
  if (on) next.add(change.key);
  else next.delete(change.key);
  return next;
}

/** The first choice: what was changed tonight (or everything, outside a show); for the same place, the last GO wins. */
export function suggested(changes: readonly FileChange[]): Set<string> {
  const some = changes.some((c) => c.tonight);
  const byPlace = new Map<string, string>();
  for (const c of changes) if (c.tonight || !some) byPlace.set(placeOf(c), c.key);
  return new Set(byPlace.values());
}

/**
 * The text of a `.granvelo` or `.diaframma` with the changes in it. The file is edited as it is: order and unknown fields
 * stay. Throws when an item is not there.
 */
export function editSourceText(app: "granvelo" | "diaframma", text: string, changes: readonly FileChange[]): string {
  const bom = text.startsWith("\ufeff");
  const raw = JSON.parse(bom ? text.slice(1) : text) as { [k: string]: unknown };
  const list = (app === "granvelo" ? raw.memories : raw.tracks) as { [k: string]: unknown }[] | undefined;
  for (const c of changes) {
    const item = Array.isArray(list) ? list.find((x) => x?.id === c.ref.itemId) : undefined;
    if (!item) throw new Error(`missing item: ${c.item}`);
    const transition = () => {
      const t = item.transition;
      if (!t || typeof t !== "object") throw new Error(`no transition: ${c.item}`);
      return t as { [k: string]: unknown };
    };
    switch (c.field) {
      case "volume":
        item.volumeDb = c.to;
        break;
      case "audioFadeIn":
        item.entry = c.to > 0 ? "fadeIn" : null;
        item.entrySec = c.to > 0 ? c.to : null;
        break;
      case "audioFadeOut":
        item.exitSec = c.to;
        break;
      case "lightFadeIn":
        transition().fadeIn = c.to;
        break;
      case "lightFadeOut":
        transition().fadeOut = c.to;
        break;
      case "lightDelay":
        transition().delay = c.to;
        break;
    }
  }
  return `${layOut(app, raw)}${/\r?\n$/.test(text) ? "\n" : ""}`;
}

/** JSON laid out as the app itself does. */
const layOut = (app: "granvelo" | "diaframma", value: unknown) => (app === "granvelo" ? stringify(value) : JSON.stringify(value, null, 2));

/** A copy for the versions folder of the file, as the two apps write them (they ignore the two fields). */
export const versionText = (app: "granvelo" | "diaframma", text: string, note: string): string =>
  `${layOut(app, { ...(JSON.parse(text.replace(/^\ufeff/, "")) as object), versionKind: "auto", versionNote: note })}\n`;

const strip = (times: ActionTimes | undefined, keys: (keyof ActionTimes)[], keep: Partial<ActionTimes> = {}): ActionTimes | undefined => {
  if (!times) return times;
  const next: ActionTimes = { ...times };
  for (const k of keys) delete next[k];
  Object.assign(next, keep);
  return Object.values(next).some((v) => v !== undefined) ? next : undefined;
};

/**
 * The GOs after the changes are in the files: the written values are no longer Cue's own. The other GOs with a level of
 * their own on a track whose volume changed keep sounding the same.
 */
export function withoutWritten(gos: readonly Go[], written: readonly FileChange[]): Go[] {
  const by = new Map<string, Set<ChangeField>>();
  for (const c of written) by.set(c.actionId, (by.get(c.actionId) ?? new Set()).add(c.field));
  const volumes = new Map(written.filter((c) => c.field === "volume").map((c) => [placeOf(c), c]));
  return gos.map((g) => {
    let touched = false;
    const actions = g.actions.map((a): Action => {
      const fields = by.get(a.id);
      let next = a;
      if (a.kind === "light" && fields) {
        let times = a.times;
        // One time for both fades: only the written one goes back to the file.
        if (num(times?.fade)) times = { ...times, fadeIn: times.fadeIn ?? times.fade, fadeOut: times.fadeOut ?? times.fade, fade: undefined };
        const keys = (["lightFadeIn", "lightFadeOut", "lightDelay"] as const).filter((f) => fields.has(f)).map((f) => (f === "lightFadeIn" ? "fadeIn" : f === "lightFadeOut" ? "fadeOut" : "delay"));
        next = { ...a, times: strip(times, [...keys, ...(times && times.fade === undefined ? (["fade"] as const) : [])]) };
      } else if (a.kind === "audioStop" && fields?.has("audioFadeOut")) next = { ...a, times: strip(a.times, ["fade"]) };
      else if (a.kind === "audio") {
        if (fields?.has("audioFadeIn")) next = { ...a, times: strip(a.times, ["fade", "fadeIn"]) };
        const volume = volumes.get(placeOf({ ref: a.ref, field: "volume" }));
        if (fields?.has("volume")) next = { ...(next as AudioAction), levelDb: undefined };
        else if (volume && num(a.levelDb)) next = { ...(next as AudioAction), levelDb: Number((a.levelDb - (volume.to - volume.from)).toFixed(2)) || undefined };
      }
      if (next !== a) touched = true;
      return next === a ? a : (JSON.parse(JSON.stringify(next)) as Action);
    });
    return touched ? { ...g, actions } : g;
  });
}
