import { useEffect, useRef } from "react";
import { create } from "zustand";
import { PAD_HOLD_MS, padButtonName, pads, usePadState, useT, type PadButton, type TFunc } from "@theatre-suite/core";
import { Icon, PadGlyph } from "@theatre-suite/ui";
import { needsHold, padActionLabel, padBlock, padMeaning, type PadAction, type PadBlock } from "../../lib/pad";
import { useSettings } from "../../store/settings";
import { useShow } from "../../store/show";
import { useUi } from "../../store/ui";
import { questionOpen } from "../desk/parts";
import { back, blackout, emergency, fadeToBlack, fromTheTop, go, leaveEmergency, pause } from "./actions";

/** The button of a held action that is down now (for the bar that fills up). */
const usePadHold = create<{ hold: { action: PadAction; button: PadButton } | null }>(() => ({ hold: null }));

const blockNow = (): PadBlock | null =>
  padBlock({
    on: useSettings.getState().settings.gamepad,
    dialog: !!useUi.getState().dialog || questionOpen(),
    locked: useShow.getState().locked,
    focused: document.hasFocus(),
  });

function run(t: TFunc, a: PadAction) {
  switch (a) {
    case "go":
      return go(t);
    case "back":
      return back(t);
    case "pause":
      return pause(t);
    case "top":
      return fromTheTop(t);
    case "blackout":
      return blackout(t);
    case "ftb":
      return fadeToBlack(t);
    case "emergency":
      if (useShow.getState().show.emergency) return leaveEmergency(t);
      // Holding the button is the confirmation that "E E" is on the keyboard.
      emergency(t);
      if (!useShow.getState().show.emergency) emergency(t);
  }
}

/** The controller in the Show: its buttons (Settings → Controller) do the commands of the evening. */
export function usePadKeys() {
  const t = useT();
  useEffect(() => {
    const endHold = () => usePadHold.getState().hold && usePadHold.setState({ hold: null });
    const stop = pads.listen({
      enabled: () => {
        const ok = blockNow() === null;
        if (!ok) endHold();
        return ok;
      },
      onEvent: (e) => {
        const s = useSettings.getState().settings;
        const m = padMeaning(s.padButtons, e);
        if (!m) return;
        if (m.what === "hold") return usePadHold.setState({ hold: { action: m.action, button: e.button } });
        if (needsHold(m.action)) endHold();
        if (m.what === "end") return;
        run(t, m.action);
        if (s.padVibrate) pads.vibrate(needsHold(m.action) ? { ms: 220, strong: 0.8, weak: 0.6 } : { ms: 70, strong: 0.3, weak: 0.5 });
      },
    });
    return () => {
      stop();
      endHold();
    };
  }, [t]);

  // The controller goes away in the middle of the show (battery, cable): say it, do not let the operator find out at the GO.
  const on = useSettings((s) => s.settings.gamepad);
  const name = usePadState().pad?.name ?? null;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (on && before.current && !name) {
      usePadHold.setState({ hold: null });
      useUi.getState().showToast(t("{name}: the controller is no longer connected. Use the keyboard or the buttons on the screen.", { name: before.current }), "error");
    }
    before.current = name;
  }, [on, name, t]);
}

/** In the bottom bar of the Show, when the controller is on in the Settings: connected, waiting, or held back by Lock. */
export function PadChip() {
  const t = useT();
  const on = useSettings((s) => s.settings.gamepad);
  const { pad } = usePadState();
  const locked = useShow((s) => s.locked);
  if (!on) return null;
  const state = !pad ? "off" : locked ? "lock" : "ok";
  const text = !pad ? t("Controller not connected") : locked ? t("Controller stopped by Lock") : pad.name;
  return (
    <button
      type="button"
      className="gv-padchip"
      data-state={state}
      disabled={locked}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => useUi.getState().openSettings("controller")}
      title={!pad ? t("Connect it by USB or Bluetooth and press any button on it.") : locked ? t("With Lock on the controller does nothing. Unlock to use it.") : t("The controller is connected. Click to see what each button does.")}
    >
      <Icon name="gamepad" size={15} />
      <span className="gv-padchip__text">{text}</span>
    </button>
  );
}

/** While the button of a dangerous action is held: which one, and how much is left. */
export function PadHold() {
  const t = useT();
  const hold = usePadHold((s) => s.hold);
  const kind = usePadState().pad?.kind;
  if (!hold) return null;
  return (
    <div className="gv-padhold" role="status">
      <PadGlyph button={hold.button} layout={kind === "xbox" ? "xbox" : "playstation"} size={20} title={padButtonName(hold.button, kind)} />
      <span>{t("Keep holding: {action}", { action: padActionLabel(t, hold.action) })}</span>
      <span className="gv-padhold__bar" key={hold.action} style={{ animationDuration: `${PAD_HOLD_MS}ms` }} />
    </div>
  );
}
