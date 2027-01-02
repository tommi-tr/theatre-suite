import { uid } from "@theatre-suite/core";
import { COLOR_FUNCTIONS } from "./fixtureTypes";
import { captureState, stateValues } from "./memories";
import { addMemory } from "./ops";
import { applyMasters, fixtureFactors, readValues, intensityIndexes, patchValues, parseHex, rgbToHex, setColor, valuesOf, visibleLight, type Rgb } from "./universe";
import { DMX_MAX, UNIVERSE_SIZE, type Fixture, type FixtureValues, type GranveloDoc, type Group, type Id, type Memory, type MemoryBinding, type ColourLevels, type SavedColour } from "./types";

/**
 * The pure part of the virtual desk (Banco, and Show in the next phase): the values "on the faders", what they make
 * go out, how they compare with a memory, groups, memory edits and the colour picker. No React, no stores.
 *
 * The values of the faders are `FixtureValues` (per light id, one 0–255 value per channel position), as in a memory
 * bound to the lights: they follow a light when its address changes, and are reconciled when the patch changes.
 */

const clamp = (v: number) => (Number.isFinite(v) ? Math.min(DMX_MAX, Math.max(0, Math.floor(v + 0.5))) : 0);

/** The lights in the order of their numbers: the cards of the desk, and "next light" on the controller. */
export const byNumber = (fixtures: readonly Fixture[]): Fixture[] => [...fixtures].sort((a, b) => a.number - b.number);

/** Every light at zero. */
export function emptyValues(doc: Pick<GranveloDoc, "fixtures">): FixtureValues {
  const out: FixtureValues = {};
  for (const f of doc.fixtures) out[f.id] = f.channels.map(() => 0);
  return out;
}

/**
 * The values kept for the lights that are still there, with the right number of channels (new channels at 0, lights that
 * are gone dropped). Returns `values` itself when nothing needs to change.
 */
export function reconcileValues(doc: Pick<GranveloDoc, "fixtures">, values: FixtureValues): FixtureValues {
  let same = Object.keys(values).length === doc.fixtures.length;
  const out: FixtureValues = {};
  for (const f of doc.fixtures) {
    const v = values[f.id];
    if (!v || v.length !== f.channels.length) same = false;
    out[f.id] = valuesOf(f, values);
  }
  return same ? values : out;
}

/** A copy of the values with one channel changed (the other lights keep their arrays: cheap, and `===` still works). */
export function withChannel(values: FixtureValues, f: Pick<Fixture, "id" | "channels">, index: number, value: number): FixtureValues {
  if (index < 0 || index >= f.channels.length) return values;
  const row = valuesOf(f as Fixture, values);
  const v = clamp(value);
  if (row[index] === v && values[f.id]?.length === row.length) return values;
  row[index] = v;
  return { ...values, [f.id]: row };
}

/**
 * The channel of `other` that matches channel `index` of `f` (lights selected together move together): the same
 * function, counted in order (the 2nd "red" of `f` → the 2nd "red" of `other`); for "other" channels also the same label.
 * -1 when `other` has no such channel.
 */
export function matchingChannel(f: Pick<Fixture, "channels">, index: number, other: Pick<Fixture, "channels">): number {
  const ch = f.channels[index];
  if (!ch) return -1;
  const same = (c: Fixture["channels"][number]) => c.function === ch.function && (ch.function !== "other" || (c.label ?? "") === (ch.label ?? ""));
  let k = 0;
  for (let i = 0; i < index; i++) if (same(f.channels[i])) k++;
  for (let i = 0; i < other.channels.length; i++) if (same(other.channels[i]) && k-- === 0) return i;
  return -1;
}

/** Sets channel `index` of `f` and the matching channel of every light in `others` (see `matchingChannel`) to `value`. */
export function withLinkedChannel(values: FixtureValues, f: Pick<Fixture, "id" | "channels">, index: number, value: number, others: readonly Pick<Fixture, "id" | "channels">[]): FixtureValues {
  let out = withChannel(values, f, index, value);
  for (const o of others) {
    if (o.id === f.id) continue;
    const j = matchingChannel(f, index, o);
    if (j >= 0) out = withChannel(out, o, j, value);
  }
  return out;
}

