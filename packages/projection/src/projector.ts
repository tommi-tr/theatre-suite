/**
 * Drives the screens of a show: keeps the play state, gives the steps that come by themselves, starts and drives
 * PowerPoint's live presentations, and sends every open screen what it must draw. Video's Show mode uses it, and so
 * can Cue: one object, a few methods, no React.
 */
import {
  back,
  currentCue,
  findStep,
  go,
  goMeans,
  pause,
  play,
  recall,
  reconcile,
  resume,
  seek,
  setStandby,
  startState,
  tick,
  type LiveState,
  type PlayState,
  type Scene,
} from "./playback";
import { buildState, type OutState, type StageInfo, type UrlOf } from "./state";
import { LAYERS, type Show } from "./types";

export interface LiveStatus {
  running: boolean;
  slide: number;
  count: number;
  done: boolean;
}

export type LiveOp = "next" | "previous" | "goto" | "black" | "unblack" | "status";

export interface ProjectorHost {
  /** Sends a screen what to draw. */
  send(output: string, state: OutState): void;
  urlOf: UrlOf;
  /** PowerPoint, where it can be driven (Windows). `path` is the one written in the show. */
  live?: {
    start(path: string, output: string): Promise<LiveStatus>;
    command(op: LiveOp, slide?: number): Promise<LiveStatus>;
    stop(): Promise<void>;
  };
  labels: StageInfo["labels"];
  now?(): number;
}

const LIVE_POLL_MS = 1000;

export class Projector {
  private state: PlayState;
  private open: string[] = [];
  private pattern: string | null = null;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private poll: ReturnType<typeof setTimeout> | null = null;
  /** Grows when a presentation starts or stops: late answers of the old one are ignored. */
  private liveRun = 0;
  private liveBusy: LiveOp | null = null;
  private liveWaiting: LiveOp | null = null;

  constructor(
    private show: Show,
    private host: ProjectorHost,
    from?: string | null,
  ) {
    this.state = startState(show, from);
  }

  private now(): number {
    return this.host.now?.() ?? Date.now();
  }

  /* ---------- reading ---------- */

  readonly getState = (): PlayState => this.state;
  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  /** What a screen draws. With `preview`, the copy inside the app: it plays the sound only when no screen is open. */
  outState(output: string, preview = false): OutState | null {
    const o = this.show.outputs.find((x) => x.id === output);
    if (!o) return null;
    return buildState(this.show, this.state, o, this.host.urlOf, { audio: preview ? this.open.length === 0 : this.hasSound(output), pattern: this.pattern === output || this.pattern === "all" ? o.name || " " : null, labels: this.host.labels });
  }

  /** One screen plays the sound of a video: the first of the open ones that show it. */
  private hasSound(output: string): boolean {
    const videos = (id: string) => LAYERS.map((l) => this.state.outputs[id]?.[l]?.step).filter((s) => findStep(this.show, s)?.step.kind === "video");
    const before = this.open.slice(0, this.open.indexOf(output)).filter((id) => this.show.outputs.find((o) => o.id === id)?.shows === "program");
    return !videos(output).some((s) => before.some((id) => videos(id).includes(s)));
  }

  /* ---------- what changes from outside ---------- */

  setShow(show: Show): void {
    this.show = show;
    this.update(reconcile(show, this.state), true);
  }

  /** The screens that are open now. */
  setOpen(ids: string[]): void {
    this.open = ids;
    this.push();
  }

  /** Test grid on a screen, on every screen (`"all"`) or nowhere. */
  setPattern(output: string | null): void {
    this.pattern = output;
    this.push();
    this.listeners.forEach((f) => f());
  }
  readonly getPattern = (): string | null => this.pattern;

  /** The addresses changed (a file was found again): the screens get the new ones. */
  refresh(): void {
    this.push();
    this.listeners.forEach((f) => f());
  }

  /* ---------- the show ---------- */

  go(): void {
    const m = goMeans(this.state);
    if (m === "live") void this.liveCommand("next");
    else if (m === "step") this.update(go(this.show, this.state, this.now()));
  }

  back(): void {
    if (this.state.live?.status === "running" && this.state.live.slide > 1) void this.liveCommand("previous");
    else this.update(back(this.show, this.state, this.now()));
  }

  /** Puts a step on screen at once. */
  playStep(id: string): void {
    this.update(play(this.show, this.state, id, this.now()));
  }

  /** Puts back what was on the screens (`sceneOf` a state read before); `EMPTY_SCENE` clears them. */
  recall(scene: Scene): void {
    this.update(recall(this.show, this.state, scene, this.now()));
  }

  standby(id: string): void {
    this.update(setStandby(this.show, this.state, id));
  }

  togglePause(): void {
    this.update(this.state.paused === null ? pause(this.state, this.now()) : resume(this.state, this.now()));
  }

  seek(seconds: number): void {
    this.update(seek(this.show, this.state, seconds, this.now()));
  }

  setBlack(on: boolean): void {
    this.update({ ...this.state, black: on });
    this.coverLive();
  }

