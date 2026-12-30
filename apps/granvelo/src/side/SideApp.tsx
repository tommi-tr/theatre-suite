import { useEffect, useState } from "react";
import { I18nProvider, useApplyTheme, useT } from "@theatre-suite/core";
import { Button, Icon, Segmented } from "@theatre-suite/ui";
import { DICTS } from "../i18n";
import { appWindow, isTauri } from "../lib/api";
import type { SceneryPlacement } from "../model/types";
import { PadPage } from "../modes/pad/PadPage";
import "../modes/pad/pad.css";
import { StageView } from "../stage";
import type { StageDoc } from "../stage/scene";
import { hearMain, tellMain, type GuideNow, type Side, type SideLook, type StageInfo, type StageSeen, type ToSide } from "./link";
import "./side.css";

/** What a side window shows: only what the main window told it. */
interface Told {
  look: SideLook | null;
  guide: GuideNow | null;
  doc: StageDoc | null;
  scenery: readonly SceneryPlacement[] | "all";
  values: number[];
  info: StageInfo | null;
}

function heard(s: Told, m: ToSide): Told {
  switch (m.k) {
    case "look":
      return { ...s, look: m.look };
    case "guide":
      return { ...s, guide: m.guide };
    case "stage":
      return { ...s, doc: m.doc };
    case "scenery":
      return { ...s, scenery: m.scenery };
    case "values":
      return { ...s, values: m.values };
    case "info":
      return { ...s, info: m.info };
  }
}

export function SideApp({ side }: { side: Side }) {
  const [told, setTold] = useState<Told>({ look: null, guide: null, doc: null, scenery: "all", values: [], info: null });
  useApplyTheme(told.look?.theme ?? "dark");
  useEffect(() => {
    const stop = hearMain(side, (m) => setTold((s) => heard(s, m)));
    // The listener needs a moment to be in place: the first words are asked for again until they come.
    tellMain(side, { k: "hello" });
    const focus = () => tellMain(side, { k: "focus", on: document.hasFocus() });
    const bye = () => tellMain(side, { k: "bye" });
    addEventListener("focus", focus);
    addEventListener("blur", focus);
    addEventListener("pagehide", bye);
    focus();
    return () => {
      stop();
      removeEventListener("focus", focus);
      removeEventListener("blur", focus);
      removeEventListener("pagehide", bye);
    };
  }, [side]);
  const met = !!told.look;
  useEffect(() => {
    if (met) return;
    const id = setInterval(() => {
      tellMain(side, { k: "hello" });
      tellMain(side, { k: "focus", on: document.hasFocus() });
    }, 400);
    return () => clearInterval(id);
  }, [met, side]);

  // Keys go to the main window (it takes them only in the Show); F11 and Esc are for this one.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const down = e.type === "keydown";
      if (e.key === "Tab") return;
      if (side === "stage" && (e.key === "F11" || (e.key === "Escape" && full()))) {
        e.preventDefault();
        if (down && !e.repeat) void setFull(e.key === "F11" ? !full() : false);
        return;
      }
      const { key, code, ctrlKey, shiftKey, altKey, metaKey, repeat } = e;
      if (key === " " || key === "Backspace" || key === "Enter") e.preventDefault();
      tellMain(side, { k: "key", key: { type: down ? "keydown" : "keyup", key, code, ctrlKey, shiftKey, altKey, metaKey, repeat } });
    };
    addEventListener("keydown", onKey, true);
    addEventListener("keyup", onKey, true);
    return () => {
      removeEventListener("keydown", onKey, true);
      removeEventListener("keyup", onKey, true);
    };
  }, [side]);

  if (!told.look) return null;
  return (
    <I18nProvider dicts={DICTS} lang={told.look.lang}>
      {side === "guide" ? <Guide now={told.guide} /> : <Live told={told} />}
    </I18nProvider>
  );
}

