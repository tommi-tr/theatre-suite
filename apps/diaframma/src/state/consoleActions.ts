import { api } from "../lib/api";
import { useDoc } from "./doc";
import { useSettings, type ConsoleSettings } from "./settings";
import { useUi } from "./ui";
import { DECK_NAMES, freeDeck, slotFromFile, slotFromTrack, trackLength, trackPatch, useConsole } from "./decks";
import type { FadeEnd, Side } from "../lib/decks";
import type { FadeShape } from "../lib/tone";
import { modText } from "../lib/keys";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The gestures of the Console: buttons, mouse and keyboard all end here. */

export const consoleSettings = () => useSettings.getState().settings.console;
export const setConsole = (patch: Partial<ConsoleSettings>) => useSettings.getState().update({ console: { ...consoleSettings(), ...patch } });
const put = <V,>(list: V[], i: number, v: V) => list.map((x, k) => (k === i ? v : x));

const toast = (m: string) => useUi.getState().showToast(m);
const isLocked = () => useDoc.getState().locked;

/** A deck that is making sound (or that Pause all is holding) never loses it by mistake. */
function canLoad(t: T, deck: number): boolean {
  if (isLocked()) {
    toast(t("The show is locked: tracks cannot be loaded or changed."));
    return false;
  }
  const d = useConsole.getState().live.decks[deck];
  if (d?.playing || d?.pausedByAll) {
    toast(t("Deck {deck} is playing: stop it before loading another track.", { deck: DECK_NAMES[deck] }));
    return false;
  }
  return true;
}

function fail(t: T, name: string) {
  return (e: unknown) => {
    console.error(e);
    useUi.getState().showToast(t("“{name}” cannot be played.", { name }), "error");
  };
}

/** Loads a track of the cue list; without a deck, on the free one. */
export function loadTrack(t: T, trackId: string, deck?: number): void {
  const track = useDoc.getState().tracks.find((x) => x.id === trackId);
  if (!track?.file) return;
  const { slots, live, load } = useConsole.getState();
  const to = deck ?? freeDeck(slots, live, consoleSettings().decks);
  if (to === null) {
    toast(t("All the decks are playing: stop one before loading another track."));
    return;
  }
  if (!canLoad(t, to)) return;
  if (useDoc.getState().missing[trackId]) {
    useUi.getState().showToast(t("“{name}” was not found on this computer.", { name: track.file.name }), "error");
    return;
  }
  useUi.getState().selectDeck(to);
  load(to, slotFromTrack(track, trackLength(track), to)).catch(fail(t, track.file.name));
}

/** Loads an audio file that is not in the cue list. */
export function loadFile(t: T, path: string, deck?: number): void {
  const { slots, live, load } = useConsole.getState();
  const to = deck ?? freeDeck(slots, live, consoleSettings().decks);
  if (to === null) {
    toast(t("All the decks are playing: stop one before loading another track."));
    return;
  }
  if (!canLoad(t, to)) return;
  useDoc.getState().ensureInfo(path);
  const slot = slotFromFile(path, to);
  useUi.getState().selectDeck(to);
  load(to, slot).catch(fail(t, slot.name));
}

export function unloadDeck(t: T, deck: number): void {
  if (canLoad(t, deck)) useConsole.getState().unload(deck);
}

export function playPause(deck: number): void {
  const { live, slots, send } = useConsole.getState();
  const d = live.decks[deck];
  if (!slots[deck]) return;
  if (d.playing && !d.private) send({ op: "pause", decks: [deck] });
  else send({ op: "play", decks: [deck] });
}

/** Back to the start point: playing, it starts again from there; stopped, it waits there. */
export function backToStart(deck: number): void {
  const { live, slots, send } = useConsole.getState();
  const s = slots[deck];
  if (!s) return;
  const d = live.decks[deck];
  if (d.playing && !d.private) send({ op: "seek", deck, sec: s.cue });
  else send({ op: "stop", decks: [deck] });
}

export function fade(deck: number, kind: "in" | "out" | "level", shape?: FadeShape): void {
  const { live, slots, send } = useConsole.getState();
  if (!slots[deck]) return;
  const c = consoleSettings();
  const sh = shape ?? c.fadeShape;
  const d = live.decks[deck];
  const air = d.playing && !d.private;
  if (kind !== "in" && !air) return;
  // A second press while it is already going there: at once.
  const to = kind === "in" ? 1 : kind === "out" ? 0 : c.fadeTo;
  const again = kind === "out" && d.fade?.to === 0;
  const then: FadeEnd = kind === "out" ? "stop" : "stay";
  send({ op: "fade", deck, to, sec: again ? 0.15 : c.fadeSec, soft: sh.soft, bend: sh.bend, then, start: kind === "in" });
}

export function setCross(value: number): void {
  const v = Math.max(-1, Math.min(1, value));
  useConsole.getState().send({ op: "cross", value: Math.abs(v) < 0.02 ? 0 : v });
}

/** Automatic crossfade; pressed again while it moves, it stops where it is. */
export function autoCross(to?: number): void {
  const { live, send } = useConsole.getState();
  if (live.crossTo !== null && (to === undefined || live.crossTo === to)) {
    send({ op: "crossHold" });
    return;
  }
  send({ op: "crossTo", to: to ?? (live.cross > 0 ? -1 : 1), sec: consoleSettings().crossSec });
}

