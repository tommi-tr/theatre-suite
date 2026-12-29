import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { Lang, PadButton, PadKind, ThemePref } from "@theatre-suite/core";
import { isTauri } from "../lib/api";
import type { PadMap } from "../lib/pad";
import type { SceneryPlacement } from "../model/types";
import type { StageDetail } from "../stage/types";
import type { StageDoc } from "../stage/scene";

/**
 * The windows next to the main one ("side windows"): the instructions of the controller and the live stage. Real windows
 * of the system, to put on a second screen. They hold nothing: the main window tells them what to show, they answer with
 * what the person does. In the app the messages are Tauri events, in the browser preview a BroadcastChannel.
 */

export const SIDES = ["guide", "stage"] as const;
export type Side = (typeof SIDES)[number];

/** How the live stage is seen. */
export const STAGE_VIEWS = ["front", "plan", "both", "free"] as const;
export type StageSeen = (typeof STAGE_VIEWS)[number];

export interface SideLook {
  lang: Lang;
  theme: ThemePref;
}
export interface GuideNow {
  map: PadMap;
  kind: PadKind;
  down: readonly PadButton[];
}
/** The words around the live stage. */
export interface StageInfo {
  title: string | null;
  next: string | null;
  /** Progress 0–1 of the transition running, null = none. */
  fade: number | null;
  dark: "blackout" | "ftb" | null;
  emergency: boolean;
  /** Something is really going out (a cable, or the simulated output); otherwise the picture is what the desk would do. */
  sending: boolean;
  seen: StageSeen;
  detail: StageDetail;
}

/** From the main window. */
export type ToSide =
  | { k: "look"; look: SideLook }
  | { k: "guide"; guide: GuideNow }
  | { k: "stage"; doc: StageDoc | null }
  | { k: "scenery"; scenery: readonly SceneryPlacement[] | "all" }
  | { k: "values"; values: number[] }
  | { k: "info"; info: StageInfo };

export interface SideKey {
  type: "keydown" | "keyup";
  key: string;
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat: boolean;
}
/** From a side window. */
export type FromSide = { k: "hello" } | { k: "bye" } | { k: "focus"; on: boolean } | { k: "key"; key: SideKey } | { k: "print" } | { k: "phone" } | { k: "seen"; seen: StageSeen };

const EVENT = "granvelo-side";
const label = (s: Side) => `side-${s}`;

let channel: BroadcastChannel | null = null;
const bus = () => (channel ??= new BroadcastChannel(EVENT));
type Packet = { to: Side | "main"; from: Side | "main"; m: unknown };

function post(to: Side | "main", from: Side | "main", m: unknown) {
  if (isTauri) void emitTo(to === "main" ? "main" : label(to), EVENT, { to, from, m } satisfies Packet).catch(() => {});
  else bus().postMessage({ to, from, m } satisfies Packet);
}
function hear(me: Side | "main", fn: (m: unknown, from: Side | "main") => void): () => void {
  const got = (p: Packet) => {
    if (p?.to === me) fn(p.m, p.from);
  };
  if (isTauri) {
    const stop = getCurrentWebviewWindow().listen<Packet>(EVENT, (e) => got(e.payload));
    return () => void stop.then((f) => f());
  }
  const on = (e: MessageEvent<Packet>) => got(e.data);
  bus().addEventListener("message", on);
  return () => bus().removeEventListener("message", on);
}

export const tellSide = (to: Side, m: ToSide) => post(to, "main", m);
export const tellMain = (from: Side, m: FromSide) => post("main", from, m);
export const hearSides = (fn: (m: FromSide, from: Side) => void) => hear("main", (m, from) => fn(m as FromSide, from as Side));
export const hearMain = (me: Side, fn: (m: ToSide) => void) => hear(me, (m) => fn(m as ToSide));

const SIZE: Record<Side, string> = { guide: "width=900,height=720", stage: "width=1100,height=640" };
const popups = new Map<Side, Window>();

/** Opens the window, or brings it to the front. */
export async function openSide(s: Side, title: string): Promise<void> {
  if (isTauri) return invoke("side_open", { side: s, title });
  const w = window.open(`${location.pathname}?side=${s}`, label(s), `popup,${SIZE[s]}`);
  if (!w) throw new Error("The browser did not let the window open");
  popups.set(s, w);
}
export async function closeSide(s: Side): Promise<void> {
  if (isTauri) return invoke("side_close", { side: s });
  popups.get(s)?.close();
}

/** Which side window this page is, null = the main one. */
export function thisSide(): Side | null {
  const v = new URLSearchParams(location.search).get("side");
  return SIDES.find((s) => s === v) ?? null;
}
