import { create } from "zustand";
import { codeFx } from "@theatre-suite/show-files/granvelo/dynamic";
import { History } from "@theatre-suite/core";
import { applyColor, codeDiffers, copyTargets, copyValues, deskUniverse, emptyValues, memoryValues, reconcileValues, saveMemoryValues, saveNewMemory, valuesDiffer, withChannel, withIntensity, withLinkedChannel } from "../model/desk";
import { fadePayload, intensityMask } from "../model/enginePayload";
import { aimTied, headChannels, headMoved, isHead, type Ties } from "../model/heads";
import { dimmedUniverse } from "../model/looks";
import { headsPosed, saveTies, tiesDiffer } from "../model/points";
import { patchValues, valuesOf } from "../model/universe";
import { DMX_MAX, type FixtureValues, type GranveloDoc, type Id } from "../model/types";
import { useDoc } from "./doc";
import { sendFade, useOutput } from "./output";

/**
 * The live desk: the values "on the faders" of every light, the memory on stage, Blind and the Grand Master. Banco uses
 * it now; Show will show the same desk (Esteso / Compatto / Mini) from this same store.
 *
 * - **Values** are per light id and channel position (`FixtureValues`), not saved in the document: only "Salva" writes
 *   them into a memory (through `useDoc.change`). When the patch changes they are kept by light id (`reconcile`).
 * - **Output**: every change goes through `useOutput.setUniverse` (`deskUniverse`: patch → **groups applied here**),
 *   or, during a running transition, through a `fadeTo` that ends with it (see `push`).
 *   The **Grand Master** is applied by the engine (`setGrandMaster` + intensity mask), never here — not twice.
 *   Nothing is sent before `activate()` (Banco calls it when it opens), nor while Blind is on.
 * - **Modified**: the faders differ from the memory on stage (`valuesDiffer`). A plain desk (no memory) is never "modified".
 * - **Blind**: edits the values of another memory (`blind`) without touching the output nor the live values.
 * - **Points**: `ties` says which moving heads are tied to a point of the stage (as in a memory). A head moved by hand is
 *   untied (`loose` remembers from what, for the interface); when a point moves, the tied heads follow it here too.
 * - **Code**: the lines of a dynamic memory (`light(1-4) = fire()`), next to the values and with the same life (saved with
 *   them, in the history, in Blind). They go out with every `push`; the engine plays them over the faders.
 * - **Override**: a look that lasts while a button of the controller is held (one light alone, a group): it goes out in
 *   place of the faders, which do not change. GO, a memory, Blind end it.
 * - **Undo / redo**: the desk has its own small history of snapshots (values + memory on stage + blind values), with
 *   moves of the same fader coalesced in one step. It is cleared when a show is loaded and when Blind starts or ends.
 *   `undo()` / `redo()` act on it first; when it is empty they fall through to the document's history (so in Banco
 *   Ctrl Z also takes back a rename or a group). The two histories are not interleaved: a "Salva" is not a desk step.
 */

interface Snapshot {
  values: FixtureValues;
  liveMemoryId: Id | null;
  blindValues: FixtureValues | null;
  ties: Ties;
  loose: Ties;
  blindTies: Ties | null;
  code: string;
  blindCode: string;
}

/** What goes out in place of the faders. */
export type Override = (doc: GranveloDoc, values: FixtureValues) => FixtureValues;

export interface BlindState {
  memoryId: Id;
  values: FixtureValues;
  modified: boolean;
  ties: Ties;
  loose: Ties;
  code: string;
}

