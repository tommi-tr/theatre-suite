import { beforeEach, describe, expect, it } from "vitest";
import { DeckSim } from "./deckSim";
import { crossGains, newDeckParams, type Side } from "./decks";

let sim: DeckSim;
const run = (sec: number) => {
  for (let i = 0; i < Math.round(sec / 0.02); i++) sim.tick(0.02);
  return sim.live;
};
const load = (deck: number, side: Side, more = {}) => sim.send({ op: "load", deck, path: `/${deck}.wav`, params: { ...newDeckParams(), side }, ...more });

beforeEach(() => {
  sim = new DeckSim(4, () => ({ duration: 20, peaks: [0.5, 0.5] }));
  load(0, "a");
  load(1, "b");
});

describe("live decks (preview)", () => {
  it("play several at once, each at its own speed", () => {
    sim.send({ op: "params", deck: 1, params: { ...newDeckParams(), speed: 0.5 } });
    sim.send({ op: "play", decks: [0, 1] });
    const { decks } = run(4);
    expect(decks[0].pos).toBeCloseTo(4, 1);
    expect(decks[1].pos).toBeCloseTo(2, 1);
  });

  it("go around the loop and stop at the end", () => {
    sim.send({ op: "loop", deck: 0, points: [2, 4] });
    sim.send({ op: "play", decks: [0, 1] });
    const { decks } = run(21);
    expect(decks[0].pos).toBeGreaterThanOrEqual(2);
    expect(decks[0].pos).toBeLessThan(4);
    expect(decks[1]).toMatchObject({ playing: false, pos: 0 });
  });

  it("fade out, then stop at the start with the level back", () => {
    sim.send({ op: "play", decks: [0] });
    run(1);
    sim.send({ op: "fade", deck: 0, to: 0, sec: 1, soft: true, bend: 0, then: "stop" });
    expect(run(0.5).decks[0].level).toBeCloseTo(0.5, 1);
    expect(run(0.6).decks[0]).toMatchObject({ playing: false, pos: 0, level: 1, fade: null });
  });

  it("crossfade by themselves: the waiting deck starts, the other pauses", () => {
    sim.send({ op: "cross", value: -1 });
    sim.send({ op: "play", decks: [0] });
    sim.send({ op: "crossTo", to: 1, sec: 1 });
    expect(run(0.5).decks.map((d) => d.playing)).toEqual([true, true, false, false]);
    const end = run(0.6);
    expect(end.cross).toBe(1);
    expect(end.decks.map((d) => d.playing)).toEqual([false, true, false, false]);
  });

  it("pre-listen privately, and give the position back", () => {
    sim.send({ op: "seek", deck: 0, sec: 5 });
    sim.send({ op: "prelisten", deck: 0, on: true });
    expect(run(2).decks[0]).toMatchObject({ private: true, playing: true });
    expect(run(0.02).main[0]).toBe(0);
    sim.send({ op: "prelisten", deck: 0, on: false });
    expect(sim.live.decks[0]).toMatchObject({ private: false, playing: false, pos: 5 });
  });

  it("pause all, then go on", () => {
    sim.send({ op: "play", decks: [0, 1] });
    run(1);
    sim.send({ op: "pauseAll" });
    expect(run(1)).toMatchObject({ pausedAll: true });
    sim.send({ op: "pauseAll" });
    expect(run(1).decks[1].pos).toBeCloseTo(2, 1);
  });

  it("crossfader: the sides are full at the ends", () => {
    for (const law of ["smooth", "linear", "full", "cut"] as const) {
      expect(crossGains(law, -1)).toEqual([1, 0]);
      expect(crossGains(law, 1)).toEqual([0, 1]);
    }
    expect(crossGains("full", 0)).toEqual([1, 1]);
    expect(crossGains("smooth", 0)[0]).toBeCloseTo(Math.SQRT1_2, 6);
  });
});
