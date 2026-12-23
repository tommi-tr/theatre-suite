import { create } from "zustand";
import { native, Projector, type LiveOp, type LiveStatus, type MonitorInfo, type OutputInfo, type OutState, type PlayState, flatten } from "@theatre-suite/projection";
import type { TFunc } from "@theatre-suite/core";
import { isDemo, isTauri } from "../lib/api";
import { stageLabels } from "../lib/labels";
import { absolute, syncMedia, urlOf, useMedia } from "../lib/media";
import { useDoc } from "./doc";
import { useUi } from "./ui";

/** The screens: the `Projector` of the open show and the windows that are open. */
interface StageStore {
  projector: Projector | null;
  /** Copy of the projector's state, to draw. */
  play: PlayState | null;
  pattern: string | null;
  /** Screens the user has opened (`monitor: null` = its projector is not connected). */
  outputs: OutputInfo[];
  monitors: MonitorInfo[];
}

export const useStage = create<StageStore>(() => ({ projector: null, play: null, pattern: null, outputs: [], monitors: [] }));

/* ---------- the screens in a browser: real windows that talk through a channel ---------- */

export const DEMO_CHANNEL = "theatre-suite-video";
const popups = new Map<string, Window>();
const lastState = new Map<string, OutState>();
let channel: BroadcastChannel | null = null;

const DEMO_MONITORS: MonitorInfo[] = [
  { name: "\\\\.\\DISPLAY1", width: 1366, height: 768, x: 0, y: 0, scale: 1, primary: true, current: true },
  { name: "\\\\.\\DISPLAY2", width: 1920, height: 1080, x: 1366, y: 0, scale: 1, primary: false, current: false },
];

const browserOutputs = (): OutputInfo[] => [...popups.keys()].map((id) => ({ id, windowed: true, monitor: DEMO_MONITORS[1]! }));

function browserOpen(id: string): void {
  if (!channel) {
    channel = new BroadcastChannel(DEMO_CHANNEL);
    channel.onmessage = (e: MessageEvent<{ ready?: string }>) => {
      const s = e.data.ready ? lastState.get(e.data.ready) : undefined;
      if (s) channel?.postMessage({ output: s.output, state: s });
    };
  }
  const w = window.open(`${location.pathname}?demo&output=${encodeURIComponent(id)}`, `output-${id}`, "popup,width=960,height=540");
  if (!w) return;
  popups.set(id, w);
  const watch = setInterval(() => {
    if (popups.get(id) !== w) clearInterval(watch);
    else if (w.closed) {
      popups.delete(id);
      setOutputs(browserOutputs());
    }
  }, 500);
}

/* ---------- opening and closing ---------- */

function setOutputs(outputs: OutputInfo[]): void {
  const old = useStage.getState().outputs;
  if (JSON.stringify(old) === JSON.stringify(outputs)) return;
  useStage.setState({ outputs });
  useStage.getState().projector?.setOpen(outputs.map((o) => o.id));
  if (isTauri && !!old.length !== !!outputs.length) void native.keepAwake(outputs.length > 0 || useUi.getState().mode === "show").catch(() => {});
}

export async function openScreen(id: string, windowed = false): Promise<void> {
  const o = useDoc.getState().show?.outputs.find((x) => x.id === id);
  if (!o) return;
  if (isTauri) {
    await native.openOutput(id, o.monitor, windowed);
    setOutputs(await native.outputs());
  } else {
    browserOpen(id);
    setOutputs(browserOutputs());
  }
}

export async function openScreens(): Promise<void> {
  const open = useStage.getState().outputs.map((o) => o.id);
  for (const o of useDoc.getState().show?.outputs ?? []) if (!open.includes(o.id)) await openScreen(o.id);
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

const send = (id: string, state: OutState): void => {
  if (isTauri) return void native.sendState(id, state).catch(() => {});
  lastState.set(id, state);
  channel?.postMessage({ output: id, state });
};

/* ---------- PowerPoint ---------- */

async function liveStart(path: string, output: string): Promise<LiveStatus> {
  return native.liveStart(await absolute(useDoc.getState().filePath, path), output);
}
const live = isTauri ? { start: liveStart, command: (op: LiveOp, slide?: number) => native.liveCommand(op, slide), stop: () => native.liveStop() } : undefined;

/** One projector for each open show, in step with every edit; the windows stay open from one show to the next. */
export function startStage(t: TFunc): () => void {
  let stop: (() => void) | null = null;
  const start = () => {
    const show = useDoc.getState().show;
    stop?.();
    stop = null;
    if (!show) {
      useStage.setState({ projector: null, play: null, pattern: null });
      void closeScreens();
      return;
    }
    const p = new Projector(show, { send, urlOf, live, labels: stageLabels(t) });
    const off = p.subscribe(() => useStage.setState({ play: p.getState(), pattern: p.getPattern() }));
    stop = () => {
      off();
      p.dispose();
    };
    p.setOpen(useStage.getState().outputs.map((o) => o.id));
    useStage.setState({ projector: p, play: p.getState(), pattern: null });
  };
  start();
  const stops = [
    useDoc.subscribe((s, prev) => {
      if (s.loadRev !== prev.loadRev) start();
      else if (s.show && s.show !== prev.show) {
        useStage.getState().projector?.setShow(s.show);
        // A screen that was deleted closes; a new monitor for an open one moves it there.
        for (const w of useStage.getState().outputs) {
          const o = s.show.outputs.find((x) => x.id === w.id);
          const before = prev.show?.outputs.find((x) => x.id === w.id);
          if (!o) void closeScreen(w.id);
          else if (isTauri && !w.windowed && o.monitor !== before?.monitor && JSON.stringify(o.monitor) !== JSON.stringify(before?.monitor)) void openScreen(w.id).catch(() => {});
        }
      }
    }),
    useMedia.subscribe((s, prev) => {
      if (s.urls !== prev.urls) useStage.getState().projector?.refresh();
    }),
    useUi.subscribe((s, prev) => {
      if (isTauri && s.mode !== prev.mode) void native.keepAwake(s.mode === "show" || useStage.getState().outputs.length > 0).catch(() => {});
    }),
  ];
  let gone = false;
  if (isTauri) {
    void native.monitors().then((monitors) => useStage.setState({ monitors })).catch(() => {});
    for (const listen of [
      native.onMonitors((monitors) => useStage.setState({ monitors })),
      native.onOutputs(setOutputs),
      native.onReport((_, r) => {
        const step = useDoc.getState().show && useStage.getState().projector && r.type === "media-error" ? r.step : null;
        const path = step ? flatten(useDoc.getState().show!).find((f) => f.step.id === step)?.step.video?.path : null;
        if (!path || useMedia.getState().broken.includes(path)) return;
        useMedia.setState((m) => ({ broken: [...m.broken, path] }));
        void syncMedia(true);
      }),
    ])
      void listen.then((f) => (gone ? f() : stops.push(f)));
  } else if (isDemo) useStage.setState({ monitors: DEMO_MONITORS });
  return () => {
    gone = true;
    stop?.();
    stops.forEach((f) => f());
  };
}