interface DeskStore {
  /** The desk owns the output (set by `activate`). */
  active: boolean;
  values: FixtureValues;
  /** The values the last transition goes to: while it runs, the faders on the screen move towards them (`fadingValues`). */
  fadeTarget: FixtureValues | null;
  liveMemoryId: Id | null;
  /** The faders differ from the memory on stage (not saved). */
  modified: boolean;
  /** Grand Master 0–255 (session state, starts at 100 %). */
  grandMaster: number;
  blind: BlindState | null;
  /** Heads tied to a point of the stage (fixture → point), and the ones untied by moving them by hand. */
  ties: Ties;
  loose: Ties;
  /** What moves by itself, over the faders ("" = nothing). */
  code: string;
  override: Override | null;
  /** Memory selected in the list (the one Blind would edit); not necessarily on stage. */
  cursorId: Id | null;
  canUndo: boolean;
  canRedo: boolean;
  activate: () => void;
  /**
   * Moves one channel of a light (on the live faders, or on the memory being edited in Blind). `linked`: the other
   * lights selected with it, whose same channel takes the same value (red of one → red of all).
   */
  setChannel: (fixtureId: Id, index: number, value: number, linked?: readonly Id[]) => void;
  /** Sets the level of a light with one fader ("compact" density); `linked` lights take the same level. */
  setIntensity: (fixtureId: Id, level: number, linked?: readonly Id[]) => void;
  /** The colour picker: sets R, G, B (W, A) of the colour lights among `ids`. */
  setColor: (ids: readonly Id[], hex: string) => void;
  /** Any other change of the faders (the controller): same rules, history and output. */
  apply: (change: (doc: GranveloDoc, values: FixtureValues) => FixtureValues, key?: string) => void;
  /** Ties heads to a point (they go there at once) or, with null, frees them where they are. Returns the heads that cannot reach it. */
  tie: (ids: readonly Id[], pointId: Id | null) => Id[];
  /**
   * Copies a light on another one (`indexes` null) or only some of its faders. When the position of a head tied to a point
   * is copied, the other head is tied to the same point: the same pan and tilt would send it somewhere else.
   * "no" = that light cannot take them; "missed" = the head does not reach the point.
   */
  copyTo: (from: Id, indexes: readonly number[] | null, to: Id) => "ok" | "no" | "missed";
  /** Changes the code of the faders being edited (live, or the memory in Blind). */
  setCode: (code: string) => void;
  /** The effects start again from the beginning. */
  restartCode: () => void;
  /** Points again the tied heads (after a recalculation of the memories). */
  reaim: () => void;
  /** Starts or ends (null) a look held by the controller. False when it cannot start (Blind, a transition). */
  setOverride: (o: Override | null) => boolean;
  /** The lights blink twice: "saved". */
  flicker: () => void;
  /** Sends the faders again (after something else used the output). */
  resend: () => void;
  /** Leaves the memory on stage for a free desk with the same lights: the start of a new memory. */
  detach: () => void;
  setGrandMaster: (level: number) => void;
  setCursor: (id: Id | null) => void;
  /** Puts a memory on stage at once (no fade, no question: the interface asks first if there are unsaved changes). */
  loadMemory: (id: Id) => void;
  /** Reloads the values of the memory on stage ("Ripristina"). */
  restore: () => void;
  /** "Salva": overwrites the memory on stage (or the one in Blind) with the faders. False when there is nothing to save to. */
  save: () => boolean;
  /** "Salva come nuova": false when the number is taken or not a positive integer. */
  saveAsNew: (number: number, label: string) => boolean;
  /**
   * Starts Blind on a memory, also the one on stage: the stage keeps what it has until Blind ends
   * ("missing" if the memory does not exist).
   */
  startBlind: (id: Id) => "ok" | "missing";
  /** Puts a memory on stage as it is saved now, in the default crossfade (after changing it in Blind). */
  bringLive: (id: Id) => void;
  /** Leaves Blind (changes not saved are lost: the interface asks first). */
  exitBlind: () => void;
  /**
   * Show called a memory (GO, Indietro): the faders take its values and it becomes the memory on stage, **without
   * sending** (the Show sends the fade). So the desk — in Show and later in Banco — always starts from what is on stage.
   * The desk history is cleared: undoing to the faders before a GO would jump the stage.
   */
  followShow: (memoryId: Id) => void;
  undo: () => void;
  redo: () => void;
}