/**
 * Copy: the lights that can take the values of `from`. All of it (`indexes` null) goes only to an equal light: same type
 * and the same channels, in whatever order. Single faders go to any light that has them all.
 */
export function copyTargets(doc: Pick<GranveloDoc, "fixtures">, from: Id, indexes: readonly number[] | null): Set<Id> {
  const src = doc.fixtures.find((f) => f.id === from);
  if (!src) return new Set();
  const want = indexes ?? src.channels.map((_, i) => i);
  if (!want.length) return new Set();
  const takes = (f: Fixture) => (indexes !== null || (f.typeId === src.typeId && f.channels.length === src.channels.length)) && want.every((i) => matchingChannel(src, i, f) >= 0);
  return new Set(doc.fixtures.filter((f) => f.id !== from && !f.unused && takes(f)).map((f) => f.id));
}

/** The values with those channels of `from` (null = all) copied on `to`, function by function; unchanged if `to` cannot take them. */
export function copyValues(doc: Pick<GranveloDoc, "fixtures">, values: FixtureValues, from: Id, indexes: readonly number[] | null, to: Id): FixtureValues {
  if (!copyTargets(doc, from, indexes).has(to)) return values;
  const src = doc.fixtures.find((f) => f.id === from)!;
  const dst = doc.fixtures.find((f) => f.id === to)!;
  const row = valuesOf(src, values);
  return (indexes ?? row.map((_, i) => i)).reduce((out, i) => withChannel(out, dst, matchingChannel(src, i, dst), row[i]), values);
}

/** What goes out while one light is tried from Addresses: everything as it was, except the channels of that light. */
export function trialUniverse(before: ArrayLike<number>, f: Pick<Fixture, "address" | "channels">, row: readonly number[]): Uint8Array {
  const out = Uint8Array.from({ length: UNIVERSE_SIZE }, (_, i) => clamp(before[i] ?? 0));
  if (f.address !== null) f.channels.forEach((_, i) => f.address! + i <= UNIVERSE_SIZE && (out[f.address! + i - 1] = clamp(row[i] ?? 0)));
  return out;
}

/** The 512 values for the lights: patch → groups. **The Grand Master is not applied** (the engine does it, see output.ts). */
export function deskUniverse(doc: Pick<GranveloDoc, "fixtures" | "groups">, values: FixtureValues): Uint8Array {
  return applyMasters(doc, patchValues(doc, values), { grandMaster: DMX_MAX });
}

/** What the lights really make, to draw on the screen: like `deskUniverse` with the Grand Master (0–255) applied. */
export function shownUniverse(doc: Pick<GranveloDoc, "fixtures" | "groups">, values: FixtureValues, grandMaster: number): Uint8Array {
  return applyMasters(doc, patchValues(doc, values), { grandMaster });
}

/**
 * Where the faders are during a transition: what the engine is sending (`under`, 512 values before the output master)
 * read back on each light. `target` = the values the transition is going to: a fader moved meanwhile (`values` differs
 * from it) stays where the hand put it, and so does a light that sends nothing or that a group keeps dark.
 */
export function fadingValues(doc: Pick<GranveloDoc, "fixtures" | "groups">, values: FixtureValues, target: FixtureValues, under: ArrayLike<number>): FixtureValues {
  const now = readValues(doc, under);
  const factors = fixtureFactors(doc);
  const out: FixtureValues = { ...values };
  for (const f of doc.fixtures) {
    if (f.unused || f.address === null) continue;
    const row = valuesOf(f, values);
    const to = valuesOf(f, target);
    const k = factors.get(f.id) ?? 1;
    const dims = new Set(intensityIndexes(f));
    out[f.id] = row.map((v, i) => {
      if (v !== to[i] || f.address! + i > 512) return v;
      if (!dims.has(i)) return now[f.id][i];
      return k > 0 ? clamp(now[f.id][i] / k) : v;
    });
  }
  return out;
}

