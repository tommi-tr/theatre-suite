import { create } from "zustand";
import { padButtonName, padCommands, pads, STICKS_AT_REST, type PadButton, type PadSticks, type TFunc } from "@theatre-suite/core";
import { FINE, PAD_SPEEDS, SHORT_HOLD_MS, padActionLabel, padBlock, padMapOf, padPress, type PadAction, type PadBlock } from "../../lib/pad";
import { isOnOff } from "../../model/fixtureTypes";
import { hasRaisedFaders } from "../../model/deskRaised";
import { intensityOf, memoryValues, withIntensity } from "../../model/desk";
import { headChannels, headSetup, isHead, pointOf, readHeadPosition, withHeadPosition, type Ties } from "../../model/heads";
import { WHITES, canColour, faderStops, groupMates, liftValues, restValue, sameStop, soloValues, withHue, withWhite, type FaderStop, type White } from "../../model/looks";
import { memoriesInOrder, nextMemoryNumber } from "../../model/memories";
import { listOrder } from "../../model/ops";
import { sequenceMemories } from "../../model/sequence";
import { valuesOf } from "../../model/universe";
import type { Fixture, GranveloDoc, Id, Memory } from "../../model/types";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useSettings } from "../../store/settings";
import { useShow } from "../../store/show";
import { useUi } from "../../store/ui";
import { questionOpen, scrollCardIntoView } from "../desk/parts";
import { back, blackout, emergency, fadeToBlack, fromTheTop, go, leaveEmergency, lockedSays, pause } from "../show/actions";

/**
 * What the buttons and the sticks of the controller do in Banco and Show. Everything goes through the desk store, like the
 * faders on the screen: same Undo, same output, same Lock. Nothing here draws: `usePad` is read by the strip (Hud.tsx).
 */

interface PadStore {
  /** The fader ↑ ↓ move, on the light with the cursor. */
  stop: FaderStop | null;
  /** The right stick (and ↑ ↓) move slowly. */
  fine: boolean;
  /** A held command whose bar is filling up. */
  hold: { action: PadAction; button: PadButton } | null;
  /** A look that lasts while its button is down. */
  look: "solo" | "group" | null;
}

export const usePad = create<PadStore>(() => ({ stop: null, fine: false, hold: null, look: null }));

const toast = (m: string, kind?: "info" | "error") => useUi.getState().showToast(m, kind);
const settings = () => useSettings.getState().settings;
const theDoc = () => useDoc.getState().doc;
const editing = () => useDesk.getState().blind ?? useDesk.getState();

export const memoryTitle = (t: TFunc, m: Pick<Memory, "number" | "label">) => (m.label ? `${m.number} · ${m.label}` : t("Memory {n}", { n: m.number }));

function buzz(strong = false) {
  if (settings().padVibrate) pads.vibrate(strong ? { ms: 220, strong: 0.8, weak: 0.6 } : { ms: 70, strong: 0.3, weak: 0.5 });
}

/** May the lights be changed now? Says why not. */
function mayChange(t: TFunc): boolean {
  if (lockedSays(t)) return false;
  if (!useShow.getState().show.emergency) return true;
  toast(t("Emergency is on: press “Back to the show” first."));
  return false;
}

/* ---------------- Lights ---------------- */

const usable = (doc: GranveloDoc): Fixture[] => {
  const by = new Map(doc.fixtures.map((f) => [f.id, f]));
  return listOrder(doc)
    .map((id) => by.get(id)!)
    .filter((f) => !f.unused);
};

/** The light with the cursor (one is chosen if there is none), and the ones selected with it. */
export function currentLight(doc: GranveloDoc | null): Fixture | null {
  const id = useUi.getState().fixtureId;
  return doc?.fixtures.find((f) => f.id === id && !f.unused) ?? null;
}

function choose(f: Fixture) {
  const doc = theDoc()!;
  const before = currentLight(doc);
  usePad.setState((s) => ({ stop: sameStop(before, s.stop, f, !!doc.points?.length) }));
  useUi.getState().selectFixture(f.id);
  scrollCardIntoView(f.id);
  refreshLook();
}

