import { describe, expect, it } from "vitest";
import { autoNext, back, currentCue, EMPTY_SCENE, go, goMeans, nextStep, pause, play, previousStep, recall, reconcile, remaining, resume, sceneOf, seek, startState, stepLength, tick } from "./playback";
import { image, sampleShow, video } from "./sample";
import { newStep } from "./defaults";
import type { Group } from "./types";

const show = sampleShow();
const bg = (s: ReturnType<typeof startState>, o = "main") => s.outputs[o]!.background?.step ?? null;

describe("order", () => {
  it("goes through groups and passes over skipped steps", () => {
    expect(nextStep(show, null)).toBe("a");
    expect(nextStep(show, "g1")).toBe("g3");
    expect(nextStep(show, "z")).toBeNull();
    expect(previousStep(show, "g3")).toBe("g1");
    expect(previousStep(show, "a")).toBeNull();
  });
});

describe("GO", () => {
  it("puts the standby on screen and prepares the next", () => {
    let s = startState(show);
    expect([s.current, s.standby]).toEqual([null, "a"]);
    s = go(show, s, 1000);
    expect([s.current, s.standby, bg(s)]).toEqual(["a", "v", "a"]);
    expect(s.outputs.main!.background!.at).toBe(1000);
  });

  it("keeps the background under the titles, and the next background clears them", () => {
    let s = play(show, startState(show), "v", 0);
    s = play(show, s, "t1", 1000);
    expect(bg(s)).toBe("v");
    expect(s.outputs.main!.titles!.step).toBe("t1");
    s = play(show, s, "z", 2000);
    expect(s.outputs.main!.titles).toMatchObject({ step: null, by: "z" });
    // Unless the step says to keep them.
    const keep = { ...show, entries: show.entries.map((e) => (e.id === "z" ? { ...e, keepAbove: true } : e)) } as typeof show;
    s = play(keep, play(keep, startState(keep), "t1", 0), "z", 1);
    expect(s.outputs.main!.titles!.step).toBe("t1");
  });

  it("a black step on the titles only clears the titles", () => {
    const sh = { ...show, entries: [...show.entries, newStep("black", "off", { id: "off", layer: "titles" })] };
    let s = play(sh, startState(sh), "v", 0);
    s = play(sh, play(sh, s, "t1", 1), "off", 2);
    expect(bg(s)).toBe("v");
    expect(s.outputs.main!.titles!.step).toBeNull();
  });

  it("a step for one screen leaves the other as it is", () => {
    const sh = { ...show, entries: [image("a"), image("only", { outputs: ["side"] })] };
    const s = go(sh, go(sh, startState(sh), 0), 1);
    expect(bg(s, "main")).toBe("a");
    expect(bg(s, "side")).toBe("only");
  });

  it("stops at the end", () => {
    const s = play(show, startState(show), "z", 0);
    expect(goMeans(s)).toBe("nothing");
    expect(go(show, s, 1)).toBe(s);
  });

  it("goes back to the step before, and the GO repeats what was left", () => {
    let s = play(show, startState(show), "v", 0);
    s = back(show, s, 1);
    expect([s.current, s.standby]).toEqual(["a", "v"]);
    expect(back(show, s, 2)).toBe(s);
  });
});

describe("by itself", () => {
  it("a slideshow turns until the GO, which leaves it", () => {
    let s = play(show, startState(show), "g1", 0);
    expect(s.standby).toBe("p1");
    expect(s.followAt).toBe(5000);
    expect(tick(show, s, 4999)).toBe(s);
    s = tick(show, s, 5000);
    expect(s.current).toBe("g3");
    s = tick(show, s, 10000);
    expect(s.current).toBe("g1");
    expect(go(show, s, 11000).current).toBe("p1");
  });

  it("without the loop it stops on the last step", () => {
    let s = play(show, startState(show), "p1", 0);
    expect(s.standby).toBe("p2");
    s = tick(show, s, 4000);
    expect([s.current, s.followAt]).toEqual(["p2", null]);
  });

  it("follows at the end of a video, or some seconds after", () => {
    const v = video("v", 10, { follow: { when: "end", seconds: 1 } });
    v.play = { ...v.play!, in: 2, out: 8, speed: 2 };
    const sh = { ...show, entries: [v, image("b", { follow: { when: "after", seconds: 3 } }), image("c")] };
    expect(stepLength(v)).toBe(3);
    expect(autoNext(sh, "v")).toEqual({ step: "b", after: 4 });
    expect(autoNext(sh, "b")).toEqual({ step: "c", after: 3 });
    // A loop has no end.
    v.play = { ...v.play, end: "loop" };
    expect(autoNext(sh, "v")).toBeNull();
  });

  it("a video in a slideshow is seen to its end", () => {
    const sh = { ...show, entries: [{ ...(show.entries[4] as Group), steps: [video("x", 20), image("y")] }] };
    expect(autoNext(sh, "x")).toEqual({ step: "y", after: 20 });
  });

  it("a slideshow with one step stays on it", () => {
    const sh = { ...show, entries: [{ ...(show.entries[4] as Group), steps: [image("y")] }] };
    expect(autoNext(sh, "y")).toEqual({ step: "y", after: 5 });
  });
});

