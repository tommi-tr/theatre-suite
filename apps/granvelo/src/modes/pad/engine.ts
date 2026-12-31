import { create } from "zustand";
import { padButtonName, padCommands, pads, STICKS_AT_REST, type PadButton, type PadSticks, type TFunc } from "@theatre-suite/core";
import { FINE, KEPT_KEYS, SPOT_SPEEDS, SHORT_HOLD_MS, keepsButton, padActionLabel, padBlock, padMapOf, padPress, stickColour, type PadAction, type PadBlock } from "../../lib/pad";
import { freeButtons, freeSticks, keptButtons, startLivePad } from "@theatre-suite/show-files/granvelo/livePad";
import { isOnOff } from "../../model/fixtureTypes";
import { hasRaisedFaders } from "../../model/deskRaised";
import { byNumber, intensityOf, withIntensity } from "../../model/desk";
import { headChannels, headSetup, isHead, pointOf, type Ties } from "../../model/heads";
import { WHITES, canColour, faderStops, groupMates, restValue, sameStop, soloValues, withHue, withWhite, type FaderStop, type White } from "../../model/looks";
import { memoriesInOrder, nextMemoryNumber } from "../../model/memories";
import { moveSpot, type SpotMove } from "../../model/spot";
import { sequenceMemories } from "../../model/sequence";
import { intensityIndexes, valuesOf } from "../../model/universe";
import type { Fixture, GranveloDoc, Id, Memory } from "../../model/types";
import { appFocused } from "../../side/store";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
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

/** In the order of the cards of the desk: by number. */
const usable = (doc: GranveloDoc): Fixture[] => byNumber(doc.fixtures).filter((f) => !f.unused);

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
  const lights = byNumber(doc.fixtures.filter((f) => missed.includes(f.id))).map((f) => f.number);
  toast(t("Out of reach: light {lights} cannot turn as far as “{point}”. It is as near as it can get.", { lights: lights.join(", "), point: p.name }), "error");
}

/** The colours of the lights without a Main that □ put out: the next □ gives them back at full, not white. */
const putOut = new Map<Id, number[]>();

/**
 * □: from the minimum to the maximum and back; from anywhere else to the minimum (pan and tilt to the middle).
 * A head tied to a point is freed.
 */
