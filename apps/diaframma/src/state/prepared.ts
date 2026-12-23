import { create } from "zustand";
import { basename, uid } from "@theatre-suite/core";
import { newDeckParams, onAir, type DeckParams, type LiveDeck } from "../lib/decks";
import { useDoc } from "./doc";
import { usePlayerDecks, type Slot } from "./decks";
import { MAX_PREPARED, useSettings, type PreparedSource } from "./settings";

/**
 * The audio files opened in Diaframma itself, in Rehearsal mode: several at once, each with its own output, volume, speed
 * and equalizer. The list lives in the settings (it is there again tomorrow); each source holds one deck of the engine.
 */
interface PreparedStore {
  /** Source id → deck. */
  deck: Record<string, number>;
  failed: Record<string, boolean>;
}
export const usePrepared = create<PreparedStore>(() => ({ deck: {}, failed: {} }));

export const preparedList = () => useSettings.getState().settings.prepared;
const write = (prepared: PreparedSource[]) => useSettings.getState().update({ prepared });
const find = (id: string) => preparedList().find((x) => x.id === id) ?? null;

/** Id of a prepared source among the sources of Rehearsal mode. */
export const sourceId = (id: string) => `file:${id}`;
export const preparedId = (source: string) => (source.startsWith("file:") ? source.slice(5) : null);

/** The level of the source goes in the volume of its deck. */
function deckParams(p: PreparedSource): DeckParams {
  return { ...p.params, side: "thru", volumeDb: p.level <= 0.001 ? -60 : Math.max(-60, 20 * Math.log10(p.level)) };
}

export function liveOf(id: string): LiveDeck | null {
  const i = usePrepared.getState().deck[id];
  return i === undefined ? null : usePlayerDecks.getState().live.decks[i] ?? null;
}

function loadOne(p: PreparedSource): void {
  const used = new Set(Object.values(usePrepared.getState().deck));
  const free = Array.from({ length: MAX_PREPARED }, (_, i) => i).find((i) => !used.has(i));
  if (free === undefined) return;
  usePrepared.setState((s) => ({ deck: { ...s.deck, [p.id]: free }, failed: { ...s.failed, [p.id]: false } }));
  useDoc.getState().ensureInfo(p.path);
  const slot: Omit<Slot, "loading"> = { path: p.path, name: basename(p.path), trackId: null, params: deckParams(p), cue: 0, out: null, envelope: [], points: [], loop: null };
  usePlayerDecks
    .getState()
    .load(free, slot)
    .catch((e) => {
      console.error(e);
      release(p.id);
      usePrepared.setState((s) => ({ failed: { ...s.failed, [p.id]: true } }));
    });
}

function release(id: string) {
  usePrepared.setState((s) => {
    const deck = { ...s.deck };
    delete deck[id];
    return { deck };
  });
}

let started = false;
/** Puts the saved sources back on their decks. The first time Rehearsal mode (or the phone) needs them. */
export function startPrepared(): void {
  if (started) return;
  started = true;
  preparedList().forEach(loadOne);
  // The loop covers the whole file: its length is known only once it is loaded.
  const asked = new Set<string>();
  usePlayerDecks.subscribe((s) => {
    for (const p of preparedList()) {
      const i = usePrepared.getState().deck[p.id];
      const d = i === undefined ? undefined : s.live.decks[i];
      if (!d?.path || d.duration <= 0) continue;
      const key = `${p.id}/${i}/${p.loop}`;
      if (p.loop === !!d.loop) asked.delete(key);
      else if (!asked.has(key)) {
        asked.add(key);
        s.send({ op: "loop", deck: i, points: p.loop ? [0, d.duration] : null });
      }
    }
  });
}

/** Adds files; returns how many did not fit. */
export function addPrepared(paths: string[], output: string | null = null): number {
  startPrepared();
  const list = preparedList();
  const room = Math.max(0, MAX_PREPARED - list.length);
  const added = paths.slice(0, room).map((path): PreparedSource => ({ id: uid(), path, group: true, loop: false, level: 1, params: { ...newDeckParams(), output } }));
  write([...list, ...added]);
  added.forEach(loadOne);
  return paths.length - added.length;
}

export function removePrepared(id: string): void {
  const i = usePrepared.getState().deck[id];
  if (i !== undefined) usePlayerDecks.getState().unload(i);
  release(id);
  write(preparedList().filter((x) => x.id !== id));
}

/** Tries again a file that could not be read (for example after plugging the USB stick back in). */
export function retryPrepared(id: string): void {
  const p = find(id);
  if (p && usePrepared.getState().deck[id] === undefined) loadOne(p);
}

export function patchPrepared(id: string, patch: Partial<Omit<PreparedSource, "id" | "path" | "params">>, params?: Partial<DeckParams>): void {
  write(preparedList().map((x) => (x.id === id ? { ...x, ...patch, params: { ...x.params, ...params } } : x)));
  const p = find(id);
  const i = usePrepared.getState().deck[id];
  if (p && i !== undefined && (params || patch.level !== undefined)) usePlayerDecks.getState().setParams(i, deckParams(p));
}

export function togglePrepared(id: string): void {
  const i = usePrepared.getState().deck[id];
  if (i === undefined) return retryPrepared(id);
  const d = usePlayerDecks.getState().live.decks[i];
  usePlayerDecks.getState().send({ op: d?.playing ? "pause" : "play", decks: [i] });
}

export function seekPrepared(id: string, sec: number): void {
  const i = usePrepared.getState().deck[id];
  if (i !== undefined) usePlayerDecks.getState().send({ op: "seek", deck: i, sec });
}

const decksOf = (ids: string[]) => ids.flatMap((id) => usePrepared.getState().deck[id] ?? []);

/** All in the same instant. */
export const playPrepared = (ids: string[]) => usePlayerDecks.getState().send({ op: "play", decks: decksOf(ids) });
export const pausePrepared = (ids: string[]) => usePlayerDecks.getState().send({ op: "pause", decks: decksOf(ids) });
export const rewindPrepared = (ids: string[]) => usePlayerDecks.getState().send({ op: "stop", decks: decksOf(ids) });

export const preparedPlaying = () => preparedList().filter((p) => onAir(liveOf(p.id) ?? undefined));