describe("time", () => {
  it("a pause moves everything forward", () => {
    let s = play(show, startState(show), "g1", 0);
    s = pause(s, 2000);
    expect(tick(show, s, 9000)).toBe(s);
    s = resume(s, 12000);
    expect(s.followAt).toBe(15000);
    expect(currentCue(s)!.at).toBe(10000);
  });

  it("the GO takes out of the pause", () => {
    const s = go(show, pause(play(show, startState(show), "a", 0), 1), 5);
    expect(s.paused).toBeNull();
  });

  it("counts what is left and jumps inside a video", () => {
    let s = play(show, startState(show), "v", 1000);
    const step = show.entries[1] as ReturnType<typeof video>;
    expect(remaining(step, currentCue(s)!.at, s, 4000)).toBe(7);
    s = seek(show, s, 9, 4000);
    expect(remaining(step, currentCue(s)!.at, s, 4000)).toBe(1);
  });
});

describe("editing while projecting", () => {
  it("keeps what is still there and forgets the rest", () => {
    const s = play(show, startState(show), "a", 0);
    expect(reconcile(show, s)).toBe(s);
    const less = { ...show, entries: show.entries.slice(1) };
    const r = reconcile(less, s);
    expect(r.current).toBeNull();
    expect(bg(r)).toBeNull();
    expect(r.standby).toBe("v");
  });
});

describe("going back to a scene", () => {
  it("puts back every layer, and leaves alone the ones that did not change", () => {
    let s = play(show, startState(show), "a", 0);
    s = play(show, s, "t1", 1000);
    const scene = sceneOf(s);
    const title = play(show, s, "t2", 2000);
    const back1 = recall(show, title, scene, 3000);
    expect(back1.outputs.main!.titles).toMatchObject({ step: "t1", by: "t1", at: 3000 });
    // The background never moved: a video there would go on without a jump.
    expect(back1.outputs.main!.background).toBe(title.outputs.main!.background);
    expect([back1.current, back1.standby]).toEqual(["t1", "t2"]);
    const other = play(show, s, "z", 2000);
    const back2 = recall(show, other, scene, 3000);
    expect([bg(back2), back2.outputs.main!.titles!.step]).toEqual(["a", "t1"]);
  });

  it("clears the screens with an empty scene, and forgets steps that are gone", () => {
    const s = play(show, play(show, startState(show), "a", 0), "t1", 1000);
    const c = recall(show, s, EMPTY_SCENE, 2000);
    expect(c.outputs.main).toMatchObject({ background: { step: null, by: null }, titles: { step: null }, overlay: null });
    expect([c.current, c.standby, c.followAt]).toEqual([null, "a", null]);
    const less = { ...show, entries: show.entries.filter((e) => e.id !== "t1") };
    const r = recall(less, c, sceneOf(s), 3000);
    expect([bg(r), r.outputs.main!.titles!.step, r.current]).toEqual(["a", null, null]);
  });

  it("starts the slideshow and the live presentation again when they come back", () => {
    const s = play(show, startState(show), "p1", 0);
    const r = recall(show, play(show, s, "z", 1000), sceneOf(s), 5000);
    expect(r.followAt).toBe(9000);
    const live = { ...show, entries: [newStep("live", "ppt", { id: "ppt", live: { path: "x.pptx" } }), ...show.entries] };
    const on = { ...play(live, startState(live), "ppt", 0), live: { step: "ppt", status: "running" as const, slide: 3, count: 5 } };
    expect(recall(live, on, sceneOf(on), 1).live).toBe(on.live);
    expect(recall(live, play(live, on, "a", 1), sceneOf(on), 2).live).toMatchObject({ step: "ppt", status: "starting" });
  });
});
