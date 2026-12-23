import { create } from "zustand";
import { EMPTY_SCENE, findStep, flatten, native, nextStep, Projector, sceneOf, standbyAfter, type LiveOp, type LiveStatus, type MonitorHint, type MonitorInfo, type OutputInfo, type OutState, type PlayState, type Scene, type Show, type StageInfo } from "@theatre-suite/projection";
import type { TFunc } from "@theatre-suite/core";
import { isDemo, isTauri } from "../lib/api";
import { absolute, markBroken, syncMedia, urlOf } from "../lib/media";
import type { VideoCommand } from "../lib/showRunner";
import { sortGos, type Go } from "../model/gos";
import { usable, type SourceLink } from "../model/sources";
import { useRun } from "../show/run";
import { useDoc } from "./doc";
import { useLibrary } from "./library";
import { linkInfo, useLink } from "./link";
import { useSettings } from "./settings";
import { useUi } from "./ui";

/**
 * The screens of the show: Cue reads the linked `.tvideo` and projects it by itself, with the same code as Video
 * (`@theatre-suite/projection`); Video does not need to be open. One `Projector` follows the linked file; the GOs drive
 * it through `runVideo`. The windows open when the Show begins and never on Cue's own monitor. The secondary computer
 * never opens them.
 */
interface StageStore {
  projector: Projector | null;
  /** The Video show being projected. */
  show: Show | null;
  /** Copy of the projector's state, to draw. */
  play: PlayState | null;
  pattern: string | null;
  /** The screens that are open (`monitor: null` = waiting for its projector). */
  outputs: OutputInfo[];
  monitors: MonitorInfo[];
  /** A projector that was there is gone (unplugged, switched off). */
  lost: boolean;
  /** This computer is the secondary: the screens are the primary's. */
  away: boolean;
}

const CLOSED = { projector: null, show: null, play: null, pattern: null };
export const useStage = create<StageStore>(() => ({ ...CLOSED, outputs: [], monitors: [], lost: false, away: false }));

/** This computer drives the outputs: everyone but a real secondary. */
const drives = (): boolean => linkInfo().role !== "secondary" || !!linkInfo().simulated;

export const stageLabels = (t: TFunc): StageInfo["labels"] => ({ now: t("NOW"), next: t("NEXT"), end: t("End of the show"), black: t("Black"), safety: t("Blank image") });

/* ------------------------------------------------------------------ */
/* The windows                                                          */
/* ------------------------------------------------------------------ */

/** In a browser the screens are real windows that talk through a channel. */
export const DEMO_CHANNEL = "theatre-suite-cue";
const popups = new Map<string, Window | null>();
const lastState = new Map<string, OutState>();
let channel: BroadcastChannel | null = null;

const DEMO_MONITORS: MonitorInfo[] = [
  { name: "\\\\.\\DISPLAY1", width: 1366, height: 768, x: 0, y: 0, scale: 1, primary: true, current: true },
  { name: "\\\\.\\DISPLAY2", width: 1920, height: 1080, x: 1366, y: 0, scale: 1, primary: false, current: false },
];
const browserOutputs = (): OutputInfo[] => [...popups.keys()].map((id) => ({ id, windowed: false, monitor: DEMO_MONITORS[1]! }));

/** `quiet`: opened by the program, not by a click (a browser would refuse a new window): the screen is only drawn in Cue. */
function browserOpen(id: string, quiet: boolean): void {
  if (!channel) {
    channel = new BroadcastChannel(DEMO_CHANNEL);
    channel.onmessage = (e: MessageEvent<{ ready?: string }>) => {
      const s = e.data.ready ? lastState.get(e.data.ready) : undefined;
      if (s) channel?.postMessage({ output: s.output, state: s });
    };
  }
  const w = quiet ? null : window.open(`${location.pathname}?demo&output=${encodeURIComponent(id)}`, `output-${id}`, "popup,width=960,height=540");
  popups.set(id, w);
  if (!w) return;
  const watch = setInterval(() => {
    if (popups.get(id) !== w) clearInterval(watch);
    else if (w.closed) {
      popups.delete(id);
      setOutputs(browserOutputs());
    }
  }, 500);
}

const send = (id: string, state: OutState): void => {
  if (isTauri) return void native.sendState(id, state).catch(() => {});
  lastState.set(id, state);
  channel?.postMessage({ output: id, state });
};