const COALESCE_MS = 1200;
/** Length of each half of a blink ("saved"). */
export const FLICKER_MS = 110;
let flickers = 0;
const history = new History<Snapshot>(300);
let lastKey: string | null = null;
let lastAt = 0;

const report = (e: unknown) => console.error("[desk]", e);

const snap = (s: DeskStore): Snapshot => ({ values: s.values, liveMemoryId: s.liveMemoryId, blindValues: s.blind?.values ?? null, ties: s.ties, loose: s.loose, blindTies: s.blind?.ties ?? null, code: s.code, blindCode: s.blind?.code ?? "" });

function record(key?: string) {
  const now = Date.now();
  if (!(key && key === lastKey && now - lastAt < COALESCE_MS)) history.record(snap(useDesk.getState()));
  lastKey = key ?? null;
  lastAt = now;
}

function clearHistory() {
  history.clear();
  lastKey = null;
}

/**
 * Sends the live values to the lights (groups applied; the engine applies the Grand Master). During a running
 * transition the change is carried into it — a crossfade ending when the transition would have ended — so a fader
 * moved during a fade never makes the stage jump to the end of it. (A paused transition is still cut: holding it
 * would leave the faders without effect, e.g. in Banco, where the pause is not shown.)
 */
function push(restart = false) {
  const s = useDesk.getState();
  const doc = useDoc.getState().doc;
  if (!s.active || s.blind || !doc) return;
  const out = useOutput.getState();
  if (s.override) {
    // As it is, at full: groups do not dim it.
    out.setUniverse(patchValues(doc, s.override(doc, s.values)))?.catch?.(report);
    return;
  }
  const played = codeFx(doc, s.values, s.code);
  const fx = played && restart ? { ...played, restart } : played;
  const f = out.live.fade;
  if (f.active && !f.paused) {
    const rest = Math.max(0, f.total - f.elapsed);
    out.fadeTo(fadePayload(doc, deskUniverse(doc, s.values), { fadeIn: rest, fadeOut: rest, delay: 0, moveInDark: false }, fx))?.catch?.(report);
    return;
  }
  out.setUniverse(deskUniverse(doc, s.values), fx)?.catch?.(report);
}

/** A transition is running in the engine (also paused): sending the faders now would cut it. */
const fading = () => useOutput.getState().live.fade.active;

/** Sends the live values unless a transition is running (that one already brings the stage where the faders are). */
function pushIfSteady() {
  if (!fading()) push();
}

/** Tells the engine the Grand Master and which channels it scales. */
function pushMaster() {
  const s = useDesk.getState();
  const doc = useDoc.getState().doc;
  if (!s.active || !doc) return;
  useOutput.getState().setGrandMaster(s.grandMaster, intensityMask(doc))?.catch?.(report);
}

const flags = () => ({ canUndo: history.canUndo, canRedo: history.canRedo });

/** `modified` of the live desk and of Blind, from the values and the document. */
function modifiedFlags(doc: GranveloDoc | null, values: FixtureValues, liveId: Id | null, blind: BlindState | null, ties: Ties, code: string) {
  const live = doc && liveId ? doc.memories.find((m) => m.id === liveId) : undefined;
  const bm = doc && blind ? doc.memories.find((m) => m.id === blind.memoryId) : undefined;
  return {
    modified: !!(doc && live && (valuesDiffer(doc, values, live) || tiesDiffer(ties, live.points) || codeDiffers(code, live))),
    blind: blind ? { ...blind, modified: !!(doc && bm && (valuesDiffer(doc, blind.values, bm) || tiesDiffer(blind.ties, bm.points) || codeDiffers(blind.code, bm))) } : null,
  };
}

const INITIAL = { active: false, values: {} as FixtureValues, fadeTarget: null as FixtureValues | null, liveMemoryId: null, modified: false, grandMaster: DMX_MAX, blind: null, ties: {} as Ties, loose: {} as Ties, code: "", override: null, cursorId: null, canUndo: false, canRedo: false };