/** The same while a button of the controller holds a look: it goes out as it is, groups do not dim it. */
export function heldUniverse(doc: Pick<GranveloDoc, "fixtures">, look: FixtureValues, grandMaster: number): Uint8Array {
  return applyMasters({ fixtures: doc.fixtures, groups: [] }, patchValues(doc, look), { grandMaster });
}

/**
 * Do the faders differ from a memory? Only what a memory can hold counts: lights not used in this production are
 * ignored, and in a memory bound to addresses so are lights without an address (they send nothing, the memory cannot
 * remember them).
 */
export function valuesDiffer(doc: Pick<GranveloDoc, "fixtures">, values: FixtureValues, memory: Pick<Memory, "state">): boolean {
  const saved = stateValues(doc, memory.state);
  for (const f of doc.fixtures) {
    if (f.unused) continue;
    if (memory.state.binding === "address" && f.address === null) continue;
    const a = valuesOf(f, values);
    const b = valuesOf(f, saved);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
  }
  return false;
}

/** Is the code next to the faders another one than the memory's? */
export const codeDiffers = (code: string, memory: Pick<Memory, "code">): boolean => code.trim() !== (memory.code ?? "").trim();

/** The values of a memory, as the faders show them. */
export const memoryValues = (doc: Pick<GranveloDoc, "fixtures">, memory: Pick<Memory, "state">): FixtureValues => stateValues(doc, memory.state);

/* ------------------------------------------------------------------ */
/* One intensity per light (the "compact" density)                      */
/* ------------------------------------------------------------------ */

/** Level of the light (0–255): the highest of its intensity channels. */
export function intensityOf(f: Pick<Fixture, "channels">, row: readonly number[]): number {
  return intensityIndexes(f).reduce((m, i) => Math.max(m, row[i] ?? 0), 0);
}

/**
 * Sets the level of a light: every `dimmer` channel to `level`; a light without a dimmer scales its colours together,
 * keeping the colour (all colours at `level` = white when they were all at zero).
 */
export function withIntensity(f: Pick<Fixture, "channels">, row: readonly number[], level: number): number[] {
  const idx = intensityIndexes(f);
  const lv = clamp(level);
  const out = f.channels.map((_, i) => clamp(row[i] ?? 0));
  if (idx.length === 0) return out;
  if (f.channels.some((c) => c.function === "dimmer")) {
    for (const i of idx) out[i] = lv;
    return out;
  }
  const peak = Math.max(...idx.map((i) => out[i]));
  for (const i of idx) out[i] = peak === 0 ? lv : clamp((out[i] * lv) / peak);
  return out;
}

/* ------------------------------------------------------------------ */
/* Colour picker                                                        */
/* ------------------------------------------------------------------ */

/** Does the light have red, green and blue (so the colour picker can set its colour)? */
export const hasColorPicker = (f: Pick<Fixture, "channels" | "unused">): boolean =>
  !f.unused && ["red", "green", "blue"].every((fn) => f.channels.some((c) => c.function === fn));

/** The colour of a light as the picker shows it (`#RRGGBB`, at full brightness), from its values. */
export function pickerColor(f: Pick<Fixture, "channels" | "typeId">, row: readonly number[]): string {
  const colourOnly = f.channels.map((c, i) => (COLOR_FUNCTIONS.includes(c.function) ? (row[i] ?? 0) : 0));
  const dim = f.channels.map((c, i) => (c.function === "dimmer" ? DMX_MAX : COLOR_FUNCTIONS.includes(c.function) ? colourOnly[i] : (row[i] ?? 0)));
  const v = visibleLight(f, dim);
  return v.hue ?? "#FFFFFF";
}

