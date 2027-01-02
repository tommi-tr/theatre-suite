import { useEffect, useRef, useState } from "react";
import { usePadState, useT } from "@theatre-suite/core";
import { Button, Icon, PadChip as Chip, PadHoldBar } from "@theatre-suite/ui";
import { fmtLevel } from "../../lib/format";
import { SHORT_HOLD_MS, padPress, padUsesText } from "../../lib/pad";
import { channelColor, channelLabel } from "../../model/fixtureTypes";
import { isHead, pointOf } from "../../model/heads";
import { valuesOf } from "../../model/universe";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { useSettings } from "../../store/settings";
import { useShow } from "../../store/show";
import { useUi } from "../../store/ui";
import { openConnections } from "../show/actions";
import { lightName } from "../setup/common";
import { currentLight, faderValue, holdText, memoryTitle, startPad, stopFor, usePad } from "./engine";
import { appFocused, toggleSide, useSide } from "../../side/store";
import "./pad.css";

/** Banco and Show: the controller works while they are open. */
export function usePadKeys() {
  const t = useT();
  useEffect(() => startPad(t), [t]);

  // The controller goes away in the middle of the show (battery, cable): say it, do not let the operator find out at the GO.
  const on = useSettings((s) => s.settings.gamepad);
  const name = usePadState().pad?.name ?? null;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (on && before.current && !name) {
      useUi.getState().showToast(t("{name}: the controller is no longer connected. If it has no cable, press its central button to wake it up. Meanwhile use the keyboard or the buttons on the screen.", { name: before.current }), "error");
    }
    before.current = name;
  }, [on, name, t]);
}

/** Is a controller there and in use? */
export const usePadActive = () => {
  const on = useSettings((s) => s.settings.gamepad);
  const { pad } = usePadState();
  return on && !!pad;
};