export const useDesk = create<DeskStore>((set, get) => {
  /**
   * Changes the values being edited (live or blind), records the step, updates the flags and the output. A tied head whose
   * pan or tilt changes is untied, unless the change comes with its own `ties`.
   */
  const edit = (change: (doc: GranveloDoc, values: FixtureValues) => FixtureValues, key?: string, given?: { ties: Ties; loose: Ties }) => {
    const doc = useDoc.getState().doc;
    if (!doc) return;
    const s = get();
    const on = s.blind ?? s;
    const next = change(doc, on.values);
    if (next === on.values && !given) return;
    let { ties, loose } = given ?? on;
    if (!given)
      for (const f of doc.fixtures) {
        const point = ties[f.id];
        if (!point || !headMoved(f, valuesOf(f, on.values), valuesOf(f, next))) continue;
        const { [f.id]: _was, ...rest } = ties;
        ties = rest;
        loose = { ...loose, [f.id]: point };
      }
    // Untying is a step of its own: Ctrl Z gives the tie back.
    record(ties === on.ties ? key : undefined);
    if (s.blind) {
      const blind = { ...s.blind, values: next, ties, loose };
      set({ blind: modifiedFlags(doc, s.values, s.liveMemoryId, blind, s.ties, s.code).blind, ...flags() });
    } else {
      set({ values: next, ties, loose, modified: modifiedFlags(doc, next, s.liveMemoryId, null, ties, s.code).modified, ...flags() });
      push();
    }
  };

  return {
    ...INITIAL,
    activate: () => {
      const doc = useDoc.getState().doc;
      set((s) => ({ active: true, values: doc ? reconcileValues(doc, s.values) : s.values }));
      pushMaster();
      // After a GO of the Show the faders already hold the memory coming on stage: a running fade is left to finish.
      pushIfSteady();
    },
    setChannel: (fixtureId, index, value, linked = []) =>
      edit((doc, values) => {
        const f = doc.fixtures.find((x) => x.id === fixtureId);
        if (!f) return values;
        if (!linked.length) return withChannel(values, f, index, value);
        const set = new Set(linked);
        return withLinkedChannel(values, f, index, value, doc.fixtures.filter((x) => set.has(x.id) && !x.unused));
      }, `ch:${fixtureId}:${index}`),
    setIntensity: (fixtureId, level, linked = []) =>
      edit((doc, values) => {
        let out = values;
        const ids = [fixtureId, ...linked.filter((x) => x !== fixtureId)];
        for (const id of ids) {
          const f = doc.fixtures.find((x) => x.id === id);
          if (!f || (f.unused && id !== fixtureId)) continue;
          const row = withIntensity(f, valuesOf(f, out), level);
          if (!row.every((v, i) => v === out[id]?.[i])) out = { ...out, [id]: row };
        }
        return out;
      }, `in:${fixtureId}`),
    setColor: (ids, hex) => edit((doc, values) => applyColor(doc, values, ids, hex), "color"),
    apply: edit,
    tie: (ids, pointId) => {
      const doc = useDoc.getState().doc;
      if (!doc) return [];
      const on = get().blind ?? get();
      const ties = { ...on.ties };
      const loose = { ...on.loose };
      const heads = doc.fixtures.filter((f) => ids.includes(f.id) && isHead(f));
      if (!heads.length || (pointId && !doc.points?.some((p) => p.id === pointId))) return [];
      for (const f of heads) {
        delete loose[f.id];
        if (pointId) ties[f.id] = pointId;
        else delete ties[f.id];
      }
      let missed: Id[] = [];
      const mine = Object.fromEntries(heads.map((f) => [f.id, pointId!]));
      edit(
        (d, values) => {
          if (!pointId) return values;
          const r = aimTied(d, values, mine);
          missed = r.missed;
          return r.values;
        },
        undefined,
        { ties, loose },
      );
      return missed;
    },
    copyTo: (from, indexes, to) => {
      const doc = useDoc.getState().doc;
      if (!doc || !copyTargets(doc, from, indexes).has(to)) return "no";
      const on = get().blind ?? get();
      const src = doc.fixtures.find((f) => f.id === from)!;
      const c = headChannels(src);
      const moves = !!c && (indexes === null || [c.pan, c.tilt].every((i) => indexes.includes(i)));
      const point = moves ? on.ties[from] : undefined;
      if (!point) {
        edit((d, values) => copyValues(d, values, from, indexes, to));
        return "ok";
      }
      const { [to]: _loose, ...loose } = on.loose;
      let missed = false;
      edit(
        (d, values) => {
          const r = aimTied(d, copyValues(d, values, from, indexes, to), { [to]: point });
          missed = r.missed.length > 0;
          return r.values;
        },
        undefined,
        { ties: { ...on.ties, [to]: point }, loose },
      );
      return missed ? "missed" : "ok";
    },
    reaim: () => {
      const doc = useDoc.getState().doc;
      const s = get();
      if (!doc) return;
      const values = aimTied(doc, s.values, s.ties).values;
      const blind = s.blind ? { ...s.blind, values: aimTied(doc, s.blind.values, s.blind.ties).values } : null;
      const f = modifiedFlags(doc, values, s.liveMemoryId, blind, s.ties, s.code);
      set({ values, modified: f.modified, blind: f.blind });
      if (values !== s.values) push();
    },
    setCode: (code) => {
      const doc = useDoc.getState().doc;
      const s = get();
      if (!doc || code === (s.blind ?? s).code) return;
      record("code");
      if (s.blind) return set({ blind: modifiedFlags(doc, s.values, s.liveMemoryId, { ...s.blind, code }, s.ties, s.code).blind, ...flags() });
      set({ code, modified: modifiedFlags(doc, s.values, s.liveMemoryId, null, s.ties, code).modified, ...flags() });
      push();
    },
    restartCode: () => push(true),
    setOverride: (override) => {
      const s = get();
      if (override && (s.blind || !s.active || fading())) return false;
      if (override === s.override) return true;
      set({ override });
      push();
      return true;
    },
    flicker: () => {
      const s = get();
      const doc = useDoc.getState().doc;
      if (!doc || !s.active || s.blind || s.override || s.code.trim() || fading()) return;
      const token = ++flickers;
      const step = (i: number) => {
        // Something else took the stage meanwhile (GO, a fader, Blind): leave it alone.
        const now = get();
        const d = useDoc.getState().doc;
        if (token !== flickers || !d || !now.active || now.blind || now.override || fading()) return;
        if (i >= 4) return push();
        const u = deskUniverse(d, now.values);
        useOutput.getState().setUniverse(i % 2 ? u : dimmedUniverse(d, u, 0.2))?.catch?.(report);
        setTimeout(() => step(i + 1), FLICKER_MS);
      };
      step(0);
    },
    resend: () => push(),
    detach: () => {
      if (get().blind || !get().liveMemoryId) return;
      record();
      set({ liveMemoryId: null, cursorId: null, modified: false, ...flags() });
    },
    setGrandMaster: (level) => {
      if (get().blind) return;
      const v = Math.min(DMX_MAX, Math.max(0, Math.round(level)));
      if (v === get().grandMaster) return;
      set({ grandMaster: v });
      pushMaster();
    },
    setCursor: (cursorId) => set({ cursorId }),
    loadMemory: (id) => {
      const doc = useDoc.getState().doc;
      const m = doc?.memories.find((x) => x.id === id);
      if (!doc || !m || get().blind) return;
      record();
      const values = memoryValues(doc, m);
      set({ values, liveMemoryId: id, cursorId: id, modified: false, code: m.code ?? "", ties: m.points ?? {}, loose: {}, override: null, ...flags() });
      push();
    },
    restore: () => {
      const doc = useDoc.getState().doc;
      const s = get();
      const id = s.blind ? s.blind.memoryId : s.liveMemoryId;
      const m = doc?.memories.find((x) => x.id === id);
      if (!doc || !m) return;
      const values = memoryValues(doc, m);
      record();
      if (s.blind) set({ blind: { ...s.blind, values, modified: false, code: m.code ?? "", ties: m.points ?? {}, loose: {} }, ...flags() });
      else {
        set({ values, modified: false, code: m.code ?? "", ties: m.points ?? {}, loose: {}, ...flags() });
        push();
      }
    },
    save: () => {
      const s = get();
      const id = s.blind ? s.blind.memoryId : s.liveMemoryId;
      const { values, ties, code } = s.blind ?? s;
      if (!id || !useDoc.getState().doc?.memories.some((m) => m.id === id)) return false;
      useDoc.getState().change((d) => saveTies(saveMemoryValues(d, id, values, code), id, ties));
      return true;
    },
    saveAsNew: (number, label) => {
      const s = get();
      if (s.blind) return false;
      let newId: Id | null = null;
      useDoc.getState().change((d) => {
        const r = saveNewMemory(d, s.values, number, label, d.memories.find((m) => m.id === s.liveMemoryId)?.scenery ?? [], s.code);
        if (!r) return d;
        newId = r.id;
        return saveTies(r.doc, r.id, s.ties);
      });
      if (!newId) return false;
      set({ liveMemoryId: newId, cursorId: newId });
      const doc = useDoc.getState().doc;
      set({ modified: modifiedFlags(doc, get().values, newId, null, get().ties, get().code).modified });
      return true;
    },
    startBlind: (id) => {
      const doc = useDoc.getState().doc;
      const m = doc?.memories.find((x) => x.id === id);
      if (!doc || !m) return "missing";
      get().setOverride(null);
      clearHistory();
      set({ blind: { memoryId: id, values: memoryValues(doc, m), modified: false, code: m.code ?? "", ties: m.points ?? {}, loose: {} }, cursorId: id, ...flags() });
      return "ok";
    },
    bringLive: (id) => {
      const doc = useDoc.getState().doc;
      const m = doc?.memories.find((x) => x.id === id);
      if (!doc || !m || get().blind) return;
      record();
      const values = memoryValues(doc, m);
      set({ values, fadeTarget: values, liveMemoryId: id, cursorId: id, modified: false, code: m.code ?? "", ties: m.points ?? {}, loose: {}, override: null, ...flags() });
      const s = get();
      if (!s.active) return;
      const time = Math.max(0, doc.settings.defaultCrossfade);
      sendFade(fadePayload(doc, deskUniverse(doc, values), { fadeIn: time, fadeOut: time, delay: 0, moveInDark: false }, codeFx(doc, values, m.code)));
    },
    exitBlind: () => {
      if (!get().blind) return;
      clearHistory();
      set({ blind: null, ...flags() });
      pushIfSteady();
    },
    followShow: (memoryId) => {
      const doc = useDoc.getState().doc;
      const m = doc?.memories.find((x) => x.id === memoryId);
      if (!doc || !m) return;
      clearHistory();
      const values = memoryValues(doc, m);
      set({ values, fadeTarget: values, liveMemoryId: memoryId, modified: false, code: m.code ?? "", ties: m.points ?? {}, loose: {}, override: null, ...flags() });
    },
    undo: () => {
      const prev = history.undo(snap(get()));
      lastKey = null;
      if (!prev) {
        useDoc.getState().undo();
        return;
      }
      restoreSnapshot(prev);
    },
    redo: () => {
      const next = history.redo(snap(get()));
      lastKey = null;
      if (!next) {
        useDoc.getState().redo();
        return;
      }
      restoreSnapshot(next);
    },
  };
});

