import { createElement } from "react";
import { makeT, pads, type Lang, type TFunc } from "@theatre-suite/core";
import { DICTS } from "../i18n";
import { channelColor, channelLabel, fixtureType } from "../model/fixtureTypes";
import { intensityOf } from "../model/desk";
import { intensityIndexes, valuesOf, visibleLight } from "../model/universe";
import type { FixtureValues, GranveloDoc, Id } from "../model/types";
import { addressRange, listData } from "../print/printData";
import { useDesk } from "../store/desk";
import { useDoc } from "../store/doc";
import { isSending, useOutput } from "../store/output";
import { useSettings } from "../store/settings";
import { useShow } from "../store/show";
import { useUi, type Mode } from "../store/ui";
import { api, isTauri, onEvent, type PhoneInfo } from "./api";
import type { PadMap } from "./pad";

/**
 * The phone remote (Connections → Phone): what the technicians' phones see — the lights with their faders, groups and Grand
 * Master, GO / Back / Pause, the DMX addresses, the light plot — and what their commands do. The page itself is in
 * `src-tauri/src/remote/phone.html`; the native side only serves it. Every command goes through the same stores as the
 * screen: Lock, Blind and the emergency are respected, and the faders move only in Banco and Show (where the desk owns
 * the output).
 */

export interface PhoneChannel {
  /** Label, colour of the light (swatch), value, DMX address. */
  l: string;
  c: string;
  v: number;
  a: number | null;
}

export interface PhoneLight {
  id: Id;
  n: number;
  name: string;
  type: string;
  /** "021–023", or "" without address. */
  addr: string;
  addr0: number | null;
  unused: boolean;
  /** Where it is ("1ª americana", "In sala"…), for the list. */
  place: string;
  /** Colour it makes now (lens), or null when dark. */
  lens: string | null;
  /** The level of its intensity (one fader), or null when it has none (smoke). */
  int: number | null;
  intLabel: string;
  intColor: string;
  ch: PhoneChannel[];
}

export interface PhoneView {
  open: boolean;
  lang: Lang;
  title: string;
  /** The page with the instructions of the controller is there. */
  pad: boolean;
  mode: Mode;
  /** The faders move the lights (Banco or Show open on the computer). */
  deskLive: boolean;
  locked: boolean;
  emergency: boolean;
  /** Number of the memory edited in Blind, or "" when Blind is off. */
  blind: string;
  dark: boolean;
  units: "dmx" | "percent";
  output: "ok" | "sim" | "off" | "lost";
  show: { live: string; ready: string; fading: boolean; paused: boolean } | null;
  gm: number;
  groups: { id: Id; name: string; level: number }[];
  lights: PhoneLight[];
}

export interface PhoneInputs {
  doc: GranveloDoc | null;
  values: FixtureValues;
  mode: Mode;
  lang: Lang;
  units: "dmx" | "percent";
  /** A controller is in use on the computer. */
  pad?: boolean;
  locked: boolean;
  blindMemoryId: Id | null;
  grandMaster: number;
  show: { liveId: Id | null; readyId: Id | null; fading: boolean; paused: boolean; emergency: boolean; dark: boolean };
  output: PhoneView["output"];
}

/** What the phone shows (pure: tested). */
export function phoneView(i: PhoneInputs, t: TFunc): PhoneView {
  const doc = i.doc;
  const base = { lang: i.lang, mode: i.mode, units: i.units, output: i.output, pad: !!i.pad };
  if (!doc) return { ...base, open: false, title: "", deskLive: false, locked: false, emergency: false, blind: "", dark: false, show: null, gm: i.grandMaster, groups: [], lights: [] };
  const memName = (id: Id | null) => {
    const m = id ? doc.memories.find((x) => x.id === id) : null;
    return m ? `${m.number} · ${m.label || t("Memory {n}", { n: m.number })}` : "";
  };
  const byId = new Map(doc.fixtures.map((f) => [f.id, f]));
  const lights: PhoneLight[] = [];
  for (const g of listData(doc, t, i.lang).groups)
    for (const r of g.rows) {
      const f = byId.get(r.id);
      if (!f) continue;
      const row = valuesOf(f, i.values);
      const vis = visibleLight(f, row);
      const hasInt = intensityIndexes(f).length > 0;
      const main = f.channels.find((c) => c.function === "dimmer");
      lights.push({
        id: f.id,
        n: f.number,
        name: f.name || t(fixtureType(f.typeId).name),
        type: t(fixtureType(f.typeId).name),
        addr: f.address === null ? "" : addressRange(f),
        addr0: f.address,
        unused: f.unused,
        place: g.title,
        lens: vis.hue && vis.level > 0 ? vis.color : null,
        int: hasInt ? intensityOf(f, row) : null,
        intLabel: main ? t("Main") : t("Intensity"),
        intColor: vis.hue ?? "#A7AAB3",
        ch: f.channels.map((c, k) => {
          const lab = channelLabel(c);
          return { l: lab.custom ? lab.text : t(lab.text), c: channelColor(c.function, f.typeId), v: row[k], a: f.address === null ? null : f.address + k };
        }),
      });
    }
  return {
    ...base,
    open: true,
    title: doc.title,
    deskLive: i.mode === "desk" || i.mode === "show",
    locked: i.locked,
    emergency: i.show.emergency,
    blind: i.blindMemoryId ? String(doc.memories.find((m) => m.id === i.blindMemoryId)?.number ?? "") : "",
    dark: i.show.dark,
    show: { live: memName(i.show.liveId), ready: memName(i.show.readyId), fading: i.show.fading, paused: i.show.paused },
    gm: i.grandMaster,
    groups: doc.groups.map((g) => ({ id: g.id, name: g.name, level: g.level })),
    lights,
  };
}