function setOutputs(outputs: OutputInfo[]): void {
  const old = useStage.getState();
  if (JSON.stringify(old.outputs) === JSON.stringify(outputs)) return;
  const waiting = outputs.filter((o) => !o.monitor && !o.windowed);
  const lost = waiting.some((o) => old.outputs.some((x) => x.id === o.id && (x.monitor || old.lost)));
  useStage.setState({ outputs, lost });
  old.projector?.setOpen(outputs.map((o) => o.id));
}

/** The monitor chosen on this computer for a screen, else the one written in the Video show. */
export const monitorOf = (show: Show, id: string): MonitorHint | null => useSettings.getState().settings.screens[`${show.id}/${id}`] ?? show.outputs.find((o) => o.id === id)?.monitor ?? null;

export async function openScreen(id: string, windowed = false, quiet = false): Promise<void> {
  const show = useStage.getState().show;
  if (!show?.outputs.some((o) => o.id === id)) return;
  if (isTauri) {
    await native.openOutput(id, monitorOf(show, id), windowed);
    setOutputs(await native.outputs());
  } else {
    browserOpen(id, quiet);
    setOutputs(browserOutputs());
  }
}

/** Every screen of the show that is not open yet. */
export async function openScreens(quiet = false): Promise<void> {
  const open = useStage.getState().outputs.map((o) => o.id);
  for (const o of useStage.getState().show?.outputs ?? []) if (!open.includes(o.id)) await openScreen(o.id, false, quiet);
}

export async function closeScreen(id: string): Promise<void> {
  if (isTauri) {
    await native.closeOutput(id);
    setOutputs(await native.outputs());
  } else {
    popups.get(id)?.close();
    popups.delete(id);
    setOutputs(browserOutputs());
  }
  const st = useStage.getState();
  if (st.pattern === id || !st.outputs.length) st.projector?.setPattern(null);
}

export async function closeScreens(): Promise<void> {
  for (const o of useStage.getState().outputs) await closeScreen(o.id);
}

/** Another monitor for a screen, remembered on this computer; `null` = as written in Video. */
export async function chooseMonitor(id: string, monitor: MonitorHint | null): Promise<void> {
  const show = useStage.getState().show;
  if (!show) return;
  const { settings, update } = useSettings.getState();
  const { [`${show.id}/${id}`]: _old, ...rest } = settings.screens;
  update({ screens: monitor ? { ...rest, [`${show.id}/${id}`]: monitor } : rest });
  const open = useStage.getState().outputs.find((o) => o.id === id);
  if (open && !open.windowed) await openScreen(id);
}

/* ------------------------------------------------------------------ */
/* What the GOs do                                                      */
/* ------------------------------------------------------------------ */

/** What was on the screens before each GO of the evening, and what followed, for Indietro. */
const before = new Map<string, { scene: Scene; natural: string | null }>();
/** The step that follows in Video's order: the standby of the projector may be another one (the next GO's). */
let natural: string | null = null;
/** As they were when the emergency began. */
let calm: { safety: boolean; volume: number } | null = null;

export class NoVideoShow extends Error {}

/** A command is moving the projector: `aim` waits for its end, or it would take the standby away from under it. */
let driving = false;

export async function runVideo(cmd: VideoCommand): Promise<void> {
  driving = true;
  try {
    drive(cmd);
  } finally {
    driving = false;
    aim();
  }
}

function drive(cmd: VideoCommand): void {
  const p = useStage.getState().projector;
  if (!p) {
    // Nothing to hold, cover or go back to; only a GO that wants something on the screens has a problem.
    if (cmd.kind === "videoPlay" || cmd.kind === "videoDo") throw new NoVideoShow();
    return;
  }
  const st = p.getState();
  const live = st.live?.status === "running";
  switch (cmd.kind) {
    case "videoPlay":
      before.set(cmd.goId, { scene: sceneOf(st), natural });
      p.playStep(cmd.ref.itemId);
      // The blank image goes away on the new picture, never on the old one.
      if (st.safety) p.setSafety(false);
      return;
    case "videoDo":
      before.set(cmd.goId, { scene: sceneOf(st), natural });
      if (cmd.do === "previous") p.back();
      else if (cmd.do === "next") {
        if (natural && !live) p.standby(natural);
        p.go();
      } else p.recall(EMPTY_SCENE);
      if (st.safety) p.setSafety(false);
      return;
    case "videoBack": {
      const was = before.get(cmd.goId);
      before.delete(cmd.goId);
      // The GO was a click in a live presentation: one slide back.
      if (was && live && was.scene.current === st.current && st.live!.slide > 1) return p.back();
      if (!was && cmd.ref) return p.playStep(cmd.ref.itemId);
      p.recall(was?.scene ?? EMPTY_SCENE);
      natural = was ? was.natural : nextStep(useStage.getState().show!, null);
      return;
    }
    case "videoPause":
      if (cmd.paused !== (st.paused !== null)) p.togglePause();
      return;
    case "videoEmergency":
      if (cmd.on) {
        calm ??= { safety: st.safety, volume: st.volume };
        p.setVolume(0);
        p.setSafety(true);
      } else if (calm) {
        // The emergency ends Pausa too.
        if (st.paused !== null) p.togglePause();
        p.setVolume(calm.volume);
        p.setSafety(calm.safety);
        calm = null;
      }
      return;
  }
}

