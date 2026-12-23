import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Projector, type LiveStatus, type ProjectorHost } from "./projector";
import { settle, syncStack, videoClock, videoEnvelope } from "./stack";
import type { DrawItem, LayerState, OutState } from "./state";
import { image, sampleShow, video } from "./sample";
import { newStep } from "./defaults";

const labels = { now: "", next: "", black: "", safety: "", end: "" };

describe("projector", () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  const make = (show = sampleShow(), live?: ProjectorHost["live"]) => {
    const sent: Record<string, OutState[]> = {};
    const p = new Projector(show, { send: (o, s) => (sent[o] ??= []).push(s), urlOf: (s) => (s === "safety" ? null : `u/${s.id}`), labels, live });
    return { p, sent, last: (o: string) => sent[o]!.at(-1)! };
  };

  it("sends every open screen its state, with the next picture to load", () => {
    const { p, last } = make();
    p.setOpen(["main", "side"]);
    p.go();
    expect(last("main").layers.background!.item).toMatchObject({ id: "a", url: "u/a" });
    expect(last("main").preload.map((i) => i.id)).toEqual(["v"]);
    p.go();
    // The sound comes from one window only.
    expect([last("main").audio, last("side").audio]).toEqual([true, false]);
    expect(p.outState("main", true)!.audio).toBe(false);
    p.setOpen([]);
    expect(p.outState("main", true)!.audio).toBe(true);
  });

  it("gives the steps that come by themselves on time", () => {
    const { p } = make();
    p.playStep("g1");
    vi.advanceTimersByTime(4900);
    expect(p.getState().current).toBe("g1");
    vi.advanceTimersByTime(200);
    expect(p.getState().current).toBe("g3");
    p.togglePause();
    vi.advanceTimersByTime(60_000);
    expect(p.getState().current).toBe("g3");
    p.togglePause();
    vi.advanceTimersByTime(5100);
    expect(p.getState().current).toBe("g1");
    p.dispose();
    vi.advanceTimersByTime(60_000);
    expect(p.getState().current).toBe("g1");
  });

  it("drives a live presentation with the GO and leaves it at the end", async () => {
    const show = { ...sampleShow(), entries: [newStep("live", "P", { id: "live", live: { path: "a.pptx" } }), image("after")] };
    let slide = 0;
    const calls: string[] = [];
    const status = (): LiveStatus => ({ running: true, slide, count: 2, done: slide > 2 });
    const { p } = make(show, {
      start: async (path) => (calls.push(`start ${path}`), (slide = 1), status()),
      command: async (op) => (calls.push(op), op === "next" && slide++, op === "previous" && slide--, status()),
      stop: async () => void calls.push("stop"),
    });
    p.go();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.getState().live).toMatchObject({ status: "running", slide: 1, count: 2 });
    p.go();
    p.go(); // Too soon: PowerPoint is still moving.
    await vi.advanceTimersByTimeAsync(0);
    expect(p.getState().live!.slide).toBe(2);
    p.back();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.getState().live!.slide).toBe(1);
    p.setBlack(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.at(-1)).toBe("black");
    p.go();
    await vi.advanceTimersByTimeAsync(0);
    p.go();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.getState().current).toBe("after");
    expect(p.getState().live).toBeNull();
    expect(calls.at(-1)).toBe("stop");
  });

  it("says when PowerPoint is not there, and the GO goes on", async () => {
    const show = { ...sampleShow(), entries: [newStep("live", "P", { id: "live", live: { path: "a.pptx" } }), image("after")] };
    const { p } = make(show);
    p.go();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.getState().live).toMatchObject({ status: "failed" });
    p.go();
    expect(p.getState().current).toBe("after");
  });

  it("an edit reaches the screens without a transition", () => {
    const show = sampleShow();
    const { p, last } = make(show);
    p.setOpen(["main"]);
    p.go();
    const key = last("main").layers.background!.key;
    p.setShow({ ...show, entries: show.entries.map((e) => (e.id === "a" ? { ...image("a"), look: { ...image("a").look, scale: 2 } } : e)) });
    expect(last("main").layers.background).toMatchObject({ key, item: { look: { scale: 2 } } });
  });
});

describe("stack", () => {
  const item = (id: string): DrawItem => ({ id, kind: "video", layer: "background", url: id, width: 1, height: 1, look: image("x").look, color: { brightness: 0, contrast: 0, temperature: 0, saturation: 0 } });
  const layer = (key: number, id: string | null): LayerState => ({ key, item: id ? item(id) : null, transition: { type: "dissolve", duration: 1 }, at: 0 });
  let n = 0;
  const uid = () => ++n;

  it("the element loaded in advance is the one that goes on screen", () => {
    n = 0;
    let s = syncStack([], layer(1, "a"), [item("b")], uid);
    const waiting = s.find((e) => e.key === null)!.uid;
    s = syncStack(s, layer(2, "b"), [item("c")], uid);
    expect(s.filter((e) => e.key !== null).map((e) => [e.item!.id, e.uid])).toEqual([["a", 1], ["b", waiting]]);
    s = settle(s, waiting);
    expect(s.map((e) => e.item!.id)).toEqual(["b", "c"]);
  });

  it("the same step again is a new element, an edit is not", () => {
    n = 0;
    const s = syncStack([], layer(1, "a"), [], uid);
    expect(syncStack(s, layer(1, "a"), [], uid)[0]!.uid).toBe(1);
    expect(syncStack(s, layer(2, "a"), [], uid)).toHaveLength(2);
    expect(syncStack(s, null, [], uid)).toEqual([]);
  });

  it("quick GOs do not pile up", () => {
    let s = syncStack([], layer(1, "a"), [], uid);
    for (let k = 2; k < 9; k++) s = syncStack(s, layer(k, `s${k}`), [], uid);
    expect(s).toHaveLength(3);
  });

  it("a cleared layer ends empty", () => {
    let s = syncStack([], layer(1, "a"), [], uid);
    s = syncStack(s, layer(2, null), [], uid);
    s = settle(s, s.at(-1)!.uid);
    expect(s.map((e) => e.item)).toEqual([null]);
  });

  it("video clock and fades", () => {
    const p = { ...video("v").play!, in: 2, out: 8 };
    expect(videoClock(p, 10, 3)).toEqual({ position: 5, over: false, left: 3 });
    expect(videoClock(p, 10, 7)).toEqual({ position: 8, over: true, left: 0 });
    expect(videoClock({ ...p, end: "loop" }, 10, 7).position).toBe(3);
    expect(videoClock({ ...p, out: null }, 0, 7).left).toBeNull();
    expect(videoEnvelope({ fadeIn: 2, fadeOut: 2, end: "black" }, 1, 10)).toEqual({ sound: 0.5, picture: 1 });
    expect(videoEnvelope({ fadeIn: 0, fadeOut: 2, end: "black" }, 5, 1)).toEqual({ sound: 0.5, picture: 0.5 });
    expect(videoEnvelope({ fadeIn: 0, fadeOut: 0, end: "hold" }, 5, 0)).toEqual({ sound: 0, picture: 1 });
  });
});
