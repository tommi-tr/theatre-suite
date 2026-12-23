/**
 * What the GO does. Pure: a state in, a state out, the clock passed as `now` (milliseconds, `Date.now()`).
 * Whoever projects (Video's Show, later Cue) keeps the state in a `Projector`, which also drives timers and screens.
 */
import { isGroup, LAYERS, type Group, type LayerId, type Show, type Step } from "./types";

export interface FlatStep {
  step: Step;
  group: Group | null;
  /** Place in the group, from 0. */
  index: number;
}

/** Every step in order, groups opened. */
export function flatten(show: Pick<Show, "entries">): FlatStep[] {
  return show.entries.flatMap((e): FlatStep[] => (isGroup(e) ? e.steps.map((step, index) => ({ step, group: e, index })) : [{ step: e, group: null, index: 0 }]));
}

export const findStep = (show: Pick<Show, "entries">, id: string | null | undefined): FlatStep | null => (id ? (flatten(show).find((f) => f.step.id === id) ?? null) : null);

/** What a layer of a screen shows. `step: null` = cleared, with the transition of `by`. */
export interface LayerCue {
  key: number;
  step: string | null;
  by: string | null;
  /** When it came in. */
  at: number;
}

export type OutputLayers = Record<LayerId, LayerCue | null>;

/** PowerPoint's own slide show, as last read back. */
export interface LiveState {
  step: string;
  status: "starting" | "running" | "done" | "failed";
  slide: number;
  count: number;
  error?: string;
}

export interface PlayState {
  /** Grows at every change of a layer: tells a repeated step from the same one. */
  seq: number;
  current: string | null;
  standby: string | null;
  outputs: Record<string, OutputLayers>;
  black: boolean;
  safety: boolean;
  /** 0–1. */
  volume: number;
  /** Since when everything stands still. */
  paused: number | null;
  /** When the next step comes by itself. */
  followAt: number | null;
  live: LiveState | null;
}

const emptyLayers = (): OutputLayers => ({ background: null, overlay: null, titles: null });

/** The next step the GO would give: the first after `id` (or the first of all) that is not skipped. */
export function nextStep(show: Show, id: string | null, after?: (f: FlatStep) => boolean): string | null {
  const flat = flatten(show);
  const from = id ? flat.findIndex((f) => f.step.id === id) : -1;
  if (id && from < 0) return flat.find((f) => !f.step.skip)?.step.id ?? null;
  return flat.slice(from + 1).find((f) => !f.step.skip && (!after || after(f)))?.step.id ?? null;
}

export function previousStep(show: Show, id: string | null): string | null {
  const flat = flatten(show);
  const from = id ? flat.findIndex((f) => f.step.id === id) : flat.length;
  return flat.slice(0, Math.max(0, from)).reverse().find((f) => !f.step.skip)?.step.id ?? null;
}

/** After `id`, what waits for the GO: a slideshow that turns by itself is left as a whole. */
export function standbyAfter(show: Show, id: string): string | null {
  const f = findStep(show, id);
  if (f?.group && f.group.auto !== null && f.group.loop) return nextStep(show, id, (n) => n.group !== f.group);
  return nextStep(show, id);
}

/** Length in seconds of what a step plays, `null` when it has no end of its own (or it is not known). */
export function stepLength(step: Step): number | null {
  if (step.kind === "video" && step.video && step.play) {
    const end = step.play.out ?? step.video.duration;
    return step.play.end === "loop" || end <= step.play.in ? null : (end - step.play.in) / step.play.speed;
  }
  if (step.kind === "timer" && step.timer?.mode === "down") return step.timer.seconds;
  return null;
}

/** What comes by itself after a step, and after how many seconds; `null` = it waits for a GO. */
export function autoNext(show: Show, id: string): { step: string; after: number } | null {
  const f = findStep(show, id);
  if (!f) return null;
  const { step, group } = f;
  const next = nextStep(show, id);
  const inside = group && next && findStep(show, next)?.group === group ? next : loopStart(group);
  if (step.follow) {
    const base = step.follow.when === "end" ? stepLength(step) : 0;
    if (base === null) return null;
    const target = loopStart(group) ? inside : next;
    return target ? { step: target, after: base + step.follow.seconds } : null;
  }
  if (!group || group.auto === null) return null;
  // A video in a slideshow is seen to its end.
  return inside ? { step: inside, after: stepLength(step) ?? group.auto } : null;
}