/** Without the ties to points or heads that are gone. */
function knownTies(doc: GranveloDoc, ties: Ties): Ties {
  const left = Object.entries(ties).filter(([f, p]) => doc.points?.some((x) => x.id === p) && doc.fixtures.some((x) => x.id === f && isHead(x)));
  return left.length === Object.keys(ties).length ? ties : Object.fromEntries(left);
}

function restoreSnapshot(sn: Snapshot) {
  const doc = useDoc.getState().doc;
  const s = useDesk.getState();
  if (!doc) return;
  const values = reconcileValues(doc, sn.values);
  const liveMemoryId = sn.liveMemoryId && doc.memories.some((m) => m.id === sn.liveMemoryId) ? sn.liveMemoryId : null;
  const blind = s.blind && sn.blindValues ? { ...s.blind, values: reconcileValues(doc, sn.blindValues), ties: knownTies(doc, sn.blindTies ?? {}), loose: {}, code: sn.blindCode } : s.blind;
  const ties = knownTies(doc, sn.ties);
  const f = modifiedFlags(doc, values, liveMemoryId, blind, ties, sn.code);
  useDesk.setState({ values, liveMemoryId, ties, loose: knownTies(doc, sn.loose), code: sn.code, modified: f.modified, blind: f.blind, ...flags() });
  push();
}

