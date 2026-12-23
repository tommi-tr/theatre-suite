import { clamp, uid } from "@theatre-suite/core";
import { DEFAULT_TRANSITION, NEUTRAL, defaultLayer, defaultLook, defaultPlay, defaultStyles, newOutput } from "./defaults";
import {
  FORMAT,
  FORMAT_VERSION,
  LAYERS,
  STEP_KINDS,
  TRANSITIONS,
  type Color,
  type Entry,
  type Follow,
  type Group,
  type ImageRef,
  type Look,
  type Mask,
  type Output,
  type Play,
  type Point,
  type Show,
  type Source,
  type Step,
  type TextStyle,
  type Transition,
  type VideoRef,
} from "./types";

/** `not-show`: another kind of file. `newer`: saved by a later version. `damaged`: not even JSON. */
export class ParseError extends Error {
  constructor(public code: "not-show" | "newer" | "damaged") {
    super(code);
  }
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const bool = (v: unknown, d = false): boolean => (typeof v === "boolean" ? v : d);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const hexColor = (v: unknown, d: string): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);

/** Longest transition or fade, in seconds. */
export const MAX_FADE = 60;

function transition(v: unknown): Transition | null {
  if (!isObj(v)) return null;
  return { ...v, type: oneOf(v.type, TRANSITIONS, "dissolve"), duration: num(v.duration, 1, 0, MAX_FADE) };
}

function color(v: unknown): Color | null {
  if (!isObj(v)) return null;
  const k = (x: unknown) => Math.round(num(x, 0, -100, 100));
  return { ...v, brightness: k(v.brightness), contrast: k(v.contrast), temperature: k(v.temperature), saturation: k(v.saturation) };
}

function look(v: unknown): Look {
  const r = obj(v);
  const d = defaultLook();
  const c = obj(r.crop);
  const side = (x: unknown) => num(x, 0, 0, 0.95);
  const crop = { left: side(c.left), top: side(c.top), right: side(c.right), bottom: side(c.bottom) };
  // Two opposite sides never eat the whole picture.
  if (crop.left + crop.right > 0.95) crop.right = 0.95 - crop.left;
  if (crop.top + crop.bottom > 0.95) crop.bottom = 0.95 - crop.top;
  return {
    ...r,
    fit: oneOf(r.fit, ["fill", "contain", "stretch"] as const, d.fit),
    scale: num(r.scale, 1, 0.05, 20),
    x: num(r.x, 0, -5, 5),
    y: num(r.y, 0, -5, 5),
    rotation: num(r.rotation, 0, -360, 360),
    flipH: bool(r.flipH),
    flipV: bool(r.flipV),
    crop,
    opacity: num(r.opacity, 1, 0, 1),
  };
}

function follow(v: unknown): Follow | null {
  if (!isObj(v)) return null;
  return { ...v, when: oneOf(v.when, ["after", "end"] as const, "after"), seconds: num(v.seconds, 0, 0, 86400) };
}

function image(v: unknown): ImageRef | null {
  if (!isObj(v) || !str(v.part)) return null;
  return { ...v, part: str(v.part), width: num(v.width, 0, 0), height: num(v.height, 0, 0) };
}

function video(v: unknown): VideoRef | undefined {
  if (!isObj(v) || !str(v.path)) return undefined;
  return { ...v, path: str(v.path), sha256: str(v.sha256), size: num(v.size, 0, 0), duration: num(v.duration, 0, 0), width: num(v.width, 0, 0), height: num(v.height, 0, 0) };
}

function play(v: unknown): Play {
  const r = obj(v);
  const start = num(r.in, 0, 0);
  const out = typeof r.out === "number" && r.out > start ? r.out : null;
  return {
    ...defaultPlay(),
    ...r,
    in: start,
    out,
    volume: num(r.volume, 1, 0, 1),
    speed: num(r.speed, 1, 0.25, 4),
    end: oneOf(r.end, ["hold", "black", "loop"] as const, "hold"),
    fadeIn: num(r.fadeIn, 0, 0, MAX_FADE),
    fadeOut: num(r.fadeOut, 0, 0, MAX_FADE),
  };
}