function withLight(): { doc: GranveloDoc; f: Fixture; ids: Id[] } | null {
  const doc = theDoc();
  if (!doc) return null;
  let f = currentLight(doc);
  if (!f) {
    f = usable(doc)[0] ?? null;
    if (!f) return null;
    choose(f);
  }
  const sel = useUi.getState().selection;
  const ids = sel.includes(f.id) ? sel.filter((id) => doc.fixtures.some((x) => x.id === id && !x.unused)) : [f.id];
  return { doc, f, ids };
}

function stepLight(dir: 1 | -1) {
  const doc = theDoc();
  if (!doc) return;
  const list = usable(doc);
  if (!list.length) return;
  const i = list.findIndex((f) => f.id === currentLight(doc)?.id);
  choose(i < 0 ? list[dir > 0 ? 0 : list.length - 1] : list[(i + dir + list.length) % list.length]);
}

/* ---------------- Faders ---------------- */

/** The stop in use on a light: the one chosen, if the light has it. */
export function stopFor(f: Fixture, stop: FaderStop | null, hasPoints: boolean): FaderStop | null {
  const stops = faderStops(f, hasPoints);
  return stops.find((s) => s.kind === stop?.kind && (s.kind !== "channel" || s.index === (stop as { index: number }).index)) ?? sameStop(null, null, f, hasPoints);
}

function stepFader(dir: 1 | -1) {
  const w = withLight();
  if (!w) return;
  const points = !!w.doc.points?.length;
  const stops = faderStops(w.f, points);
  if (!stops.length) return;
  const now = stopFor(w.f, usePad.getState().stop, points);
  const i = stops.findIndex((s) => JSON.stringify(s) === JSON.stringify(now));
  usePad.setState({ stop: stops[(i + dir + stops.length) % stops.length] });
  scrollCardIntoView(w.f.id);
}

const others = (ids: Id[], id: Id) => ids.filter((x) => x !== id);

function setFader(w: { f: Fixture; ids: Id[] }, stop: FaderStop, value: number) {
  const d = useDesk.getState();
  if (stop.kind === "level") d.setIntensity(w.f.id, value, others(w.ids, w.f.id));
  else if (stop.kind === "channel") d.setChannel(w.f.id, stop.index, value, others(w.ids, w.f.id));
}

export const faderValue = (f: Fixture, stop: FaderStop, row: readonly number[]): number => (stop.kind === "level" ? intensityOf(f, row) : stop.kind === "channel" ? (row[stop.index] ?? 0) : 0);

/** ↑ ↓ on the point: the one it was untied from, otherwise the next or the previous of the list. */
function stepPoint(t: TFunc, w: { doc: GranveloDoc; f: Fixture; ids: Id[] }, dir: 1 | -1) {
  const list = w.doc.points ?? [];
  if (!list.length) return;
  const e = editing();
  const now = list.findIndex((p) => p.id === e.ties[w.f.id]);
  const was = list.findIndex((p) => p.id === e.loose[w.f.id]);
  const next = now >= 0 ? (now + dir + list.length) % list.length : was >= 0 ? was : dir > 0 ? 0 : list.length - 1;
  tiePoint(t, w.ids, list[next].id);
}

/** Ties heads to a point and says which ones cannot reach it. */
export function tiePoint(t: TFunc, ids: readonly Id[], pointId: Id | null) {
  const missed = useDesk.getState().tie(ids, pointId);
  const doc = theDoc();
  const p = doc && pointOf(doc, pointId ?? undefined);
  if (!p || !missed.length) return;
  const lights = doc.fixtures.filter((f) => missed.includes(f.id)).map((f) => f.number);
  toast(t("Out of reach: light {lights} cannot turn as far as “{point}”. It is as near as it can get.", { lights: lights.join(", "), point: p.name }), "error");
}

