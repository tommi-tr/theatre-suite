import { describe, expect, it } from "vitest";
import { emptyLive, newDeckParams } from "../lib/decks";
import { freeDeck, slotFromTrack, trackPatch, type Slot } from "./decks";
import { sanitize } from "./settings";
import { newTrack } from "./types";

const track = {
  ...newTrack("t"),
  file: { path: "/a.wav", name: "a.wav", relativePath: null, durationSec: 100 },
  inSec: 5,
  outSec: 90,
  volumeDb: -4,
  pan: 0.3,
  markers: [20],
  envelope: [{ t: 5, v: 0, b: 0.4 }, { t: 9, v: 1 }],
  loop: { inSec: 30, outSec: 40 },
  loopOn: true,
};
const slot = (): Slot => ({ ...slotFromTrack(track, 100, 0), loading: false });

describe("from the cue list to a deck", () => {
  it("brings start, end, volume, curve, loop and markers", () => {
    expect(slot()).toMatchObject({ cue: 5, out: 90, loop: [30, 40], points: [20], envelope: track.envelope, params: { volumeDb: -4, pan: 0.3, side: "a", speed: 1 } });
  });

  it("leaves out what the track ignores", () => {
    const s = slotFromTrack({ ...track, ignoreCut: true, ignoreEnvelope: true, ignoreLoop: true }, 100, 1);
    expect(s).toMatchObject({ cue: 0, out: null, envelope: [], loop: [0, 100], params: { side: "b" } });
  });

  it("never touches the track itself", () => {
    const s = slot();
    s.params.eq[0] = 9;
    s.envelope[0].v = 1;
    expect(track.eq[0]).toBe(0);
    expect(track.envelope[0].v).toBe(0);
  });

  it("goes back to the track only what Show mode has", () => {
    const s = slot();
    s.params = { ...s.params, gainDb: 3, speed: 1.2, low: -60, sweep: 0.5 };
    const p = trackPatch(s, null);
    expect(p).toMatchObject({ volumeDb: -1, inSec: 5, loopOn: false });
    expect(p).not.toHaveProperty("speed");
    expect(p).not.toHaveProperty("loop");
    expect(trackPatch(s, [1, 2])).toMatchObject({ loopOn: true, loop: { inSec: 1, outSec: 2 } });
  });

  it("chooses an empty deck, then a still one, never one that plays", () => {
    const live = emptyLive(4);
    expect(freeDeck([slot(), null, null, null], live, 2)).toBe(1);
    live.decks[0].playing = true;
    expect(freeDeck([slot(), slot(), null, null], live, 2)).toBe(1);
    live.decks[1].pausedByAll = true;
    expect(freeDeck([slot(), slot(), null, null], live, 2)).toBeNull();
    expect(freeDeck([slot(), slot(), null, null], live, 4)).toBe(2);
  });
});

describe("settings", () => {
  it("start from the defaults and correct what is strange", () => {
    const s = sanitize({ console: { decks: 3, outputs: ["X", 4], sides: ["b"], crossSec: 999, law: "?" }, prepared: [{ path: "/a.wav", level: 7, params: { speed: "fast", output: "Y" } }, { id: "z" }], tonePresets: [{ name: "Mine", set: {} }, 3] });
    expect(s.console).toMatchObject({ decks: 2, outputs: ["X", null, null, null], sides: ["b", "b", "a", "b"], crossSec: 60, law: "smooth" });
    expect(s.prepared).toHaveLength(1);
    expect(s.prepared[0]).toMatchObject({ level: 1, group: true, params: { ...newDeckParams(), output: "Y" } });
    expect(s.tonePresets[0]).toMatchObject({ name: "Mine", set: { eq: [0, 0, 0, 0, 0], eqFreqs: null } });
  });

  it("read back what they write", () => {
    const s = sanitize({ console: { decks: 4 }, prelistenDevice: "Cuffie" });
    expect(sanitize(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});