const loopStart = (g: Group | null): string | null => (g?.loop && g.auto !== null ? (g.steps.find((s) => !s.skip)?.id ?? null) : null);

export function startState(show: Show, from?: string | null): PlayState {
  return {
    seq: 0,
    current: null,
    standby: from ?? nextStep(show, null),
    outputs: Object.fromEntries(show.outputs.map((o) => [o.id, emptyLayers()])),
    black: false,
    safety: false,
    volume: 1,
    paused: null,
    followAt: null,
    live: null,
  };
}

/** Puts a step on its layer. The GO also takes everything out of pause. */
export function play(show: Show, state: PlayState, id: string, now: number): PlayState {
  const f = findStep(show, id);
  if (!f) return state;
  const { step } = f;
  const s = resume(state, now);
  const seq = s.seq + 1;
  const outputs: PlayState["outputs"] = {};
  for (const o of show.outputs) {
    const layers = s.outputs[o.id] ?? emptyLayers();
    if (step.outputs && !step.outputs.includes(o.id)) {
      outputs[o.id] = layers;
      continue;
    }
    const cue: LayerCue = { key: seq, step: step.id, by: step.id, at: now };
    const clear: LayerCue = { key: seq, step: null, by: step.id, at: now };
    const next = { ...layers };
    for (const l of LAYERS) {
      if (l === step.layer) next[l] = step.kind === "black" && l !== "background" ? clear : cue;
      else if (step.layer === "background" && !step.keepAbove && layers[l]?.step) next[l] = clear;
    }
    outputs[o.id] = next;
  }
  const auto = autoNext(show, id);
  return {
    ...s,
    seq,
    current: id,
    standby: standbyAfter(show, id),
    outputs,
    followAt: auto ? now + auto.after * 1000 : null,
    live: step.kind === "live" ? { step: id, status: "starting", slide: 0, count: 0 } : null,
  };
}

/** What a GO means now: the next click of the live presentation, a step, or nothing (end of the show). */
export function goMeans(state: PlayState): "live" | "step" | "nothing" {
  if (state.live && (state.live.status === "running" || state.live.status === "starting")) return "live";
  return state.standby ? "step" : "nothing";
}

export const go = (show: Show, state: PlayState, now: number): PlayState => (state.standby ? play(show, state, state.standby, now) : state);

/** Back to the step before the one on screen; what was on screen waits for the GO again. */
export function back(show: Show, state: PlayState, now: number): PlayState {
  const target = previousStep(show, state.current ?? state.standby);
  if (!target) return state;
  return { ...play(show, state, target, now), standby: nextStep(show, target) };
}

export const setStandby = (show: Show, state: PlayState, id: string): PlayState => (findStep(show, id) ? { ...state, standby: id } : state);

/** What every layer of every screen shows, to go back to it later (the "back" of Cue). */
export interface Scene {
  current: string | null;
  layers: Record<string, Record<LayerId, string | null>>;
}

export const EMPTY_SCENE: Scene = { current: null, layers: {} };

export const sceneOf = (state: PlayState): Scene => ({
  current: state.current,
  layers: Object.fromEntries(Object.entries(state.outputs).map(([k, l]) => [k, { background: l.background?.step ?? null, overlay: l.overlay?.step ?? null, titles: l.titles?.step ?? null }])),
});

/**
 * Puts a scene back: only the layers that differ change, with the transition of the step that comes back (of the show
 * for a layer that empties). `EMPTY_SCENE` clears the screens.
 */
export function recall(show: Show, state: PlayState, scene: Scene, now: number): PlayState {
  const s = resume(state, now);
  const seq = s.seq + 1;
  const outputs: PlayState["outputs"] = {};
  for (const o of show.outputs) {
    const next = { ...(s.outputs[o.id] ?? emptyLayers()) };
    for (const l of LAYERS) {
      const was = scene.layers[o.id]?.[l] ?? null;
      const step = findStep(show, was) ? was : null;
      if ((next[l]?.step ?? null) !== step) next[l] = { key: seq, step, by: step, at: now };
    }
    outputs[o.id] = next;
  }
  const current = findStep(show, scene.current) ? scene.current : null;
  const auto = current ? autoNext(show, current) : null;
  const live = current && findStep(show, current)?.step.kind === "live";
  return {
    ...s,
    seq,
    current,
    standby: current ? standbyAfter(show, current) : nextStep(show, null),
    outputs,
    followAt: auto ? now + auto.after * 1000 : null,
    live: live ? (s.live?.step === current ? s.live : { step: current, status: "starting", slide: 0, count: 0 }) : null,
  };
}