/** Starts from zero for a document just loaded (or closed). */
function resetFor(doc: GranveloDoc | null) {
  clearHistory();
  useDesk.setState({ ...INITIAL, active: useDesk.getState().active, values: doc ? emptyValues(doc) : {} });
  if (doc) {
    pushMaster();
    push();
  }
}

// Follow the document: a new show resets the desk; any other change keeps the values by light id, drops what is gone and
// resends (the patch, the groups or the Grand Master mask may have changed).
let lastDoc: GranveloDoc | null = null;
let lastRev = -1;
useDoc.subscribe((s) => {
  if (s.doc === lastDoc && s.loadRev === lastRev) return;
  const loaded = s.loadRev !== lastRev;
  const fixturesChanged = s.doc?.fixtures !== lastDoc?.fixtures;
  const groupsChanged = s.doc?.groups !== lastDoc?.groups;
  // The code can speak of where the lights are on the stage.
  const placesChanged = s.doc?.stage !== lastDoc?.stage || s.doc?.trusses !== lastDoc?.trusses;
  const pointsChanged = s.doc?.points !== lastDoc?.points || headsPosed(lastDoc, s.doc);
  lastDoc = s.doc;
  lastRev = s.loadRev;
  if (loaded) return resetFor(s.doc);
  const doc = s.doc;
  if (!doc) return;
  const d = useDesk.getState();
  const ties = knownTies(doc, d.ties);
  const aimed = (v: FixtureValues, by: Ties) => (pointsChanged ? aimTied(doc, v, by).values : v);
  const values = aimed(reconcileValues(doc, d.values), ties);
  const liveMemoryId = d.liveMemoryId && doc.memories.some((m) => m.id === d.liveMemoryId) ? d.liveMemoryId : null;
  const blindGone = d.blind && !doc.memories.some((m) => m.id === d.blind!.memoryId);
  const blind = blindGone ? null : d.blind ? { ...d.blind, ties: knownTies(doc, d.blind.ties), loose: knownTies(doc, d.blind.loose), values: aimed(reconcileValues(doc, d.blind.values), knownTies(doc, d.blind.ties)) } : null;
  const cursorId = d.cursorId && doc.memories.some((m) => m.id === d.cursorId) ? d.cursorId : null;
  const f = modifiedFlags(doc, values, liveMemoryId, blind, ties, d.code);
  useDesk.setState({ values, liveMemoryId, ties, loose: knownTies(doc, d.loose), modified: f.modified, blind: f.blind, cursorId });
  if (blindGone) clearHistory();
  if (fixturesChanged) pushMaster();
  // Only what changes the universe is resent: editing a transition or the order in the Show must not cut a fade.
  if (fixturesChanged || groupsChanged || (placesChanged && d.code.trim()) || (pointsChanged && values !== d.values)) push();
});