/** The inputs of `phoneView` from the stores, now. */
function inputsNow(): PhoneInputs {
  const desk = useDesk.getState();
  const st = useShow.getState();
  const s = useSettings.getState().settings;
  const status = useOutput.getState().status;
  const output: PhoneView["output"] = !isSending(status) ? (status.link.state === "lost" ? "lost" : "off") : status.link.state === "simulated" ? "sim" : "ok";
  return {
    doc: useDoc.getState().doc,
    values: desk.blind ? desk.blind.values : desk.values,
    mode: useUi.getState().mode,
    lang: s.language,
    units: s.units,
    pad: s.gamepad,
    locked: st.locked,
    blindMemoryId: desk.blind?.memoryId ?? null,
    grandMaster: desk.grandMaster,
    show: {
      liveId: st.show.liveId,
      readyId: st.show.readyId,
      fading: !!st.show.fade,
      paused: st.show.fade?.pausedAt != null,
      emergency: !!st.show.emergency,
      dark: st.show.blackout || st.show.ftb,
    },
    output,
  };
}

/**
 * The light plot as markup for the phone: the same drawing of the screen, with the names of the bars above them (a phone
 * is narrow). `phone.html` gives it its colours. react-dom/server and the plot load only when the phone remote is on.
 */
export async function plotMarkup(doc: GranveloDoc, t: TFunc, lang: Lang): Promise<string> {
  const [{ renderToStaticMarkup }, { PlotDrawing }, { plotLayout }] = await Promise.all([import("react-dom/server"), import("../plot/PlotDrawing"), import("../plot/layout")]);
  if (!doc.fixtures.length && !doc.trusses.length) return "";
  const plot = plotLayout(doc, t, lang, { addresses: true, names: false, labels: "above" });
  const { x0, y0, x1, y1 } = plot.box;
  return renderToStaticMarkup(createElement("svg", { viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, "data-width": Math.round(x1 - x0), role: "img", "aria-label": t("Light plot") }, createElement(PlotDrawing, { t, plot, colours: true })));
}

/** The instructions of the controller as markup for the phone (the same page of the panel and of the paper). */
export async function padMarkup(t: TFunc, map: PadMap): Promise<string> {
  const [{ renderToStaticMarkup }, { PadPage }] = await Promise.all([import("react-dom/server"), import("../modes/pad/PadPage")]);
  return renderToStaticMarkup(createElement(PadPage, { t, map, kind: pads.getState().pad?.kind }));
}

/** A command from a phone (see phone.html). Returns false when it was refused (Lock, emergency, wrong mode…). */
export type PhoneCommand =
  | { action: "go" | "back" | "pause" }
  | { action: "ch"; id: Id; i: number; v: number }
  | { action: "in"; id: Id; v: number }
  | { action: "group"; id: Id; v: number }
  | { action: "gm"; v: number };

export interface PhoneHandlers {
  go: () => void;
  back: () => void;
  pause: () => void;
  setChannel: (id: Id, i: number, v: number) => void;
  setIntensity: (id: Id, v: number) => void;
  setGroup: (id: Id, v: number) => void;
  setGrandMaster: (v: number) => void;
}

const level = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(255, Math.max(0, Math.round(v))) : null);