/** □: back to the memory; when it is already there, to rest. */
function resetFader(t: TFunc) {
  const w = withLight();
  if (!w || !mayChange(t)) return;
  const stop = stopFor(w.f, usePad.getState().stop, !!w.doc.points?.length);
  if (!stop) return;
  const d = useDesk.getState();
  const m = w.doc.memories.find((x) => x.id === (d.blind ? d.blind.memoryId : d.liveMemoryId));
  const saved = m && valuesOf(w.f, memoryValues(w.doc, m));
  const row = valuesOf(w.f, editing().values);
  if (stop.kind === "point") {
    const tied = m?.points?.[w.f.id];
    if (tied) return tiePoint(t, [w.f.id], tied);
    const at = saved && readHeadPosition(w.f, saved);
    if (at) d.apply((doc, v) => ({ ...v, [w.f.id]: withHeadPosition(doc.fixtures.find((f) => f.id === w.f.id)!, valuesOf(w.f, v), at) }));
    return;
  }
  if (stop.kind === "level") {
    const back = saved ? intensityOf(w.f, saved) : 0;
    const to = back !== intensityOf(w.f, row) ? back : 0;
    return d.apply((_, v) => ({ ...v, [w.f.id]: withIntensity(w.f, valuesOf(w.f, v), to) }));
  }
  // Pan and tilt go back with their fine channel, or the head would not be exactly where it was.
  const h = headChannels(w.f);
  const fine = h && (stop.index === h.pan ? h.panFine : stop.index === h.tilt ? h.tiltFine : -1);
  const list = [stop.index, ...(fine !== null && fine >= 0 ? [fine] : [])];
  const isBack = !!saved && list.every((i) => saved[i] === row[i]);
  d.apply((_, v) => ({ ...v, [w.f.id]: valuesOf(w.f, v).map((x, i) => (!list.includes(i) ? x : saved && !isBack ? saved[i] : i === stop.index ? restValue(w.f, i) : 0)) }));
}

/* ---------------- Colour ---------------- */

/** The next white of the light: after optical neutral, after neutral cold; from any other colour, optical. */
function nextWhite(t: TFunc) {
  const w = withLight();
  if (!w || !mayChange(t)) return;
  if (!canColour(w.f)) return toast(t("Light {n} has no colours to change.", { n: w.f.number }));
  const row = valuesOf(w.f, editing().values);
  const i = WHITES.findIndex((x) => withWhite(w.f, row, x).every((v, k) => v === row[k]));
  const white: White = WHITES[(i + 1) % WHITES.length];
  useDesk.getState().apply((doc, v) => {
    const out = { ...v };
    for (const f of doc.fixtures) if (w.ids.includes(f.id) && canColour(f)) out[f.id] = withWhite(f, valuesOf(f, v), white);
    return out;
  });
  const wheelOnly = !w.f.channels.some((c) => c.function === "red");
  toast(wheelOnly ? t("White (open colour wheel)") : white === "optical" ? t("Optical white") : white === "neutral" ? t("Neutral white") : t("Cold white"));
}

/* ---------------- Looks held ---------------- */

/** The look of the button that is down, on the light with the cursor now (it follows L1 and R1). */
function refreshLook() {
  const { look } = usePad.getState();
  if (!look) return;
  const doc = theDoc();
  const f = currentLight(doc);
  if (!doc || !f) return;
  const ids = look === "solo" ? [f.id] : groupMates(doc, f.id);
  useDesk.getState().setOverride((d, v) => (look === "solo" ? soloValues(d, v, ids) : liftValues(d, v, ids)));
}

function startLook(t: TFunc, look: "solo" | "group") {
  const w = withLight();
  if (!w || !mayChange(t)) return;
  const d = useDesk.getState();
  if (d.blind) return toast(t("In Blind the stage does not change: this button waits."));
  if (look === "group" && !groupMates(w.doc, w.f.id).length) return toast(t("Light {n} is not in any group.", { n: w.f.number }));
  if (!d.setOverride((_, v) => v)) return toast(t("A transition is running: try again when it has ended."));
  usePad.setState({ look });
  refreshLook();
}

function endLook(look: "solo" | "group") {
  if (usePad.getState().look !== look) return;
  usePad.setState({ look: null });
  useDesk.getState().setOverride(null);
}

/* ---------------- Memories ---------------- */

const AGAIN_MS = 4000;
let warned: { key: string; at: number } | null = null;

/** Changes would be lost: the first press says so, the same button again goes on. */
function mayLeave(t: TFunc, key: string, doc: GranveloDoc): boolean {
  const d = useDesk.getState();
  const dirty = d.liveMemoryId ? d.modified : hasRaisedFaders(doc, d.values);
  const again = warned?.key === key && Date.now() - warned.at < AGAIN_MS;
  warned = null;
  if (!dirty || again) return true;
  warned = { key, at: Date.now() };
  const save = settings().padMap.save;
  toast(
    save
      ? t("There are changes not saved. Press again to go on without saving, or hold {b} to save.", { b: padButtonName(save, pads.getState().pad?.kind ?? "playstation") })
      : t("There are changes not saved. Press again to go on without saving."),
  );
  buzz(true);
  return false;
}

