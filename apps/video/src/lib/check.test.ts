import { describe, expect, it } from "vitest";
import { newGroup, newShow, newStep, type MonitorInfo, type Show, type Step } from "@theatre-suite/projection";
import { codecText, issuesOf, type Facts, type FileFacts } from "./check";

const t = (s: string, v?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v?.[k] ?? k));
const mon = (current: boolean): MonitorInfo => ({ name: current ? "PC" : "Proj", width: 1920, height: 1080, x: 0, y: 0, scale: 1, primary: current, current });
const video = (id: string): Step => newStep("video", id, { id, video: { path: `video/${id}.mp4`, sha256: "aaa", duration: 5, width: 1, height: 1 } });
const show = (entries: Show["entries"]): Show => ({ ...newShow("x"), entries });
const file = (id: string, extra: Partial<FileFacts> = {}): FileFacts => ({ path: `video/${id}.mp4`, kind: "video", steps: [id], there: true, plays: true, codec: "avc1", sha256: "aaa", ...extra });
const facts = (files: FileFacts[], extra: Partial<Facts> = {}): Facts => ({ files, monitors: [mon(true), mon(false)], powerpoint: true, changedSlides: [], ...extra });
const kinds = (s: Show, f: Facts) => issuesOf(t, s, f).map((i) => i.kind);

describe("check everything", () => {
  it("says nothing when all is in order", () => {
    expect(kinds(show([video("a")]), facts([file("a")]))).toEqual([]);
  });

  it("puts what stops the show first", () => {
    const s = show([video("a"), video("b"), video("c"), newStep("image", "empty", { id: "e" })]);
    expect(kinds(s, facts([file("a", { sha256: "bbb" }), file("b", { there: false, plays: false }), file("c", { plays: false, codec: "apch" })], { monitors: [mon(true)] }))).toEqual(["missing", "unplayable", "changed", "empty", "monitor"]);
  });

  it("explains the videos of phones and of editing", () => {
    expect(codecText(t, "hvc1", "a.mp4")).toContain("HEVC");
    expect(codecText(t, "apch", "a.mov")).toContain("ProRes");
    expect(codecText(t, null, "a.mkv")).toContain("MKV");
    expect(kinds(show([video("a")]), facts([file("a", { codec: "hev1" })]))).toEqual(["risky"]);
  });

  it("live PowerPoint needs PowerPoint, changed presentations are told", () => {
    const live = newStep("live", "L", { id: "l", live: { path: "a.pptx", sha256: "" } } as Partial<Step>);
    const g = newGroup("P", [newStep("color", "s", { id: "s" })], { id: "g", source: { type: "pptx", path: "a.pptx", sha256: "" } });
    const f: FileFacts = { path: "a.pptx", kind: "live", steps: ["l"], there: true, plays: true, codec: null, sha256: null };
    expect(kinds(show([live, g]), facts([f], { powerpoint: false, changedSlides: ["g"] }))).toEqual(["powerpoint", "slides"]);
  });

  it("an empty show is only a hint", () => {
    expect(kinds(show([]), facts([]))).toEqual(["nosteps"]);
  });
});