/** What the controller is working on: light, fader and its value, point of the stage, memory, fine movements. */
export function PadHud() {
  const t = useT();
  const active = usePadActive();
  const doc = useDoc((s) => s.doc);
  const units = useSettings((s) => s.settings.units);
  useUi((s) => s.fixtureId);
  const count = useUi((s) => s.selection.length);
  const mode = useUi((s) => s.mode);
  const { stop: chosen, fine, look } = usePad();
  const desk = useDesk();
  const locked = useShow((s) => s.locked);
  const readyId = useShow((s) => s.show.readyId);
  const uses = useOutput((s) => s.padUses);
  const { pad } = usePadState();
  if (!doc) return null;
  const hands = uses.length ? (
    <span className="gv-hud__cell gv-hud__live" title={t("The dynamic memory on stage is played with these: until it leaves they do not give their usual command.")}>
      <Icon name="sparkle" size={13} />
      <span className="ts-ellipsis">{t("You play the lights with {uses}", { uses: padUsesText(t, uses, { pad: active, stage: mode === "desk" }, pad?.kind) })}</span>
    </span>
  ) : null;
  // Without a controller there is only the keyboard and the mouse to tell.
  if (!active)
    return hands ? (
      <div className="gv-hud" role="status">
        {hands}
      </div>
    ) : null;
  const on = desk.blind ?? desk;
  const f = currentLight(doc);
  const stop = f && stopFor(f, chosen, !!doc.points?.length);
  const row = f ? valuesOf(f, on.values) : [];
  const ch = stop?.kind === "channel" && f ? f.channels[stop.index] : null;
  const label = !stop ? "" : ch ? (channelLabel(ch).custom ? channelLabel(ch).text : t(channelLabel(ch).text)) : stop.kind === "point" ? t("Point") : t("Intensity");
  const value = f && stop ? faderValue(f, stop, row) : 0;
  const tied = f ? pointOf(doc, on.ties[f.id]) : undefined;
  const loose = f && !tied ? pointOf(doc, on.loose[f.id]) : undefined;
  const memoryId = desk.blind ? desk.blind.memoryId : desk.liveMemoryId;
  const memory = doc.memories.find((m) => m.id === memoryId);
  const ready = mode === "show" ? doc.memories.find((m) => m.id === readyId) : undefined;
  return (
    <div className="gv-hud" role="status" aria-label={t("Controller")}>
      <Icon name="gamepad" size={16} />
      <span className="gv-hud__cell gv-hud__light">
        {f ? (
          <>
            <b>{f.number}</b>
            <span className="ts-ellipsis">{lightName(t, f)}</span>
            {count > 1 ? <span className="ts-muted">+{count - 1}</span> : null}
          </>
        ) : (
          <span className="ts-muted">{t("No light chosen")}</span>
        )}
      </span>
      {f && stop ? (
        <span className="gv-hud__cell">
          <span className="ts-muted">{label}</span>
          {stop.kind === "point" ? (
            <b>{tied?.name ?? "–"}</b>
          ) : (
            <>
              <b className="gv-hud__val">{fmtLevel(value, units)}</b>
              <span className="gv-hud__bar">
                <span style={{ width: `${(value / 255) * 100}%`, background: ch ? channelColor(ch.function, f.typeId) : "var(--text-2)" }} />
              </span>
            </>
          )}
        </span>
      ) : null}
      {f && isHead(f) && stop?.kind !== "point" && (tied || loose) ? (
        <span className="gv-hud__cell" data-tied={tied ? "" : undefined} data-loose={loose ? "" : undefined}>
          <Icon name={tied ? "link" : "alert"} size={13} />
          {tied ? tied.name : t("untied from {point}", { point: loose!.name })}
        </span>
      ) : null}
      {hands}
      {fine ? <span className="gv-hud__badge">{t("Fine")}</span> : null}
      {look ? <span className="gv-hud__badge">{look === "solo" ? t("Only this light") : t("Only its group")}</span> : null}
      {locked ? (
        <span className="gv-hud__badge">
          <Icon name="lock" size={12} /> {t("Locked")}
        </span>
      ) : null}
      <span className="ts-spacer" />
      <span className="gv-hud__cell gv-hud__mem">
        {ready ? (
          <>
            <span className="ts-muted">{t("Next GO")}</span>
            <b className="ts-ellipsis">{memoryTitle(t, ready)}</b>
          </>
        ) : (
          <>
            <b className="ts-ellipsis">{memory ? memoryTitle(t, memory) : t("New memory")}</b>
            {(desk.blind ? desk.blind.modified : desk.modified) ? <span className="gv-hud__dirty">{t("changed, not saved")}</span> : null}
          </>
        )}
      </span>
      <Button variant="ghost" iconOnly icon="info" aria-label={t("Controller instructions")} title={t("Controller instructions")} onMouseDown={(e) => e.preventDefault()} onClick={() => toggleSide(t, "guide")} />
    </div>
  );
}

/** Is Granvelo in front? Only then the controller acts, as the keyboard does. */
function useInFront(): boolean {
  const [, look] = useState(0);
  useSide((s) => s.focused);
  useEffect(() => {
    const again = () => look((n) => n + 1);
    window.addEventListener("focus", again);
    window.addEventListener("blur", again);
    return () => {
      window.removeEventListener("focus", again);
      window.removeEventListener("blur", again);
    };
  }, []);
  return appFocused();
}

/** In the bottom bar of the Show, when the controller is on in the Settings: connected, waiting for the window, or missing. */
export function PadChip() {
  const t = useT();
  const on = useSettings((s) => s.settings.gamepad);
  const { pad } = usePadState();
  const front = useInFront();
  if (!on) return null;
  return (
    <Chip
      state={!pad || !front ? "off" : "ok"}
      text={!pad ? t("Controller not connected") : !front ? t("Controller waiting: click on Granvelo") : t("Controller connected")}
      onClick={() => openConnections(t, "controller")}
      title={!pad ? t("Connect it by USB or Bluetooth and press any button on it.") : !front ? t("Another program is in front: the controller gives no commands, like the keyboard.") : t("The controller is connected. Click to see what each button does.")}
    />
  );
}

/** While a button that asks to be held is down: which command, and how much is left. */
export function PadHold() {
  const t = useT();
  const hold = usePad((s) => s.hold);
  const kind = usePadState().pad?.kind;
  if (!hold) return null;
  return (
    <PadHoldBar button={hold.button} kind={kind} holdMs={padPress(hold.action) === "short" ? SHORT_HOLD_MS : undefined}>
      {holdText(t, hold.action)}
    </PadHoldBar>
  );
}
