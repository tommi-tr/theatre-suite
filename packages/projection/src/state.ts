/**
 * What a screen must draw, as plain data: the only thing an output window receives. The preview of Video, its output
 * windows and Cue's output all draw it with the same component (`view/ScreenView`).
 */
import { effectiveColor, type OutColor } from "./effective";
import { autoNext, findStep, stepLength, type LayerCue, type PlayState } from "./playback";
import { LAYERS, type LayerId, type Output, type Play, type Show, type Step, type TextStyle, type TimerRef, type Transition } from "./types";

export interface DrawItem {
  /** Id of the step. */
  id: string;
  kind: Step["kind"];
  layer: LayerId;
  /** Address of the image or of the video; `null` = not available (missing file). */
  url: string | null;
  width: number;
  height: number;
  look: Step["look"];
  color: OutColor;
  fill?: { colors: string[]; angle: number };
  text?: { text: string; style: TextStyle };
  timer?: TimerRef & { style: TextStyle };
  camera?: { label: string; deviceId: string };
  play?: Play;
}

export interface LayerState {
  key: number;
  item: DrawItem | null;
  transition: Transition;
  /** When it came in (`Date.now()`). */
  at: number;
}

export interface StageInfo {
  now: { name: string; notes: string } | null;
  next: { name: string; notes: string } | null;
  /** When the step on screen ends, if it has an end. */
  endsAt: number | null;
  message: "black" | "safety" | null;
  labels: { now: string; next: string; black: string; safety: string; end: string };
}

export interface OutState {
  v: 1;
  output: string;
  layers: Record<LayerId, LayerState | null>;
  /** Loaded in advance, hidden. */
  preload: DrawItem[];
  paused: number | null;
  black: { on: boolean; fade: number };
  safety: { on: boolean; fade: number; url: string | null };
  /** 0–1. */
  volume: number;
  /** Only one window plays the sound of a video. */
  audio: boolean;
  geometry: Pick<Output, "mirror" | "rotation" | "corners" | "edges" | "masks" | "brightness">;
  /** The test grid, with the name of the screen in the middle. */
  pattern: string | null;
  /** A stage monitor draws this instead of the picture. */
  stage: StageInfo | null;
}

export const geometryOf = (o: Output): OutState["geometry"] => ({ mirror: o.mirror, rotation: o.rotation, corners: o.corners, edges: o.edges, masks: o.masks, brightness: o.brightness });

/** Address of the media of a step, or of the safety image. */
export type UrlOf = (what: Step | "safety") => string | null;

export function drawItem(show: Show, step: Step, urlOf: UrlOf): DrawItem {
  const style = (id: string | undefined) => show.textStyles.find((s) => s.id === id) ?? show.textStyles[0]!;
  const size = step.image ?? step.video;
  return {
    id: step.id,
    kind: step.kind,
    layer: step.layer,
    url: step.kind === "image" || step.kind === "video" ? urlOf(step) : null,
    width: size?.width ?? 0,
    height: size?.height ?? 0,
    look: step.look,
    color: effectiveColor(show, step),
    ...(step.fill && { fill: { colors: step.fill.colors, angle: step.fill.angle } }),
    ...(step.text && { text: { text: step.text.text, style: style(step.text.style) } }),
    ...(step.timer && { timer: { mode: step.timer.mode, seconds: step.timer.seconds, style: style(step.timer.style) } }),
    ...(step.camera && { camera: { label: step.camera.label, deviceId: step.camera.deviceId } }),
    ...(step.play && { play: step.play }),
  };
}

const goesOn = (step: Step, output: string) => !step.outputs || step.outputs.includes(output);

export function buildState(show: Show, state: PlayState, output: Output, urlOf: UrlOf, extra: { audio: boolean; pattern: string | null; labels: StageInfo["labels"] }): OutState {
  const layer = (c: LayerCue | null | undefined): LayerState | null => {
    if (!c) return null;
    const step = findStep(show, c.step)?.step ?? null;
    const by = findStep(show, c.by)?.step;
    return { key: c.key, item: step ? drawItem(show, step, urlOf) : null, transition: by?.transition ?? show.transition, at: c.at };
  };
  const cues = state.outputs[output.id];
  const current = findStep(show, state.current)?.step ?? null;
  const next = findStep(show, state.standby)?.step ?? null;
  const upcoming = [next, state.current ? findStep(show, autoNext(show, state.current)?.step)?.step : null]
    .filter((s): s is Step => !!s && goesOn(s, output.id) && (s.kind === "image" || s.kind === "video"))
    .filter((s, i, all) => all.indexOf(s) === i);
  const brief = (s: Step | null) => (s ? { name: s.name, notes: s.notes } : null);
  let endsAt: number | null = null;
  if (output.shows === "stage" && current) {
    const len = stepLength(current);
    const cue = Object.values(state.outputs).flatMap((l) => LAYERS.map((k) => l[k])).find((c) => c?.step === current.id);
    if (len !== null && cue) endsAt = cue.at + len * 1000;
  }
  return {
    v: 1,
    output: output.id,
    layers: { background: layer(cues?.background), overlay: layer(cues?.overlay), titles: layer(cues?.titles) },
    preload: output.shows === "stage" ? [] : upcoming.map((s) => drawItem(show, s, urlOf)),
    paused: state.paused,
    black: { on: state.black, fade: show.blackFade },
    safety: { on: state.safety, fade: show.safety.fade, url: show.safety.image ? urlOf("safety") : null },
    volume: state.volume,
    audio: extra.audio,
    geometry: geometryOf(output),
    pattern: extra.pattern,
    stage: output.shows === "stage" ? { now: brief(current), next: brief(next), endsAt, message: state.safety ? "safety" : state.black ? "black" : null, labels: extra.labels } : null,
  };
}