  setSafety(on: boolean): void {
    this.update({ ...this.state, safety: on });
    this.coverLive();
  }

  setVolume(volume: number): void {
    this.update({ ...this.state, volume });
  }

  /** From the top: nothing on the screens, the first step waits. */
  reset(from?: string | null): void {
    this.update({ ...startState(this.show, from), volume: this.state.volume, seq: this.state.seq + 1 });
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.poll) clearTimeout(this.poll);
    this.liveRun++;
    if (this.state.live) void this.host.live?.stop().catch(() => {});
    this.listeners.clear();
  }

  /* ---------- inside ---------- */

  private update(next: PlayState, force = false): void {
    const prev = this.state;
    if (next === prev && !force) return;
    this.state = next;
    this.schedule();
    this.push();
    this.syncLive(prev.live, next.live);
    this.listeners.forEach((f) => f());
  }

  private push(): void {
    for (const id of this.open) {
      const s = this.outState(id);
      if (s) this.host.send(id, s);
    }
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.state.followAt === null || this.state.paused !== null) return;
    // setTimeout cannot wait longer than 24 days; a day at a time is plenty.
    const wait = Math.min(Math.max(0, this.state.followAt - this.now()), 86_400_000);
    this.timer = setTimeout(() => {
      const s = tick(this.show, this.state, this.now());
      if (s === this.state) this.schedule();
      else this.update(s);
    }, wait);
  }

  /* ---------- PowerPoint live ---------- */

  private syncLive(prev: LiveState | null, next: LiveState | null): void {
    const starts = next?.status === "starting" && (prev?.step !== next.step || prev.status !== "starting");
    if (starts) void this.liveStart(next.step);
    else if (prev && !next) {
      // The screens already draw the next step: closing the presentation uncovers it, never the desktop.
      this.liveRun++;
      if (this.poll) clearTimeout(this.poll);
      void this.host.live?.stop().catch(() => {});
    }
  }

  private setLive(patch: Partial<LiveState>): void {
    if (!this.state.live) return;
    this.state = { ...this.state, live: { ...this.state.live, ...patch } };
    this.listeners.forEach((f) => f());
  }

  private async liveStart(step: string): Promise<void> {
    const run = ++this.liveRun;
    const s = findStep(this.show, step)?.step;
    const output = this.open.find((id) => !s?.outputs || s.outputs.includes(id)) ?? this.show.outputs[0]?.id ?? "";
    if (!this.host.live || !s?.live?.path) return this.setLive({ status: "failed", error: "windows-only" });
    try {
      const r = await this.host.live.start(s.live.path, output);
      if (run !== this.liveRun) return;
      this.liveRead(r);
      this.coverLive();
    } catch (e) {
      if (run === this.liveRun) this.setLive({ status: "failed", error: String(e) });
    }
  }

  private async liveCommand(op: LiveOp, slide?: number): Promise<void> {
    if (!this.host.live || this.state.live?.status !== "running") return;
    if (this.liveBusy) {
      // A second GO while PowerPoint is still moving would skip a slide; anything else waits its turn.
      if (op !== "status" && op !== this.liveBusy) this.liveWaiting = op;
      return;
    }
    const run = this.liveRun;
    this.liveBusy = op;
    try {
      const r = await this.host.live.command(op, slide);
      if (run === this.liveRun) this.liveRead(r);
    } catch (e) {
      if (run === this.liveRun && !/^timeout/.test(String(e))) this.setLive({ status: "failed", error: String(e) });
    } finally {
      this.liveBusy = null;
      const waiting = this.liveWaiting;
      this.liveWaiting = null;
      if (waiting && run === this.liveRun) void this.liveCommand(waiting);
    }
  }

  private liveRead(r: LiveStatus): void {
    if (this.poll) clearTimeout(this.poll);
    if (r.done || !r.running) {
      this.setLive({ status: "done", slide: r.count, count: r.count });
      // The click after the last slide is the GO of the next step.
      if (this.state.standby) this.update(go(this.show, this.state, this.now()));
      else this.update({ ...this.state, live: null });
      return;
    }
    this.setLive({ status: "running", slide: r.slide, count: r.count });
    this.poll = setTimeout(() => void this.liveCommand("status").then(() => this.keepPolling()), LIVE_POLL_MS);
  }

  /** A status that timed out does not stop the reading. */
  private keepPolling(): void {
    if (this.state.live?.status !== "running") return;
    if (this.poll) clearTimeout(this.poll);
    this.poll = setTimeout(() => void this.liveCommand("status").then(() => this.keepPolling()), LIVE_POLL_MS);
  }

  /** PowerPoint is in front of our window: black and the safety image become its own black screen. */
  private coverLive(): void {
    if (this.state.live?.status === "running") void this.liveCommand(this.state.black || this.state.safety ? "black" : "unblack");
  }

  /** Position in seconds of the step on screen (video, countdown). */
  elapsed(): number | null {
    const c = currentCue(this.state);
    return c ? ((this.state.paused ?? this.now()) - c.at) / 1000 : null;
  }
}