export function togglePrelisten(t: T, deck: number): void {
  const { live, slots, send } = useConsole.getState();
  if (!slots[deck]) return;
  if (!useSettings.getState().settings.prelistenDevice) {
    toast(t("Choose first where to pre-listen: the headphones output is in the mixer."));
    return;
  }
  send({ op: "prelisten", deck, on: !live.decks[deck].prelisten });
}

export function setSpeed(deck: number, speed: number): void {
  useConsole.getState().setParams(deck, { speed: Math.max(0.5, Math.min(1.5, Math.round(speed * 1000) / 1000)) });
}

/** Loop: off if it is on, else the last seconds that were heard. */
export function toggleLoop(deck: number): void {
  const { live, slots, send } = useConsole.getState();
  if (!slots[deck]) return;
  if (live.decks[deck].loop) send({ op: "loop", deck, points: null });
  else send({ op: "loopLast", deck, sec: consoleSettings().loopSec });
}

/** IN and OUT of the loop taken by hand, at the play position. */
const loopStart: (number | null)[] = [null, null, null, null];
export function loopIn(deck: number): void {
  const { live, send } = useConsole.getState();
  const d = live.decks[deck];
  if (!d.path) return;
  loopStart[deck] = d.pos;
  useUi.getState().setLoopIn(deck, d.pos);
  if (d.loop && d.loop[1] > d.pos + 0.1) send({ op: "loop", deck, points: [d.pos, d.loop[1]] });
}
export function loopOut(t: T, deck: number): void {
  const { live, send } = useConsole.getState();
  const d = live.decks[deck];
  if (!d.path) return;
  const a = loopStart[deck] ?? d.loop?.[0] ?? null;
  if (a === null || d.pos <= a + 0.1) {
    toast(t("Press IN first, then OUT further on."));
    return;
  }
  loopStart[deck] = null;
  useUi.getState().setLoopIn(deck, null);
  send({ op: "loop", deck, points: [a, d.pos] });
}

/** Output and side belong to the deck, not to the track: they stay when another track is loaded. */
export function setDeckOutput(deck: number, output: string | null): void {
  if (isLocked()) return;
  setConsole({ outputs: put(consoleSettings().outputs, deck, output) });
  useConsole.getState().setParams(deck, { output });
}
export function setDeckSide(deck: number, side: Side): void {
  setConsole({ sides: put(consoleSettings().sides, deck, side) });
  useConsole.getState().setParams(deck, { side });
}
export function setKeepPitch(deck: number, on: boolean): void {
  setConsole({ keepPitch: put(consoleSettings().keepPitch, deck, on) });
  useConsole.getState().setParams(deck, { keepPitch: on });
}

export function setDeckCount(t: T, n: 2 | 4): void {
  if (isLocked()) return;
  const { live, unload, slots } = useConsole.getState();
  if (n === 2) {
    if ([2, 3].some((i) => live.decks[i].playing || live.decks[i].pausedByAll)) {
      toast(t("Decks C and D are playing: stop them before hiding them."));
      return;
    }
    [2, 3].forEach((i) => slots[i] && unload(i));
    if (useUi.getState().deck > 1) useUi.getState().selectDeck(0);
  }
  setConsole({ decks: n });
}

/** Writes the settings of the deck in its track of the cue list. Undo brings the track back. */
export function saveToTrack(t: T, deck: number): void {
  const { slots, live } = useConsole.getState();
  const s = slots[deck];
  if (!s?.trackId || isLocked()) return;
  const doc = useDoc.getState();
  if (!doc.tracks.some((x) => x.id === s.trackId)) {
    toast(t("This track is no longer in the cue list."));
    return;
  }
  doc.patchTrack(s.trackId, trackPatch(s, live.decks[deck].loop));
  toast(t("Saved in the cue list: volume, pan, equalizer, start, volume curve and loop. Undo with {key}.", { key: modText("Z") }));
}

/**
 * A track that plays in Show mode moves onto a deck without a hole: the deck starts at the same point, then the one of
 * Show mode fades out quickly.
 */
export async function bringFromShow(t: T, trackId: string): Promise<void> {
  const doc = useDoc.getState();
  const track = doc.tracks.find((x) => x.id === trackId);
  const voice = doc.live.voices.find((v) => v.trackId === trackId && v.fading !== "out");
  if (!track?.file || !voice) return;
  const { slots, live, load, send } = useConsole.getState();
  const to = freeDeck(slots, live, consoleSettings().decks);
  if (to === null) {
    toast(t("All the decks are playing: stop one before loading another track."));
    return;
  }
  if (!canLoad(t, to)) return;
  try {
    await load(to, slotFromTrack(track, trackLength(track), to));
    const now = useDoc.getState().live.voices.find((v) => v.trackId === trackId && v.fading !== "out");
    if (!now) return;
    send({ op: "seek", deck: to, sec: now.positionSec + (now.paused ? 0 : 0.12) });
    if (!now.paused) {
      // The crossfader must not hide it.
      const side = consoleSettings().sides[to];
      const { cross } = useConsole.getState().live;
      const others = useConsole.getState().live.decks.some((d, i) => i !== to && d.playing && !d.private);
      if (!others && side !== "thru") setCross(side === "a" ? Math.min(cross, 0) : Math.max(cross, 0));
      send({ op: "play", decks: [to] });
    }
    await api.engineStopTrack(trackId);
    useUi.getState().selectDeck(to);
  } catch (e) {
    fail(t, track.file.name)(e);
  }
}