/** The step the next GO with a picture puts on the screens; null = the one that follows in Video. */
export function nextOnScreen(gos: readonly Go[], standbyId: string | null): string | null {
  const list = sortGos(gos);
  const from = list.findIndex((g) => g.id === standbyId);
  if (from < 0) return null;
  for (const g of list.slice(from)) for (const a of g.actions) if (a.kind === "video" || a.kind === "videoDo") return a.kind === "video" ? a.ref.itemId : null;
  return null;
}

/**
 * The screens get ready for what the next GO will show (loaded before it is needed; the stage monitor says it).
 * After a GO it runs when the commands have run: before, it would drop the very step that is about to go on.
 */
export function aim(): void {
  const { projector, show } = useStage.getState();
  if (!projector || !show || driving) return;
  // The click after the last slide of a live presentation goes to the standby: it must be the one of Video's order.
  if (projector.getState().live) {
    if (natural && natural !== projector.getState().standby) projector.standby(natural);
    return;
  }
  const wanted = nextOnScreen(useDoc.getState().show?.gos ?? [], useRun.getState().playback.standbyId);
  const step = wanted && findStep(show, wanted) ? wanted : natural;
  if (step && step !== projector.getState().standby) projector.standby(step);
}

/* ------------------------------------------------------------------ */
/* PowerPoint                                                           */
/* ------------------------------------------------------------------ */

async function liveStart(path: string, output: string): Promise<LiveStatus> {
  return native.liveStart(await absolute(path), output);
}
const live = isTauri ? { start: liveStart, command: (op: LiveOp, slide?: number) => native.liveCommand(op, slide), stop: () => native.liveStop() } : undefined;

export function liveErrorText(t: TFunc, error: string | undefined): string {
  const e = error ?? "";
  if (e.includes("windows-only")) return t("PowerPoint can be driven only on Windows: in Video, add the presentation as slides.");
  return t("PowerPoint did not open the presentation: in Video, add it as slides.");
}

/* ------------------------------------------------------------------ */
/* Following the linked file                                            */
/* ------------------------------------------------------------------ */

let key = "";
let docRev = -1;
let stopProjector: (() => void) | null = null;

function start(t: TFunc, show: Show): void {
  stopProjector?.();
  before.clear();
  calm = null;
  const p = new Projector(show, { send, urlOf, live, labels: stageLabels(t) });
  let current: string | null = null;
  let failed = false;
  natural = p.getState().standby;
  const off = p.subscribe(() => {
    const play = p.getState();
    useStage.setState({ play, pattern: p.getPattern() });
    if (play.current !== current) {
      current = play.current;
      // With nothing on, "next" goes on from where it was, not from the top.
      if (current) natural = standbyAfter(useStage.getState().show ?? show, current);
    }
    const run = useRun.getState();
    if (drives() && (run.safety !== play.safety || run.onScreen !== play.current)) useRun.setState({ safety: play.safety, onScreen: play.current });
    if ((play.live?.status === "failed") !== failed) {
      failed = !failed;
      if (failed) useUi.getState().showToast(liveErrorText(t, play.live?.error), "error");
    }
    aim();
  });
  stopProjector = () => {
    off();
    p.dispose();
  };
  p.setOpen(useStage.getState().outputs.map((o) => o.id));
  useStage.setState({ projector: p, show, play: p.getState(), pattern: null });
  useRun.setState({ safety: false, onScreen: null });
  aim();
}

