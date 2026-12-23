import { describe, expect, it } from "vitest";
import { PRESETS, bendFor, dbToPos, envelopeAt, fadeCourse, flatTone, freqToX, isFlat, posToDb, responseDb, sameTone, shapeId, sweepCuts, xToFreq } from "./tone";

describe("tone", () => {
  it("draws a flat line when nothing is touched", () => {
    for (const f of [30, 500, 12000]) expect(responseDb(flatTone(), f)).toBeCloseTo(0, 5);
    expect(isFlat(flatTone())).toBe(true);
  });

  it("draws every point at its own height", () => {
    const s = { ...flatTone(), eq: [0, 0, 6, 0, 0] as [number, number, number, number, number] };
    expect(responseDb(s, 910)).toBeCloseTo(6, 1);
    expect(Math.abs(responseDb(s, 60))).toBeLessThan(0.5);
    expect(responseDb({ ...flatTone(), eq: [-9, 0, 0, 0, 0] }, 20)).toBeLessThan(-7);
  });

  it("cuts lows and highs 3 dB down at the chosen frequency and steeply after it", () => {
    const s = flatTone();
    s.tone.lowCut = 400;
    s.tone.highCut = 3000;
    expect(responseDb(s, 400)).toBeCloseTo(-3, 0);
    expect(responseDb(s, 3000)).toBeCloseTo(-3, 0);
    expect(responseDb(s, 100)).toBeLessThan(-40);
  });

  it("recognises each ready-made sound, and only it", () => {
    for (const a of PRESETS) {
      expect(isFlat(a.set)).toBe(false);
      expect(PRESETS.filter((b) => sameTone(a.set, b.set)).map((b) => b.id)).toEqual([a.id]);
      // In order from low to high, or the points could not be dragged.
      const f = a.set.eqFreqs;
      if (f) expect([...f].sort((x, y) => x - y)).toEqual(f);
    }
  });

  it("goes from the frequency to the drawing and back", () => {
    for (const f of [20, 440, 20000]) expect(xToFreq(freqToX(f))).toBeCloseTo(f, 3);
    expect(sweepCuts(0)).toEqual({ lowCut: 0, highCut: 0 });
    expect(sweepCuts(-1).highCut).toBeCloseTo(120, 3);
    expect(sweepCuts(1).lowCut).toBeCloseTo(6000, 3);
  });
});

describe("fades", () => {
  it("start at 0, end at 1 and always go forward, whatever the bend", () => {
    for (const soft of [true, false])
      for (const bend of [-1, -0.4, 0, 0.7, 1]) {
        expect(fadeCourse(0, { soft, bend })).toBe(0);
        expect(fadeCourse(1, { soft, bend })).toBe(1);
        let prev = 0;
        for (let i = 1; i <= 50; i++) {
          const v = fadeCourse(i / 50, { soft, bend });
          expect(v).toBeGreaterThanOrEqual(prev);
          prev = v;
        }
      }
  });

  it("bend to pass where the mouse is", () => {
    for (const soft of [true, false]) for (const c of [0.2, 0.5, 0.8]) expect(fadeCourse(0.5, { soft, bend: bendFor(c, soft) })).toBeCloseTo(c, 1);
    expect(shapeId({ soft: true, bend: 0 })).toBe("soft");
    expect(shapeId({ soft: false, bend: 0.3 })).toBeNull();
  });

  it("read the volume curve between two points", () => {
    const pts = [{ t: 2, v: 0 }, { t: 4, v: 1 }];
    expect([envelopeAt([], 5), envelopeAt(pts, 0), envelopeAt(pts, 3), envelopeAt(pts, 9)]).toEqual([1, 0, 0.5, 1]);
    expect(envelopeAt([{ t: 2, v: 0, b: 1 }, { t: 4, v: 1 }], 3)).toBeGreaterThan(0.7);
  });

  it("faders: 0 dB, silence and back", () => {
    expect(posToDb(0)).toBe(-60);
    expect(posToDb(dbToPos(0))).toBe(0);
    expect(posToDb(100)).toBe(10);
  });
});
