/**
 * The `.tvideo` show (docs/video/FORMAT.md). A show is an ordered list of steps, some of them inside groups; every
 * step draws on one of three layers, on every screen or on some. All positions and sizes are relative to the picture,
 * so a show looks the same on any projector.
 *
 * Fields this version does not know are kept as they are (`parse.ts`).
 */
export const FORMAT = "theatre.video";
export const FORMAT_VERSION = 1;

/** From the back to the front. */
export type LayerId = "background" | "overlay" | "titles";
export const LAYERS: readonly LayerId[] = ["background", "overlay", "titles"];

export type StepKind = "image" | "video" | "color" | "text" | "timer" | "camera" | "black" | "live";
export const STEP_KINDS: readonly StepKind[] = ["image", "video", "color", "text", "timer", "camera", "black", "live"];

export type TransitionType = "cut" | "dissolve" | "black" | "wipe" | "push" | "iris";
export const TRANSITIONS: readonly TransitionType[] = ["cut", "dissolve", "black", "wipe", "push", "iris"];

export interface Transition {
  type: TransitionType;
  /** Seconds. */
  duration: number;
}

export type Fit = "fill" | "contain" | "stretch";

export interface Look {
  fit: Fit;
  /** 1 = as the fit says. */
  scale: number;
  /** Shift, in fractions of the picture (0.1 = 10% to the right / down). */
  x: number;
  y: number;
  /** Degrees, clockwise. */
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  /** Cut from each side of the image, in fractions of its size. */
  crop: { left: number; top: number; right: number; bottom: number };
  opacity: number;
}

/** −100…+100, 0 = untouched. */
export interface Color {
  brightness: number;
  contrast: number;
  temperature: number;
  saturation: number;
}

/** Moves on without a GO: some seconds after the step came in, or after its video (or countdown) ended. */
export interface Follow {
  when: "after" | "end";
  seconds: number;
}

export interface ImageRef {
  /** Entry of the `.tvideo` (`images/<hash>.png`). */
  part: string;
  width: number;
  height: number;
}

export interface VideoRef {
  /** Relative to the `.tvideo`, with `/`. */
  path: string;
  sha256: string;
  size: number;
  /** Seconds; 0 = unknown. */
  duration: number;
  width: number;
  height: number;
}

export interface Play {
  in: number;
  /** `null` = to the end of the file. */
  out: number | null;
  /** 0–1. */
  volume: number;
  speed: number;
  end: "hold" | "black" | "loop";
  /** Seconds of fade of sound at the start, of picture (when it ends in black) and sound at the end. */
  fadeIn: number;
  fadeOut: number;
}

export interface TextStyle {
  id: string;
  name: string;
  font: "sans" | "serif" | "mono" | string;
  /** Height of the letters, in % of the height of the picture. */
  size: number;
  weight: 400 | 600 | 700;
  italic: boolean;
  color: string;
  align: "left" | "center" | "right";
  position: "top" | "middle" | "bottom";
  /** Distance from the borders, in % of the height. */
  margin: number;
  shadow: boolean;
  /** Dark strip behind the text, 0–1. */
  box: number;
}

export interface TimerRef {
  mode: "down" | "up" | "clock";
  seconds: number;
}

/** The slide a step comes from, to update it when the presentation changes. */
export interface SlideRef {
  /** PowerPoint's own id of the slide (a PDF has the page number). */
  id: number;
  number: number;
  /** As they were in the presentation: what the user changed since is kept by the next update. */
  title: string;
  notes: string;
  hidden: boolean;
}

export interface Step {
  id: string;
  kind: StepKind;
  name: string;
  notes: string;
  layer: LayerId;
  /** A step on the background clears what is above it, unless this is on. */
  keepAbove: boolean;
  /** `null` = every screen. */
  outputs: string[] | null;
  /** Stays in the list but the GO passes over it. */
  skip: boolean;
  /** `null` = the transition of the show. */
  transition: Transition | null;
  follow: Follow | null;
  look: Look;
  /** `null` = the colour of the show. */
  color: Color | null;
  /** Entry of the `.tvideo` (`thumbs/<hash>.jpg`). */
  thumb?: string;
  image?: ImageRef;
  video?: VideoRef;
  play?: Play;
  fill?: { colors: string[]; angle: number };
  text?: { text: string; style: string };
  timer?: TimerRef & { style: string };
  camera?: { label: string; deviceId: string };
  live?: { path: string };
  slide?: SlideRef;
}

/** Where a group of slides comes from. */
export interface Source {
  type: "pptx" | "pdf";
  /** Relative to the `.tvideo` when possible, else absolute. */
  path: string;
  sha256: string;
}

export interface Group {
  id: string;
  kind: "group";
  name: string;
  source: Source | null;
  /** Seconds each step stays before the next comes by itself; `null` = a GO each. */
  auto: number | null;
  /** With `auto`: from the last step back to the first, until a GO. */
  loop: boolean;
  steps: Step[];
}

export type Entry = Step | Group;

export type Point = [number, number];

export interface Mask {
  id: string;
  name: string;
  /** Corners, in fractions of the screen; what is inside is black. */
  points: Point[];
  /** Softness of the border, 0–1. */
  soft: number;
}

export interface MonitorHint {
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface Output {
  id: string;
  name: string;
  /** `stage`: what is on, what comes next, notes and clock, for who is on (or behind) the stage. */
  shows: "program" | "stage";
  /** Which screen; `null` = the first free one. */
  monitor: MonitorHint | null;
  /** Rear projection. */
  mirror: boolean;
  rotation: 0 | 90 | 180 | 270;
  /** Where the four corners of the picture go: top left, top right, bottom right, bottom left. */
  corners: [Point, Point, Point, Point];
  /** Soft black borders, in fractions of the picture. */
  edges: { left: number; top: number; right: number; bottom: number };
  masks: Mask[];
  /** 0–1. */
  brightness: number;
}

export interface Show {
  format: typeof FORMAT;
  formatVersion: number;
  id: string;
  title: string;
  savedWith?: { app: string; version: string };
  entries: Entry[];
  outputs: Output[];
  /** Used by the steps that have none of their own. */
  transition: Transition;
  color: Color;
  textStyles: TextStyle[];
  /** The safety image ("tappo"); no image = a dark plain colour. */
  safety: { image: ImageRef | null; thumb?: string; fade: number };
  /** Seconds of the fade to black and back. */
  blackFade: number;
}

export const isGroup = (e: Entry): e is Group => e.kind === "group";