/** Gives the steps that are due. A computer that slept does not run through the whole show: one step at a time. */
export function tick(show: Show, state: PlayState, now: number): PlayState {
  if (state.followAt === null || state.paused !== null || now < state.followAt || !state.current) return state;
  const auto = autoNext(show, state.current);
  return auto ? play(show, state, auto.step, now) : { ...state, followAt: null };
}

export const pause = (state: PlayState, now: number): PlayState => (state.paused === null ? { ...state, paused: now } : state);

/** Everything goes on from where it stood: the times move forward by the length of the pause. */
export function resume(state: PlayState, now: number): PlayState {
  if (state.paused === null) return state;
  const d = Math.max(0, now - state.paused);
  const move = (c: LayerCue | null) => c && { ...c, at: c.at + d };
  return {
    ...state,
    paused: null,
    followAt: state.followAt === null ? null : state.followAt + d,
    outputs: Object.fromEntries(Object.entries(state.outputs).map(([k, l]) => [k, { background: move(l.background), overlay: move(l.overlay), titles: move(l.titles) }])),
  };
}

/** Moves the video (or countdown) of the current step to `seconds` from its start. */
export function seek(show: Show, state: PlayState, seconds: number, now: number): PlayState {
  if (!state.current) return state;
  const at = (state.paused ?? now) - Math.max(0, seconds) * 1000;
  const auto = autoNext(show, state.current);
  const move = (c: LayerCue | null) => (c?.step === state.current ? { ...c, at } : c);
  return {
    ...state,
    outputs: Object.fromEntries(Object.entries(state.outputs).map(([k, l]) => [k, { background: move(l.background), overlay: move(l.overlay), titles: move(l.titles) }])),
    followAt: auto ? at + auto.after * 1000 : null,
  };
}

/** After an edit of the show: forgets steps that are gone, keeps the rest as it is on the screens. */
export function reconcile(show: Show, state: PlayState): PlayState {
  const ids = new Set(flatten(show).map((f) => f.step.id));
  const has = (id: string | null) => !!id && ids.has(id);
  const outputs: PlayState["outputs"] = {};
  let changed = false;
  for (const o of show.outputs) {
    const old = state.outputs[o.id];
    if (!old) changed = true;
    const l = { ...(old ?? emptyLayers()) };
    for (const k of LAYERS) {
      const c = l[k];
      if (c?.step && !has(c.step)) {
        l[k] = { key: state.seq + 1, step: null, by: null, at: c.at };
        changed = true;
      }
    }
    outputs[o.id] = l;
  }
  if (Object.keys(state.outputs).some((k) => !show.outputs.some((o) => o.id === k))) changed = true;
  const current = has(state.current) ? state.current : null;
  const standby = has(state.standby) ? state.standby : current ? standbyAfter(show, current) : nextStep(show, null);
  if (!changed && current === state.current && standby === state.standby) return state;
  return { ...state, seq: state.seq + 1, outputs, current, standby, followAt: current ? state.followAt : null, live: state.live && has(state.live.step) ? state.live : null };
}

/** Seconds left of a step that came in at `at`; `null` when it has no end. */
export function remaining(step: Step, at: number, state: Pick<PlayState, "paused">, now: number): number | null {
  const len = stepLength(step);
  return len === null ? null : Math.max(0, len - ((state.paused ?? now) - at) / 1000);
}

/** The cue of the current step on the first screen that has it. */
export function currentCue(state: PlayState): LayerCue | null {
  for (const l of Object.values(state.outputs)) for (const k of LAYERS) if (state.current && l[k]?.step === state.current) return l[k];
  return null;
}

/**
 * The screens as they are when a step has just come in, for a preview: the steps from the last background up to it,
 * all at once, standing still.
 */
export function composeAt(show: Show, id: string, now: number): PlayState {
  const flat = flatten(show);
  const at = flat.findIndex((f) => f.step.id === id);
  let from = Math.max(0, at);
  while (from > 0 && (flat[from]!.step.layer !== "background" || flat[from]!.step.keepAbove)) from--;
  let s = startState(show, id);
  for (const { step } of flat.slice(from, at + 1)) if (!step.skip || step.id === id) s = play(show, s, step.id, now);
  return { ...s, live: null, followAt: null, paused: now };
}