function textStyle(v: unknown): TextStyle | null {
  if (!isObj(v) || !str(v.id)) return null;
  const d = defaultStyles().find((s) => s.id === v.id) ?? defaultStyles()[0]!;
  return {
    ...d,
    ...v,
    id: str(v.id),
    name: str(v.name),
    font: str(v.font, d.font),
    size: num(v.size, d.size, 1, 60),
    weight: ([400, 600, 700] as const).find((w) => w === v.weight) ?? d.weight,
    italic: bool(v.italic, d.italic),
    color: hexColor(v.color, d.color),
    align: oneOf(v.align, ["left", "center", "right"] as const, d.align),
    position: oneOf(v.position, ["top", "middle", "bottom"] as const, d.position),
    margin: num(v.margin, d.margin, 0, 45),
    shadow: bool(v.shadow, d.shadow),
    box: num(v.box, d.box, 0, 1),
  };
}

function source(v: unknown): Source | null {
  if (!isObj(v) || !str(v.path)) return null;
  return { ...v, type: oneOf(v.type, ["pptx", "pdf"] as const, "pptx"), path: str(v.path), sha256: str(v.sha256) };
}

/** Ids are unique in the whole show: a copy made by hand in the file gets a new one. */
type Ids = (v: unknown) => string;
function idKeeper(): Ids {
  const seen = new Set<string>();
  return (v) => {
    let id = str(v);
    if (!id || seen.has(id)) id = uid();
    seen.add(id);
    return id;
  };
}

function step(v: unknown, ids: Ids): Step | null {
  if (!isObj(v)) return null;
  const kind = STEP_KINDS.find((k) => k === v.kind);
  if (!kind) return null;
  const s: Step = {
    ...v,
    id: ids(v.id),
    kind,
    name: str(v.name),
    notes: str(v.notes),
    layer: oneOf(v.layer, LAYERS, defaultLayer(kind)),
    keepAbove: bool(v.keepAbove),
    outputs: Array.isArray(v.outputs) ? v.outputs.filter((o): o is string => typeof o === "string") : null,
    skip: bool(v.skip),
    transition: transition(v.transition),
    follow: follow(v.follow),
    look: look(v.look),
    color: color(v.color),
  };
  if (s.outputs?.length === 0) s.outputs = null;
  if (typeof v.thumb !== "string") delete s.thumb;
  if (kind === "image") {
    const i = image(v.image);
    if (i) s.image = i;
    else delete s.image;
  }
  if (kind === "video") {
    const f = video(v.video);
    if (f) s.video = f;
    else delete s.video;
    s.play = play(v.play);
  }
  if (kind === "color") {
    const f = obj(v.fill);
    const colors = list(f.colors).map((c) => hexColor(c, "")).filter(Boolean).slice(0, 2);
    s.fill = { ...f, colors: colors.length ? colors : ["#1C2B4A"], angle: num(f.angle, 180, 0, 360) };
  }
  if (kind === "text") s.text = { ...obj(v.text), text: str(obj(v.text).text), style: str(obj(v.text).style, "title") };
  if (kind === "timer") {
    const t = obj(v.timer);
    s.timer = { ...t, mode: oneOf(t.mode, ["down", "up", "clock"] as const, "down"), seconds: num(t.seconds, 900, 0, 86400), style: str(t.style, "title") };
  }
  if (kind === "camera") s.camera = { ...obj(v.camera), label: str(obj(v.camera).label), deviceId: str(obj(v.camera).deviceId) };
  if (kind === "live") {
    s.layer = "background";
    s.live = { ...obj(v.live), path: str(obj(v.live).path) };
  }
  if (isObj(v.slide)) s.slide = { ...v.slide, id: num(v.slide.id, 0), number: num(v.slide.number, 0), title: str(v.slide.title), notes: str(v.slide.notes), hidden: bool(v.slide.hidden) };
  else delete s.slide;
  return s;
}

