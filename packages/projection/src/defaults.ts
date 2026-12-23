import { uid } from "@theatre-suite/core";
import { FORMAT, FORMAT_VERSION, type Color, type Group, type LayerId, type Look, type Output, type Play, type Show, type Step, type StepKind, type TextStyle, type Transition } from "./types";

export const NEUTRAL: Color = { brightness: 0, contrast: 0, temperature: 0, saturation: 0 };

export const defaultLook = (): Look => ({
  fit: "contain",
  scale: 1,
  x: 0,
  y: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  crop: { left: 0, top: 0, right: 0, bottom: 0 },
  opacity: 1,
});

export const defaultPlay = (): Play => ({ in: 0, out: null, volume: 1, speed: 1, end: "hold", fadeIn: 0, fadeOut: 0 });

export const DEFAULT_TRANSITION: Transition = { type: "dissolve", duration: 1 };

export const defaultStyles = (): TextStyle[] => [
  { id: "title", name: "", font: "serif", size: 11, weight: 600, italic: false, color: "#FFFFFF", align: "center", position: "middle", margin: 8, shadow: true, box: 0 },
  { id: "surtitle", name: "", font: "sans", size: 5.5, weight: 600, italic: false, color: "#FFFFFF", align: "center", position: "bottom", margin: 5, shadow: true, box: 0 },
];

/** Where a new step goes when nothing else is said. */
export const defaultLayer = (kind: StepKind): LayerId => (kind === "text" ? "titles" : kind === "timer" ? "overlay" : "background");

export function newStep(kind: StepKind, name: string, extra: Partial<Step> = {}): Step {
  const s: Step = {
    id: uid(),
    kind,
    name,
    notes: "",
    layer: defaultLayer(kind),
    keepAbove: false,
    outputs: null,
    skip: false,
    transition: null,
    follow: null,
    look: defaultLook(),
    color: null,
  };
  if (kind === "video") s.play = defaultPlay();
  if (kind === "color") s.fill = { colors: ["#1C2B4A"], angle: 180 };
  if (kind === "text") s.text = { text: "", style: "title" };
  if (kind === "timer") s.timer = { mode: "down", seconds: 900, style: "title" };
  if (kind === "camera") s.camera = { label: "", deviceId: "" };
  return { ...s, ...extra };
}

export const newGroup = (name: string, steps: Step[], extra: Partial<Group> = {}): Group => ({
  id: uid(),
  kind: "group",
  name,
  source: null,
  auto: null,
  loop: false,
  steps,
  ...extra,
});

export const newOutput = (id: string, name: string, extra: Partial<Output> = {}): Output => ({
  id,
  name,
  shows: "program",
  monitor: null,
  mirror: false,
  rotation: 0,
  corners: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  edges: { left: 0, top: 0, right: 0, bottom: 0 },
  masks: [],
  brightness: 1,
  ...extra,
});

export const newShow = (title: string): Show => ({
  format: FORMAT,
  formatVersion: FORMAT_VERSION,
  id: uid(),
  title,
  entries: [],
  outputs: [newOutput("main", "")],
  transition: { ...DEFAULT_TRANSITION },
  color: { ...NEUTRAL },
  textStyles: defaultStyles(),
  safety: { image: null, fade: 1 },
  blackFade: 2,
});