let isFull = false;
const full = () => isFull;
async function setFull(on: boolean) {
  isFull = on;
  dispatchEvent(new Event("gv-full"));
  if (isTauri) await appWindow.setFullscreen(on).catch(() => {});
  else await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {});
}

/** Clicking a button here must not take the keys of the show. */
const noFocus = (e: React.MouseEvent) => e.preventDefault();

function Guide({ now }: { now: GuideNow | null }) {
  const t = useT();
  if (!now) return null;
  return (
    <div className="ts-app gv-side">
      <header className="gv-side__bar" onMouseDown={noFocus}>
        <Icon name="gamepad" size={17} />
        <b>{t("Controller instructions")}</b>
        <span className="ts-spacer" />
        <Button variant="sm" icon="printer" onClick={() => tellMain("guide", { k: "print" })} title={t("Prints one A4 sheet, or makes a PDF")}>
          {t("Print or PDF")}
        </Button>
        <Button variant="sm" icon="phone" onClick={() => tellMain("guide", { k: "phone" })} title={t("The page “Controller” of the phone remote shows these instructions")}>
          {t("On the phone")}
        </Button>
      </header>
      <div className="gv-side__page">
        <PadPage t={t} map={now.map} kind={now.kind} down={now.down} />
      </div>
    </div>
  );
}

function Live({ told }: { told: Told }) {
  const t = useT();
  const { doc, info, values, scenery } = told;
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const on = () => setFullscreen(full());
    // Left with the keys of the browser or of the system.
    const web = () => {
      if (isTauri) return;
      isFull = !!document.fullscreenElement;
      on();
    };
    addEventListener("gv-full", on);
    document.addEventListener("fullscreenchange", web);
    return () => {
      removeEventListener("gv-full", on);
      document.removeEventListener("fullscreenchange", web);
    };
  }, []);
  if (!info) return null;
  const seen = info.seen;
  const views = seen === "both" ? (["front", "plan"] as const) : seen === "free" ? (["perspective"] as const) : ([seen] as const);
  return (
    <div className="ts-app gv-side">
      <header className="gv-side__bar" onMouseDown={noFocus}>
        {info.emergency ? <span className="gv-side__badge gv-side__badge--stop">{t("Emergency")}</span> : info.dark ? <span className="gv-side__badge">{info.dark === "blackout" ? "Blackout" : "Fade to black"}</span> : null}
        <b className="ts-ellipsis">{info.title ?? t("No memory on stage")}</b>
        {info.next ? (
          <span className="ts-muted ts-ellipsis">
            {t("Next GO")}: {info.next}
          </span>
        ) : null}
        <span className="ts-spacer" />
        <Segmented<StageSeen>
          small
          ariaLabel={t("Seen from")}
          value={seen}
          onChange={(v) => tellMain("stage", { k: "seen", seen: v })}
          options={[
            { value: "front", label: t("From the audience") },
            { value: "plan", label: t("From above") },
            { value: "both", label: t("Both") },
            { value: "free", label: "3D" },
          ]}
        />
        <Button variant="sm" icon="expand" onClick={() => void setFull(!fullscreen)} title="F11">
          {fullscreen ? t("Leave full screen") : t("Full screen")}
        </Button>
      </header>
      <div className="gv-side__fade" data-on={info.fade !== null ? "" : undefined}>
        <span style={{ width: `${(info.fade ?? 0) * 100}%` }} />
      </div>
      <div className="gv-side__stage">
        {doc
          ? views.map((camera) => (
              <StageView key={camera} doc={doc} camera={camera} margin={0.3} values={values} scenery={scenery} detail={info.detail} className="gv-side__view" label={camera === "plan" ? t("Stage seen from above") : t("Stage seen from the audience")} />
            ))
          : <p className="gv-side__empty">{t("No show open")}</p>}
      </div>
      {!info.sending && doc ? <p className="gv-side__note">{t("The DMX output is not connected: this is what the desk would do.")}</p> : null}
    </div>
  );
}