function follow(t: TFunc): void {
  const doc = useDoc.getState();
  const linked = (doc.show?.sources as SourceLink[] | undefined)?.some((s) => s.app === "video") ?? false;
  const src = useLibrary.getState().library.videoSource;
  if (!linked) {
    stopProjector?.();
    stopProjector = null;
    key = "";
    if (useStage.getState().projector) useStage.setState(CLOSED);
    void syncMedia(null);
    void closeScreens();
    return;
  }
  // The file cannot be read right now (Video is saving it, a drive went away): the screens go on with what they have.
  if (!src?.video || !src.absPath || !usable(src)) return;
  // The library still of the show that was open before.
  if (!(doc.show!.sources as SourceLink[]).some((s) => s.id === src.link.id && s.path === src.link.path)) return;
  const show = src.video.show;
  void syncMedia({ show, path: src.absPath }).then((changed) => changed && useStage.getState().projector?.refresh());
  const next = `${src.absPath}|${src.sha256 ?? JSON.stringify(show)}`;
  if (next === key && docRev === doc.loadRev) return;
  key = next;
  const { projector } = useStage.getState();
  if (projector && docRev === doc.loadRev) {
    useStage.setState({ show });
    projector.setShow(show);
    const { current } = projector.getState();
    if (current || !natural || !findStep(show, natural)) natural = current ? standbyAfter(show, current) : nextStep(show, null);
    for (const w of useStage.getState().outputs) if (!show.outputs.some((o) => o.id === w.id)) void closeScreen(w.id);
    aim();
  } else {
    docRev = doc.loadRev;
    start(t, show);
  }
  autoOpen();
}

/** In Show the screens are open, unless this computer is the secondary or its user turned this off. */
function autoOpen(): void {
  if (useUi.getState().mode !== "show" || !useSettings.getState().settings.openScreens || !drives()) return;
  void openScreens(true).catch((e) => console.error("screens not opened", e));
}

/** Keeps the screens in step with the show, the linked Video file and the mode (call once, at start). */
export function startStage(t: TFunc): () => void {
  useStage.setState({ away: !drives() });
  follow(t);
  const stops = [
    useLibrary.subscribe((s, prev) => {
      if (s.library !== prev.library) follow(t);
    }),
    useDoc.subscribe((s, prev) => {
      if (s.show?.sources !== prev.show?.sources || s.loadRev !== prev.loadRev) follow(t);
      if (s.show?.gos !== prev.show?.gos) aim();
    }),
    useRun.subscribe((s, prev) => {
      if (s.playback.standbyId !== prev.playback.standbyId && s.playback.history.length === prev.playback.history.length) aim();
    }),
    useUi.subscribe((s, prev) => {
      if (s.mode !== prev.mode) autoOpen();
    }),
    useLink.subscribe(() => {
      if (useStage.getState().away === !drives()) return;
      useStage.setState({ away: !drives() });
      if (!drives()) void closeScreens();
      else autoOpen();
    }),
  ];
  let gone = false;
  if (isTauri) {
    void native.monitors().then((monitors) => useStage.setState({ monitors })).catch(() => {});
    for (const listen of [
      native.onMonitors((monitors) => useStage.setState({ monitors })),
      native.onOutputs(setOutputs),
      native.onReport((_, r) => {
        const step = r.type === "media-error" ? flatten(useStage.getState().show ?? { entries: [] }).find((f) => f.step.id === r.step)?.step : undefined;
        if (markBroken(step)) useUi.getState().showToast(t("{name} does not play on this computer: open it in Video, “Check everything” says why.", { name: step!.name || t("Video") }), "error");
      }),
    ])
      void listen.then((f) => (gone ? f() : stops.push(f)));
  } else if (isDemo) useStage.setState({ monitors: DEMO_MONITORS });
  return () => {
    gone = true;
    stopProjector?.();
    stopProjector = null;
    key = "";
    docRev = -1;
    stops.forEach((f) => f());
  };
}

/** What the Show and Controlli say about the screens. */
export type ScreensState = "none" | "away" | "closed" | "lost" | "waiting" | "pattern" | "on";
export const screensState = (s: Pick<StageStore, "show" | "outputs" | "pattern" | "lost" | "away">): ScreensState =>
  !s.show ? "none" : s.away ? "away" : !s.outputs.length ? "closed" : s.lost ? "lost" : s.outputs.some((o) => !o.windowed && !o.monitor) ? "waiting" : s.pattern !== null ? "pattern" : "on";
