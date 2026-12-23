import { beforeEach, describe, expect, it } from "vitest";
import type { ItemRef } from "../model/gos";
import { DEMO_GOS, DEMO_VIDEO_ID, demoCueFields, putDemoSources } from "../lib/demoShow";
import { DEMO_PATH } from "../model/demo";
import { newShow } from "../model/show";
import { resetRun, useRun } from "../show/run";
import { useDoc } from "./doc";
import { useLibrary } from "./library";
import { nextOnScreen, NoVideoShow, runVideo, screensState, startStage, useStage } from "./stage";

const ref = (itemId: string): ItemRef => ({ sourceId: DEMO_VIDEO_ID, itemId });
const play = (goId: string, step: string) => runVideo({ kind: "videoPlay", goId, actionId: `${goId}v`, ref: ref(step) });
const act = (goId: string, what: "next" | "previous" | "clear") => runVideo({ kind: "videoDo", goId, actionId: `${goId}v`, do: what });
const undo = (goId: string, step: string | null = null) => runVideo({ kind: "videoBack", goId, ref: step ? ref(step) : null });
const on = () => useStage.getState().projector!.getState().current;
const same = (s: string) => s;

describe("the screens follow the GOs", () => {
  beforeEach(async () => {
    putDemoSources();
    useDoc.getState().load({ ...newShow("La locandiera", () => "id1"), ...demoCueFields() } as never, { filePath: DEMO_PATH, dirty: false });
    await useLibrary.getState().reload();
    resetRun(DEMO_GOS);
    return startStage(same);
  });

  it("puts a step on, and Indietro brings back what was there", async () => {
    expect(on()).toBeNull();
    await play("a", "lettera");
    await play("b", "tempesta");
    expect(on()).toBe("tempesta");
    expect(useRun.getState().onScreen).toBe("tempesta");
    await undo("b", "lettera");
    expect(on()).toBe("lettera");
    await undo("a");
    expect(on()).toBeNull();
  });

  it("goes on in the order of Video, also after clearing the screens", async () => {
    await play("a", "lettera");
    await act("b", "next");
    expect(on()).toBe("tempesta");
    await act("c", "clear");
    expect(on()).toBeNull();
    await act("d", "next");
    expect(on()).toBe("ritratto");
    // Two Indietro: the empty screen, then the storm, and "next" is again the portrait.
    await undo("d");
    expect(on()).toBeNull();
    await undo("c");
    expect(on()).toBe("tempesta");
    await act("e", "next");
    expect(on()).toBe("ritratto");
    await act("f", "previous");
    expect(on()).toBe("tempesta");
  });

  it("after a restart Indietro puts on the step given before", async () => {
    await undo("unknown", "locanda");
    expect(on()).toBe("locanda");
  });

  it("covers the screens in an emergency and uncovers them after", async () => {
    const st = () => useStage.getState().projector!.getState();
    await play("a", "tempesta");
    await runVideo({ kind: "videoPause", paused: true });
    expect(st().paused).not.toBeNull();
    await runVideo({ kind: "videoEmergency", on: true });
    expect([st().safety, st().volume, useRun.getState().safety]).toEqual([true, 0, true]);
    await runVideo({ kind: "videoEmergency", on: false });
    expect([st().safety, st().volume, st().paused, st().current]).toEqual([false, 1, null, "tempesta"]);
  });

  it("a GO with a picture takes the blank image away", async () => {
    useStage.getState().projector!.setSafety(true);
    await play("a", "locanda");
    expect(useStage.getState().projector!.getState().safety).toBe(false);
  });

  it("without a Video file only a GO that wants a picture has a problem", async () => {
    useDoc.getState().change((s) => ({ ...s, sources: s.sources.filter((x) => x.app !== "video") }));
    expect(useStage.getState().projector).toBeNull();
    expect(screensState(useStage.getState())).toBe("none");
    await expect(play("a", "locanda")).rejects.toBeInstanceOf(NoVideoShow);
    await runVideo({ kind: "videoPause", paused: true });
    await undo("a");
  });
});

it("prepares the step of the next GO with a picture", () => {
  expect(nextOnScreen(DEMO_GOS, "go01")).toBe("lettera");
  expect(nextOnScreen(DEMO_GOS, "go03")).toBe("tempesta");
  // "Next step": the one that follows in Video.
  expect(nextOnScreen(DEMO_GOS, "go09")).toBeNull();
  expect(nextOnScreen(DEMO_GOS, null)).toBeNull();
});