/** Sets the colour on every light with a colour picker among `ids`; the others are not touched. */
export function applyColor(doc: Pick<GranveloDoc, "fixtures">, values: FixtureValues, ids: readonly Id[], hex: string): FixtureValues {
  const rgb = parseHex(hex);
  if (!rgb) return values;
  const want = new Set(ids);
  let out = values;
  for (const f of doc.fixtures) {
    if (!want.has(f.id) || !hasColorPicker(f)) continue;
    const row = setColor(f, valuesOf(f, out), rgb as Rgb);
    out = { ...out, [f.id]: row };
  }
  return out;
}

/** The level of each colour channel of a light. */
export function colourLevels(f: Pick<Fixture, "channels">, row: readonly number[]): ColourLevels {
  const out: ColourLevels = {};
  f.channels.forEach((c, i) => {
    if (COLOR_FUNCTIONS.includes(c.function)) out[c.function as keyof ColourLevels] ??= row[i] ?? 0;
  });
  return out;
}

export const sameLevels = (a: ColourLevels, b: ColourLevels): boolean => Object.keys({ ...a, ...b }).every((k) => a[k as keyof ColourLevels] === b[k as keyof ColourLevels]);

/** Keeps the colour a light has now in the palette of the show; null when it is there already, or every colour is at zero. */
export function saveColour(doc: GranveloDoc, f: Pick<Fixture, "channels" | "typeId">, row: readonly number[]): GranveloDoc | null {
  const levels = colourLevels(f, row);
  if (!Object.values(levels).some(Boolean) || doc.colours?.some((c) => sameLevels(c.levels, levels))) return null;
  return { ...doc, colours: [...(doc.colours ?? []), { id: uid(), hex: pickerColor(f, row), levels }] };
}

export function removeColour(doc: GranveloDoc, id: Id): GranveloDoc {
  const { colours = [], ...rest } = doc;
  const left = colours.filter((c) => c.id !== id);
  return left.length ? { ...rest, colours: left } : rest;
}

/** A saved colour on lights: exactly as it was on the ones with the same colour channels, as near as they can on the others. */
export function applySavedColour(doc: Pick<GranveloDoc, "fixtures">, values: FixtureValues, ids: readonly Id[], c: SavedColour): FixtureValues {
  let out = values;
  const keys = Object.keys(c.levels).sort().join();
  const { red = 0, green = 0, blue = 0 } = c.levels;
  const rgb = keys === "blue,green,red" ? { r: red, g: green, b: blue } : parseHex(c.hex);
  for (const f of doc.fixtures) {
    if (!ids.includes(f.id) || !hasColorPicker(f)) continue;
    const row = valuesOf(f, out);
    const same = Object.keys(colourLevels(f, row)).sort().join() === keys;
    const next = same ? row.map((v, i) => c.levels[f.channels[i].function as keyof ColourLevels] ?? v) : rgb ? setColor(f, row, rgb) : row;
    out = { ...out, [f.id]: next };
  }
  return out;
}

export { rgbToHex };

/* ------------------------------------------------------------------ */
/* Groups                                                               */
/* ------------------------------------------------------------------ */

export function addGroup(doc: GranveloDoc, name: string, fixtureIds: readonly Id[]): { doc: GranveloDoc; id: Id } {
  const known = new Set(doc.fixtures.map((f) => f.id));
  const group: Group = { id: uid(), name: name.trim(), fixtureIds: [...new Set(fixtureIds)].filter((id) => known.has(id)), level: DMX_MAX };
  return { doc: { ...doc, groups: [...doc.groups, group] }, id: group.id };
}

export function renameGroup(doc: GranveloDoc, id: Id, name: string): GranveloDoc {
  return { ...doc, groups: doc.groups.map((g) => (g.id === id ? { ...g, name: name.trim() } : g)) };
}