/** The memory L2 and R2 lead to in Banco: a memory, "new" after the last one, or null at the end. */
export function memoryStep(list: readonly Memory[], liveId: Id | null, raised: boolean, dir: 1 | -1): Memory | "new" | null {
  const i = list.findIndex((m) => m.id === liveId);
  if (i < 0) return dir < 0 ? (list[list.length - 1] ?? null) : raised ? null : (list[0] ?? null);
  return i + dir < 0 ? null : (list[i + dir] ?? "new");
}

function stepMemory(t: TFunc, dir: 1 | -1) {
  const doc = theDoc();
  if (!doc || !mayChange(t)) return;
  if (useUi.getState().mode === "show") {
    const seq = sequenceMemories(doc);
    const { readyId } = useShow.getState().show;
    const i = readyId ? seq.findIndex((m) => m.id === readyId) : seq.length;
    const m = seq[i + dir];
    if (!m) return toast(dir > 0 ? t("This is the last memory of the sequence.") : t("This is the first memory of the sequence."));
    useShow.getState().dispatch({ type: "setReady", id: m.id });
    return buzz();
  }
  const d = useDesk.getState();
  if (d.blind) return toast(t("Leave Blind first (Esc) to change what is on stage."));
  const to = memoryStep(memoriesInOrder(doc), d.liveMemoryId, hasRaisedFaders(doc, d.values), dir);
  if (!to) return toast(dir < 0 ? t("This is the first memory.") : t("New memory: set the lights, then save."));
  if (to === "new") {
    d.detach();
    toast(t("New memory: set the lights, then save."));
    return buzz();
  }
  if (!mayLeave(t, `step${dir}`, doc)) return;
  d.loadMemory(to.id);
  buzz();
}

function save(t: TFunc) {
  const doc = theDoc();
  if (!doc || !mayChange(t)) return;
  const d = useDesk.getState();
  const id = d.blind ? d.blind.memoryId : d.liveMemoryId;
  const m = doc.memories.find((x) => x.id === id);
  if (m) {
    d.save();
    toast(t("Saved: {name}", { name: memoryTitle(t, m) }));
  } else {
    const n = nextMemoryNumber(doc);
    if (!d.saveAsNew(n, "")) return;
    toast(t("Saved as a new memory: {n}", { n }));
  }
  warned = null;
  buzz(true);
  if (settings().padFlicker) d.flicker();
}

function goNow(t: TFunc) {
  const doc = theDoc();
  if (!doc) return;
  if (useUi.getState().mode === "desk") {
    if (!mayLeave(t, "go", doc)) return;
    // The Show goes on from the memory the desk has on stage.
    const live = useDesk.getState().liveMemoryId;
    if (live) useShow.getState().dispatch({ type: "onStage", id: live });
  }
  go(t);
  buzz();
}

/* ---------------- The movements: sticks, and arrows held down ---------------- */

const TICK_MS = 25;
const REPEAT_MS = 350;
/** A colour is taken from where the stick was a moment ago, so that letting it go does not change it. */
const COLOUR_LAG_MS = 100;
const COLOUR_EDGE = 0.35;

let timer: ReturnType<typeof setInterval> | null = null;
let last = 0;
let sticks: PadSticks = STICKS_AT_REST;
let arrow: { dir: 1 | -1; since: number; at: number } | null = null;
let colours: { at: number; hue: number; sat: number }[] = [];
/** Exact position of the heads being moved (the channels round it). */
let exact = new Map<Id, { pan: number; tilt: number }>();
/** What was already said during this movement (once is enough). */
let refused = false;
let stickStarted = false;

const resting = () => !arrow && !sticks.lx && !sticks.ly && !sticks.rx && !sticks.ry;

function moving(t: TFunc) {
  if (resting()) {
    if (timer) clearInterval(timer);
    timer = null;
    colours = [];
    exact = new Map();
    refused = false;
    stickStarted = false;
    return;
  }
  if (timer) return;
  last = performance.now();
  timer = setInterval(() => tick(t), TICK_MS);
}

