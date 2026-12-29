import { useEffect } from "react";
import { pads, useLang, useT } from "@theatre-suite/core";
import { appWindow, isTauri } from "../lib/api";
import { heldUniverse, shownUniverse } from "../model/desk";
import { PadSheet } from "../modes/pad/PadPage";
import { memoryTitle } from "../modes/pad/engine";
import { questionOpen } from "../modes/desk/parts";
import { printSheets } from "../print/printLayer";
import "../print/print.css";
import { useDesk } from "../store/desk";
import { useDoc } from "../store/doc";
import { isSending, useOutput } from "../store/output";
import { effectiveDetail } from "../store/previewDetail";
import { useSettings } from "../store/settings";
import { useShow } from "../store/show";
import { useUi } from "../store/ui";
import { hearSides, tellSide, type StageInfo } from "./link";
import { closeSides, useSide } from "./store";
import type { StageDoc } from "../stage/scene";

/**
 * The main window's half of the side windows: tells each one what to show, whenever it changes, and does what they ask.
 */

/** What is on stage: what goes out when something does, otherwise what the desk would send (Blind never counts). */
export function liveValues(): number[] {
  const out = useOutput.getState();
  if (isSending(out.status)) return Array.from(out.output);
  const doc = useDoc.getState().doc;
  if (!doc) return [];
  const { values, override, grandMaster } = useDesk.getState();
  const { blackout, ftbLevel } = out.live.master;
  const gm = blackout ? 0 : Math.round(grandMaster * ftbLevel);
  return Array.from(override ? heldUniverse(doc, override(doc, values), gm) : shownUniverse(doc, values, gm));
}

/** Runs `fn` now or, when it was run a moment ago, at the end of the pause: the last state always gets there. */
function paced(ms: number, fn: () => void) {
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    timer = null;
    last = performance.now();
    fn();
  };
  return {
    call: () => {
      if (timer) return;
      const wait = last + ms - performance.now();
      if (wait <= 0) run();
      else timer = setTimeout(run, wait);
    },
    stop: () => {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}

let started = 0;

export function SideHost() {
  const t = useT();
  const lang = useLang();
  const theme = useSettings((s) => s.settings.theme);
  const guide = useSide((s) => s.open.guide);
  const stage = useSide((s) => s.open.stage);

  // What they say.
  useEffect(() => {
    const stop = hearSides((m, from) => {
      const set = (n: number) => useSide.setState((s) => ({ open: { ...s.open, [from]: n } }));
      switch (m.k) {
        case "hello":
          return set(++started);
        case "bye":
          useSide.setState((s) => ({ focused: s.focused === from ? null : s.focused }));
          return set(0);
        case "focus":
          return useSide.setState((s) => ({ focused: m.on ? from : s.focused === from ? null : s.focused }));
        case "key": {
          // The keys of the evening work whichever window was clicked last: Space is always GO.
          if (useUi.getState().mode !== "show" || useUi.getState().dialog || questionOpen()) return;
          const { type, ...init } = m.key;
          document.body.dispatchEvent(new KeyboardEvent(type, { ...init, bubbles: true, cancelable: true }));
          return;
        }
        case "print": {
          const map = useSettings.getState().settings.padMap;
          if (isTauri) void appWindow.setFocus().catch(() => {});
          printSheets([{ sheet: <PadSheet t={t} map={map} kind={pads.getState().pad?.kind ?? "playstation"} />, paper: { widthMm: 297, heightMm: 210, marginMm: 10 }, title: t("Granvelo · controller") }]).catch((e) => useUi.getState().showToast(String(e), "error"));
          return;
        }
        case "phone":
          if (isTauri) void appWindow.setFocus().catch(() => {});
          return useUi.getState().openDialog("phone");
        case "seen":
          return useSettings.getState().update({ stageSeen: m.seen });
      }
    });
    if (isTauri) return stop;
    // In the browser nothing closes them with the page.
    addEventListener("pagehide", closeSides);
    return () => {
      removeEventListener("pagehide", closeSides);
      stop();
    };
  }, [t]);

  useEffect(() => {
    for (const s of ["guide", "stage"] as const) if (s === "guide" ? guide : stage) tellSide(s, { k: "look", look: { lang, theme } });
  }, [guide, stage, lang, theme]);

  // The instructions: buttons chosen, and the ones pressed now.
  useEffect(() => {
    if (!guide) return;
    const tell = () => {
      const { pad, down } = pads.getState();
      tellSide("guide", { k: "guide", guide: { map: useSettings.getState().settings.padMap, kind: pad?.kind ?? "playstation", down } });
    };
    tell();
    const stops = [pads.subscribe(tell), useSettings.subscribe(tell)];
    return () => stops.forEach((f) => f());
  }, [guide]);

  // The stage.
  useEffect(() => {
    if (!stage) return;
    let drawn: StageDoc | null | undefined;
    let scenery: unknown;
    let said = "";
    let sent = "";
    const doc = paced(100, () => {
      const d = useDoc.getState().doc;
      const same = d && drawn && drawn.stage === d.stage && drawn.trusses === d.trusses && drawn.fixtures === d.fixtures && drawn.scenery === d.scenery;
      if (!same && !(d === null && drawn === null)) {
        // No points: they are notes for who works, not things on stage.
        drawn = d && { stage: d.stage, trusses: d.trusses, fixtures: d.fixtures, scenery: d.scenery, points: [] };
        tellSide("stage", { k: "stage", doc: drawn });
      }
      const live = d?.memories.find((m) => m.id === useDesk.getState().liveMemoryId);
      const pieces = live?.scenery ?? "all";
      if (pieces !== scenery) tellSide("stage", { k: "scenery", scenery: (scenery = pieces) as typeof pieces });
    });
    const values = paced(40, () => {
      const v = liveValues();
      const key = v.join();
      if (key === said) return;
      said = key;
      tellSide("stage", { k: "values", values: v });
    });
    const info = paced(100, () => {
      const d = useDoc.getState().doc;
      const { live, status } = useOutput.getState();
      const { readyId, emergency } = useShow.getState().show;
      const { settings } = useSettings.getState();
      const by = (id: string | null) => d?.memories.find((m) => m.id === id);
      const on = by(useDesk.getState().liveMemoryId);
      const next = useUi.getState().mode === "show" ? by(readyId) : undefined;
      const i: StageInfo = {
        title: on ? memoryTitle(t, on) : null,
        next: next ? memoryTitle(t, next) : null,
        fade: live.fade.active ? live.fade.progress : null,
        dark: live.master.blackout ? "blackout" : live.master.ftbTarget < 1 || live.master.ftbLevel < 1 ? "ftb" : null,
        emergency: !!emergency,
        sending: isSending(status),
        seen: settings.stageSeen,
        detail: effectiveDetail(settings.previewDetail, settings.autoDetail),
      };
      const key = JSON.stringify(i);
      if (key === sent) return;
      sent = key;
      tellSide("stage", { k: "info", info: i });
    });
    const all = [doc, values, info];
    const tell = () => all.forEach((p) => p.call());
    tell();
    const stops = [useDoc, useDesk, useOutput, useShow, useUi, useSettings].map((s) => (s.subscribe as (f: () => void) => () => void)(tell));
    return () => {
      stops.forEach((f) => f());
      all.forEach((p) => p.stop());
    };
  }, [stage, t]);

  return null;
}