function entry(v: unknown, ids: Ids): Entry | null {
  if (!isObj(v)) return null;
  if (v.kind !== "group") return step(v, ids);
  const g: Group = {
    ...v,
    id: ids(v.id),
    kind: "group",
    name: str(v.name),
    source: source(v.source),
    auto: typeof v.auto === "number" && v.auto > 0 ? num(v.auto, 5, 0.1, 86400) : null,
    loop: bool(v.loop),
    steps: list(v.steps).map((s) => step(s, ids)).filter((s) => s !== null),
  };
  return g;
}

const point = (v: unknown, d: Point): Point => {
  const p = list(v);
  return [num(p[0], d[0], -1, 2), num(p[1], d[1], -1, 2)];
};

function mask(v: unknown): Mask | null {
  if (!isObj(v)) return null;
  const points = list(v.points).map((p) => point(p, [0, 0]));
  if (points.length < 3) return null;
  return { ...v, id: str(v.id) || uid(), name: str(v.name), points, soft: num(v.soft, 0, 0, 1) };
}

function output(v: unknown): Output | null {
  if (!isObj(v) || !/^[A-Za-z0-9-]{1,64}$/.test(str(v.id))) return null;
  const d = newOutput(str(v.id), str(v.name));
  const c = list(v.corners);
  const e = obj(v.edges);
  const edge = (x: unknown) => num(x, 0, 0, 0.5);
  const m = v.monitor;
  return {
    ...v,
    id: d.id,
    name: d.name,
    shows: oneOf(v.shows, ["program", "stage"] as const, "program"),
    monitor: isObj(m) ? { name: str(m.name), width: num(m.width, 0), height: num(m.height, 0), x: num(m.x, 0), y: num(m.y, 0) } : null,
    mirror: bool(v.mirror),
    rotation: ([0, 90, 180, 270] as const).find((r) => r === v.rotation) ?? 0,
    corners: [point(c[0], d.corners[0]), point(c[1], d.corners[1]), point(c[2], d.corners[2]), point(c[3], d.corners[3])],
    edges: { left: edge(e.left), top: edge(e.top), right: edge(e.right), bottom: edge(e.bottom) },
    masks: list(v.masks).map(mask).filter((x) => x !== null),
    brightness: num(v.brightness, 1, 0, 1),
  };
}

/** The show of a parsed `show.json`. Missing fields get their defaults (the launcher writes only title and id). */
export function parseShow(v: unknown): Show {
  if (!isObj(v) || v.format !== FORMAT) throw new ParseError("not-show");
  if (typeof v.formatVersion !== "number") throw new ParseError("not-show");
  if (v.formatVersion > FORMAT_VERSION) throw new ParseError("newer");
  const ids = idKeeper();
  const seen = new Set<string>();
  const outputs = list(v.outputs)
    .map(output)
    .filter((o): o is Output => !!o && !seen.has(o.id) && !!seen.add(o.id));
  const styles = list(v.textStyles).map(textStyle).filter((s) => s !== null);
  for (const d of defaultStyles()) if (!styles.some((s) => s.id === d.id)) styles.push(d);
  const safety = obj(v.safety);
  const show: Show = {
    ...(v as object),
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    id: str(v.id) || uid(),
    title: str(v.title),
    entries: list(v.entries).map((e) => entry(e, ids)).filter((e) => e !== null),
    outputs: outputs.length ? outputs : [newOutput("main", "")],
    transition: transition(v.transition) ?? { ...DEFAULT_TRANSITION },
    color: color(v.color) ?? { ...NEUTRAL },
    textStyles: styles,
    safety: { ...safety, image: image(safety.image), fade: num(safety.fade, 1, 0, MAX_FADE) },
    blackFade: num(v.blackFade, 2, 0, MAX_FADE),
  };
  return show;
}

export function parseShowText(text: string): Show {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new ParseError("damaged");
  }
  return parseShow(v);
}

export const serializeShow = (show: Show, version: string): string => JSON.stringify({ ...show, savedWith: { app: "Video", version } }, null, 2);
