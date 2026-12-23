import { useEffect, useRef } from "react";
import { create } from "zustand";
import { padCommands, pads, usePadState, useT, type PadButton, type TFunc } from "@theatre-suite/core";
import { PadChip as Chip, PadHoldBar } from "@theatre-suite/ui";
import { needsHold, padActionLabel, padBlock, type PadAction, type PadBlock } from "../../lib/pad";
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
  useEffect(
    () =>
      padCommands<PadAction>({
        enabled: () => blockNow() === null,
        map: () => useSettings.getState().settings.padButtons,
        kind: (a) => (needsHold(a) ? "hold" : "press"),
        onHold: (hold) => usePadHold.setState({ hold }),
        run: (a) => {
          run(t, a);
          if (useSettings.getState().settings.padVibrate) pads.vibrate(needsHold(a) ? { ms: 220, strong: 0.8, weak: 0.6 } : { ms: 70, strong: 0.3, weak: 0.5 });
        },
      }),
    [t],
  );

  // The controller goes away in the middle of the show (battery, cable): say it, do not let the operator find out at the GO.
  const on = useSettings((s) => s.settings.gamepad);
  const name = usePadState().pad?.name ?? null;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (on && before.current && !name) {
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
  return (
    <Chip
      state={!pad ? "off" : locked ? "idle" : "ok"}
      text={!pad ? t("Controller not connected") : locked ? t("Controller stopped by Lock") : pad.name}
      disabled={locked}
      onClick={() => useUi.getState().openSettings("controller")}
      title={!pad ? t("Connect it by USB or Bluetooth and press any button on it.") : locked ? t("With Lock on the controller does nothing. Unlock to use it.") : t("The controller is connected. Click to see what each button does.")}
    />
  );
}

/** While the button of a dangerous action is held: which one, and how much is left. */
export function PadHold() {
  const t = useT();
  const hold = usePadHold((s) => s.hold);
  const kind = usePadState().pad?.kind;
  if (!hold) return null;
  return (
    <PadHoldBar button={hold.button} kind={kind}>
      {t("Keep holding: {action}", { action: padActionLabel(t, hold.action) })}
    </PadHoldBar>
  );
}