function resetFader(t: TFunc) {
  const w = withLight();
  if (!w || !mayChange(t)) return;
  const stop = stopFor(w.f, usePad.getState().stop, !!w.doc.points?.length);
  if (!stop) return;
  const d = useDesk.getState();
  if (stop.kind === "point") return tiePoint(t, [w.f.id], null);
  const row = valuesOf(w.f, editing().values);
  const value = faderValue(w.f, stop, row);
  if (stop.kind === "level") {
    if (value > 0) putOut.set(w.f.id, row);
    const from = value > 0 ? row : (putOut.get(w.f.id) ?? row);
    const usable = from.length === row.length ? row.map((x, i) => (intensityIndexes(w.f).includes(i) ? from[i] : x)) : row;
    return d.apply((_, v) => ({ ...v, [w.f.id]: withIntensity(w.f, usable, value > 0 ? 0 : 255) }));
  }
  const to = value === 0 ? 255 : value === 255 ? 0 : restValue(w.f, stop.index);
  // Pan and tilt go with their fine channel, or the head would not be exactly there.
  const h = headChannels(w.f);
  const fine = h && (stop.index === h.pan ? h.panFine : stop.index === h.tilt ? h.tiltFine : -1);
  d.apply((_, v) => ({ ...v, [w.f.id]: valuesOf(w.f, v).map((x, i) => (i === stop.index ? to : i === fine ? (to === 255 ? 255 : 0) : x)) }));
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
  useDesk.getState().setOverride((d, v) => soloValues(d, v, ids));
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

let timer: ReturnType<typeof setInterval> | null = null;
let last = 0;
let sticks: PadSticks = STICKS_AT_REST;
let arrow: { dir: 1 | -1; since: number; at: number } | null = null;
let colours: { at: number; hue: number; sat: number }[] = [];
/** Where the heads being moved are going, exactly (the channels round it). */
let spots = new Map<Id, SpotMove>();
/** Heads already said to be not calibrated: once is enough. */
const warnedHeads = new Set<Id>();
let moved = false;
/** What was already said during this movement (once is enough). */
let refused = false;
let stickStarted = false;

const resting = () => !arrow && !sticks.lx && !sticks.ly && !sticks.rx && !sticks.ry;

function moving(t: TFunc) {
  if (resting()) {
    if (timer) clearInterval(timer);
    timer = null;
    colours = [];
    spots = new Map();
    refused = false;
    stickStarted = moved = false;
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
  const step = (SPOT_SPEEDS[settings().padSpeed] / (usePad.getState().fine ? FINE : 1)) * dt;
  const tiesBefore = editing().ties;
  useDesk.getState().apply((doc, values) => {
    const out = { ...values };
    for (const f of heads) {
      // As on the stage seen from above: right is right, down is towards the audience.
      const r = moveSpot(f, doc, valuesOf(f, values), { x: sticks.rx * step, y: -sticks.ry * step }, dt, spots.get(f.id));
      spots.set(f.id, r.move);
      out[f.id] = r.row;
    }
    return out;
  }, `pad:move:${w.f.id}`);
  sayUntied(t, w.doc, tiesBefore);
  // Only with real lights, once for each head, and not over what was just said.
  if (moved || useOutput.getState().status.link.state !== "connected") return;
  moved = true;
  const rough = heads.find((f) => !headSetup(f).calibration && !warnedHeads.has(f.id));
  if (!rough || heads.some((f) => tiesBefore[f.id])) return;
  warnedHeads.add(rough.id);
  toast(t("Light {n} is not calibrated: on the real stage its spot may go another way. Calibrate it in the Lights page.", { n: rough.number }));
}

function sayUntied(t: TFunc, doc: GranveloDoc, before: Ties) {
  const now = editing().ties;
  const gone = Object.keys(before).filter((f) => !now[f]);
  if (!gone.length) return;
  const f = doc.fixtures.find((x) => x.id === gone[0]);
  toast(t("Light {n} untied from “{point}”: you are moving it by hand.", { n: f?.number ?? "", point: pointOf(doc, before[gone[0]])?.name ?? "" }));
  buzz();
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

const uses = () => useOutput.getState().padUses;
const mapNow = (short: boolean) => freeButtons(padMapOf(settings().padMap, short), uses(), keepsButton);

const blockNow = (): PadBlock | null => padBlock({ on: settings().gamepad, dialog: !!useUi.getState().dialog || questionOpen(), focused: appFocused() });

/** May the hands play the lights? Not with a question open; in the window of the code they may, to try it. */
function handsFree(): boolean {
  const { dialog } = useUi.getState();
  return appFocused() && (dialog === null || dialog === "code") && document.querySelectorAll(".ts-overlay").length <= (dialog ? 1 : 0);
}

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
      map: () => mapNow(false),
      kind: (a) => (padPress(a) === "hold" ? "hold" : padPress(a) === "while" ? "while" : "press"),
      end: (a) => {
        if (a === "solo" || a === "group") endLook(a);
        else if (arrow && arrow.dir === (a === "faderUp" ? 1 : -1)) {
          arrow = null;
          moving(t);
        }
      },
      onSticks: (s) => {
        sticks = freeSticks(s, uses());
        moving(t);
      },
    }),
    padCommands<PadAction>({ ...common, map: () => mapNow(true), kind: () => "hold", holdMs: SHORT_HOLD_MS }),
  ];
  // A dynamic memory played by hand: it gets what its code uses, also while its code is being tried.
  let live: (() => void) | null = null;
  const follow = () => {
    if (!!live === uses().length > 0) return;
    if (live) {
      live();
      live = null;
      return;
    }
    live = startLivePad({
      monitor: pads,
      uses,
      may: handsFree,
      pad: () => settings().gamepad,
      kept: () => keptButtons(settings().padMap, keepsButton),
      keptKeys: () => KEPT_KEYS,
      send: (p) => void useOutput.getState().pad(p).catch(() => {}),
    });
  };
  follow();
  stops.push(useOutput.subscribe(follow), () => live?.());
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