function tick(t: TFunc) {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (arrow && now - arrow.since > REPEAT_MS) repeatArrow(t, now, dt);
  if (!sticks.rx && !sticks.ry && !sticks.lx && !sticks.ly) return;
  if (refused) return;
  if (!stickStarted) {
    stickStarted = true;
    if (!mayChange(t)) {
      refused = true;
      return;
    }
  }
  const w = withLight();
  if (!w) return;
  if (sticks.rx || sticks.ry) moveHeads(t, w, dt);
  if (sticks.lx || sticks.ly) pickColour(t, w, now);
}

function moveHeads(t: TFunc, w: { doc: GranveloDoc; f: Fixture; ids: Id[] }, dt: number) {
  const heads = w.doc.fixtures.filter((f) => w.ids.includes(f.id) && isHead(f));
  if (!heads.length) {
    refused = true;
    return toast(t("Light {n} is not a moving head.", { n: w.f.number }));
  }
  const s = settings();
  const step = (PAD_SPEEDS[s.padSpeed] / (usePad.getState().fine ? FINE : 1)) * dt;
  const tiesBefore = editing().ties;
  useDesk.getState().apply((_, values) => {
    const out = { ...values };
    for (const f of heads) {
      const row = valuesOf(f, values);
      const shown = readHeadPosition(f, row)!;
      const fine = headChannels(f)!.panFine >= 0;
      const e = exact.get(f.id);
      const slack = fine ? 0.0001 : 0.0045;
      const from = e && Math.abs(e.pan - shown.pan) < slack && Math.abs(e.tilt - shown.tilt) < slack ? e : shown;
      const { panRange, tiltRange } = headSetup(f);
      const clamp = (v: number) => Math.min(1, Math.max(0, v));
      const to = {
        pan: clamp(from.pan + ((s.padInvertPan ? -1 : 1) * sticks.rx * step) / panRange),
        tilt: clamp(from.tilt + ((s.padInvertTilt ? 1 : -1) * sticks.ry * step) / tiltRange),
      };
      exact.set(f.id, to);
      out[f.id] = withHeadPosition(f, row, to);
    }
    return out;
  }, `pad:move:${w.f.id}`);
  sayUntied(t, w.doc, tiesBefore);
}

function sayUntied(t: TFunc, doc: GranveloDoc, before: Ties) {
  const now = editing().ties;
  const gone = Object.keys(before).filter((f) => !now[f]);
  if (!gone.length) return;
  const f = doc.fixtures.find((x) => x.id === gone[0]);
  toast(t("Light {n} untied from “{point}”: you are moving it by hand.", { n: f?.number ?? "", point: pointOf(doc, before[gone[0]])?.name ?? "" }));
  buzz();
}