/** Puts lights into a group or takes them out (`on`), keeping the order of the lights in the show. */
export function setGroupLights(doc: GranveloDoc, id: Id, fixtureIds: readonly Id[], on: boolean): GranveloDoc {
  const g = doc.groups.find((x) => x.id === id);
  if (!g) return doc;
  const change = new Set(fixtureIds);
  const now = new Set(g.fixtureIds);
  for (const f of change) {
    if (on) now.add(f);
    else now.delete(f);
  }
  const next = doc.fixtures.map((f) => f.id).filter((f) => now.has(f));
  if (next.length === g.fixtureIds.length && next.every((f, i) => f === g.fixtureIds[i])) return doc;
  return { ...doc, groups: doc.groups.map((x) => (x.id === id ? { ...x, fixtureIds: next } : x)) };
}

export function removeGroup(doc: GranveloDoc, id: Id): GranveloDoc {
  return { ...doc, groups: doc.groups.filter((g) => g.id !== id) };
}

export function setGroupLevel(doc: GranveloDoc, id: Id, level: number): GranveloDoc {
  const v = clamp(level);
  const g = doc.groups.find((x) => x.id === id);
  if (!g || g.level === v) return doc;
  return { ...doc, groups: doc.groups.map((x) => (x.id === id ? { ...x, level: v } : x)) };
}

/* ------------------------------------------------------------------ */
/* Memories                                                             */
/* ------------------------------------------------------------------ */

/** Is `n` a number a memory can have (positive integer) and free (other than `exceptId`)? */
export function memoryNumberFree(doc: Pick<GranveloDoc, "memories">, n: number, exceptId?: Id): boolean {
  return Number.isInteger(n) && n > 0 && !doc.memories.some((m) => m.number === n && m.id !== exceptId);
}

export function renameMemory(doc: GranveloDoc, id: Id, label: string): GranveloDoc {
  return { ...doc, memories: doc.memories.map((m) => (m.id === id ? { ...m, label: label.trim() } : m)) };
}

/** Changes the number of a memory; null if the number is not a free positive integer. */
export function setMemoryNumber(doc: GranveloDoc, id: Id, number: number): GranveloDoc | null {
  if (!memoryNumberFree(doc, number, id)) return null;
  return { ...doc, memories: doc.memories.map((m) => (m.id === id ? { ...m, number } : m)) };
}

/** The memory with this code, or without one when nothing is written. */
export function withCode<M extends Pick<Memory, "code">>(m: M, code: string): M {
  const { code: _was, ...rest } = m;
  return (code.trim() ? { ...rest, code } : rest) as M;
}

export const saveMemoryCode = (doc: GranveloDoc, id: Id, code: string): GranveloDoc => ({ ...doc, memories: doc.memories.map((m) => (m.id === id ? withCode(m, code) : m)) });

/** "Salva": the faders and the code become the state of the memory (scenery placements, label and transition stay as they are). */
export function saveMemoryValues(doc: GranveloDoc, id: Id, values: FixtureValues, code = doc.memories.find((m) => m.id === id)?.code ?? ""): GranveloDoc {
  return {
    ...doc,
    memories: doc.memories.map((m) => (m.id === id ? { ...withCode(m, code), state: captureState(doc, values, doc.settings.memoryBinding as MemoryBinding, m.state) } : m)),
  };
}

/** "Salva come nuova": a new memory at the end of the sequence, with the document's default crossfade. Null if the number is taken. */
export function saveNewMemory(doc: GranveloDoc, values: FixtureValues, number: number, label: string, scenery: Memory["scenery"] = [], code = ""): { doc: GranveloDoc; id: Id } | null {
  if (!memoryNumberFree(doc, number)) return null;
  const t = Math.max(0, doc.settings.defaultCrossfade);
  const memory: Memory = {
    id: uid(),
    number,
    label: label.trim(),
    note: "",
    state: captureState(doc, values, doc.settings.memoryBinding),
    scenery,
    transition: { fadeIn: t, fadeOut: t, delay: 0, autoFollow: false, moveInDark: false },
  };
  return { doc: addMemory(doc, withCode(memory, code)), id: memory.id };
}