/** Runs a phone command with the rules of the screen (pure decision: tested). */
export function runPhoneCommand(c: PhoneCommand, ctx: { mode: Mode; locked: boolean; emergency: boolean }, h: PhoneHandlers): boolean {
  if (c.action === "go" || c.action === "back" || c.action === "pause") {
    if (ctx.mode !== "show") return false;
    h[c.action]();
    return true;
  }
  if (ctx.locked || ctx.emergency || (ctx.mode !== "desk" && ctx.mode !== "show")) return false;
  const v = level((c as { v?: unknown }).v);
  if (v === null) return false;
  switch (c.action) {
    case "ch":
      if (typeof c.id !== "string" || !Number.isInteger(c.i)) return false;
      h.setChannel(c.id, c.i, v);
      return true;
    case "in":
      if (typeof c.id !== "string") return false;
      h.setIntensity(c.id, v);
      return true;
    case "group":
      if (typeof c.id !== "string") return false;
      h.setGroup(c.id, v);
      return true;
    case "gm":
      h.setGrandMaster(v);
      return true;
    default:
      return false;
  }
}

/** Keeps the native page in step with the app while the phone remote is on. Returns the stop function. */
export function startPhone(handlers: PhoneHandlers): () => void {
  if (!isTauri) return () => {};
  let on = useSettings.getState().settings.phoneEnabled;
  let timer: number | null = null;
  let plotTimer: number | null = null;
  let lastView = "";
  let plotSeq = 0;
  let padKindSent = pads.getState().pad?.kind;
  const tOf = () => makeT(DICTS, useSettings.getState().settings.language);
  const push = () => {
    if (!on || timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      const json = JSON.stringify(phoneView(inputsNow(), tOf()));
      if (json === lastView) return;
      lastView = json;
      api.phoneUpdate(json).catch(() => {});
    }, 120);
  };
  const pushPlot = () => {
    if (!on) return;
    if (plotTimer !== null) window.clearTimeout(plotTimer);
    plotTimer = window.setTimeout(() => {
      plotTimer = null;
      const doc = useDoc.getState().doc;
      const lang = useSettings.getState().settings.language;
      const seq = ++plotSeq;
      (doc ? plotMarkup(doc, tOf(), lang) : Promise.resolve(""))
        // Only the latest plot is sent: an older one still rendering must not overwrite it.
        .then((html) => (seq === plotSeq && on ? api.phonePlot(html) : undefined))
        .catch((e) => console.error("[phone] plot", e));
    }, 800);
  };
  const pushPad = () => {
    const s = useSettings.getState().settings;
    if (!on) return;
    (s.gamepad ? padMarkup(tOf(), s.padMap) : Promise.resolve("")).then((html) => (on ? api.phonePad(html) : undefined)).catch((e) => console.error("[phone] controller", e));
  };
  const turn = (v: boolean) => {
    on = v;
    api.phoneEnable(v).catch(() => {});
    if (v) {
      lastView = "";
      push();
      pushPlot();
      pushPad();
    }
  };
  if (on) turn(true);
  const subs = [
    useSettings.subscribe((s, p) => {
      if (s.settings.phoneEnabled !== on) turn(s.settings.phoneEnabled);
      else if (s.settings.language !== p.settings.language || s.settings.units !== p.settings.units) {
        push();
        pushPlot();
      }
      if (s.settings.gamepad !== p.settings.gamepad || s.settings.padMap !== p.settings.padMap || s.settings.language !== p.settings.language) {
        push();
        pushPad();
      }
    }),
    // The names of the buttons follow the controller (A B X Y on an Xbox one).
    pads.subscribe(() => {
      const kind = pads.getState().pad?.kind;
      if (kind === padKindSent) return;
      padKindSent = kind;
      pushPad();
    }),
    useDoc.subscribe((s, p) => {
      push();
      if (s.doc !== p.doc) pushPlot();
    }),
    useDesk.subscribe(push),
    useShow.subscribe(push),
    useUi.subscribe((s, p) => s.mode !== p.mode && push()),
    useOutput.subscribe((s, p) => s.status !== p.status && push()),
  ];
  const un = onEvent<PhoneCommand>("phone-cmd", (c) => {
    const st = useShow.getState();
    runPhoneCommand(c, { mode: useUi.getState().mode, locked: st.locked, emergency: !!st.show.emergency }, handlers);
  });
  return () => {
    for (const s of subs) s();
    if (timer !== null) window.clearTimeout(timer);
    if (plotTimer !== null) window.clearTimeout(plotTimer);
    void un.then((f) => f());
  };
}

export type { PhoneInfo };