/** Where on the colour wheel the stick is: up = red, clockwise; the further from the centre, the fuller the colour. */
export function stickColour(x: number, y: number): { hue: number; sat: number } | null {
  const d = Math.hypot(x, y);
  if (d < COLOUR_EDGE) return null;
  return { hue: (Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1, sat: Math.min(1, (d - COLOUR_EDGE + 0.12) / 0.6) };
}

function pickColour(t: TFunc, w: { doc: GranveloDoc; f: Fixture; ids: Id[] }, now: number) {
  if (!w.doc.fixtures.some((f) => w.ids.includes(f.id) && canColour(f))) {
    refused = true;
    return toast(t("Light {n} has no colours to change.", { n: w.f.number }));
  }
  const p = pads.stickPositions();
  const c = stickColour(p.lx, p.ly);
  if (!c) {
    colours = [];
    return;
  }
  colours.push({ at: now, ...c });
  let take: (typeof colours)[number] | null = null;
  while (colours.length && now - colours[0].at >= COLOUR_LAG_MS) take = colours.shift()!;
  if (!take) return;
  const { hue, sat } = take;
  useDesk.getState().apply((doc, v) => withHue(doc, v, w.ids, hue, sat), `pad:colour:${w.f.id}`);
}

function startArrow(t: TFunc, dir: 1 | -1) {
  const w = withLight();
  if (!w || !mayChange(t)) return;
  const stop = stopFor(w.f, usePad.getState().stop, !!w.doc.points?.length);
  if (!stop) return;
  if (stop.kind === "point") return stepPoint(t, w, dir);
  const value = faderValue(w.f, stop, valuesOf(w.f, editing().values));
  const to = isOnOff(w.f) ? (dir > 0 ? 255 : 0) : Math.min(255, Math.max(0, value + dir * (usePad.getState().fine ? 1 : 5)));
  if (to !== value) moveFader(t, w, stop, to);
  arrow = { dir, since: performance.now(), at: to };
  moving(t);
}

function moveFader(t: TFunc, w: { doc: GranveloDoc; f: Fixture; ids: Id[] }, stop: FaderStop, to: number) {
  const before = editing().ties;
  setFader(w, stop, Math.round(to));
  sayUntied(t, w.doc, before);
}

function repeatArrow(t: TFunc, now: number, dt: number) {
  const w = withLight();
  if (!w || !arrow || useShow.getState().locked) return;
  const stop = stopFor(w.f, usePad.getState().stop, !!w.doc.points?.length);
  if (!stop || stop.kind === "point") return;
  // From a third of the fader in a second to all of it: precise at the start, quick after.
  const speed = Math.min(255, 70 + (now - arrow.since - REPEAT_MS) * 0.18) / (usePad.getState().fine ? 6 : 1);
  arrow.at = Math.min(255, Math.max(0, arrow.at + arrow.dir * speed * dt));
  if (Math.round(arrow.at) !== faderValue(w.f, stop, valuesOf(w.f, editing().values))) moveFader(t, w, stop, arrow.at);
}

/* ---------------- The listener ---------------- */

function run(t: TFunc, a: PadAction) {
  switch (a) {
    case "go":
      return goNow(t);
    case "solo":
    case "group":
      return startLook(t, a);
    case "reset":
      resetFader(t);
      return buzz();
    case "save":
      return save(t);
    case "lightPrev":
      return stepLight(-1);
    case "lightNext":
      return stepLight(1);
    case "memoryPrev":
      return stepMemory(t, -1);
    case "memoryNext":
      return stepMemory(t, 1);
    case "faderUp":
      return startArrow(t, 1);
    case "faderDown":
      return startArrow(t, -1);
    case "faderPrev":
      return stepFader(-1);
    case "faderNext":
      return stepFader(1);
    case "white":
      nextWhite(t);
      return buzz();
    case "fine":
      usePad.setState((s) => ({ fine: !s.fine }));
      return buzz();
    case "back":
      back(t);
      return buzz();
    case "pause":
      pause(t);
      return buzz();
    case "top":
      // Its button on the screen is stopped by Lock too.
      if (!lockedSays(t)) fromTheTop(t);
      return buzz(true);
    case "blackout":
      blackout(t);
      return buzz(true);
    case "ftb":
      fadeToBlack(t);
      return buzz(true);
    case "emergency":
      buzz(true);
      if (useShow.getState().show.emergency) return leaveEmergency(t);
      // Holding the button is the confirmation that "E E" is on the keyboard.
      emergency(t);
      if (!useShow.getState().show.emergency) emergency(t);
  }
}

const blockNow = (): PadBlock | null => padBlock({ on: settings().gamepad, dialog: !!useUi.getState().dialog || questionOpen(), focused: document.hasFocus() });

/** The controller works until the returned function is called (Banco and Show). */
export function startPad(t: TFunc): () => void {
  const common = {
    enabled: () => blockNow() === null && !!theDoc(),
    run: (a: PadAction) => run(t, a),
    onHold: (hold: { action: PadAction; button: PadButton } | null) => usePad.setState({ hold }),
  };
  const stops = [
    padCommands<PadAction>({
      ...common,
      map: () => padMapOf(settings().padMap, false),
      kind: (a) => (padPress(a) === "hold" ? "hold" : padPress(a) === "while" ? "while" : "press"),
      end: (a) => {
        if (a === "solo" || a === "group") endLook(a);
        else if (arrow && arrow.dir === (a === "faderUp" ? 1 : -1)) {
          arrow = null;
          moving(t);
        }
      },
      onSticks: (s) => {
        sticks = s;
        moving(t);
      },
    }),
    padCommands<PadAction>({ ...common, map: () => padMapOf(settings().padMap, true), kind: () => "hold", holdMs: SHORT_HOLD_MS }),
  ];
  return () => {
    for (const stop of stops) stop();
    sticks = STICKS_AT_REST;
    arrow = null;
    moving(t);
    const { look } = usePad.getState();
    if (look) endLook(look);
    usePad.setState({ hold: null });
  };
}

export const holdText = (t: TFunc, a: PadAction) => t("Keep holding: {action}", { action: padActionLabel(t, a) });
