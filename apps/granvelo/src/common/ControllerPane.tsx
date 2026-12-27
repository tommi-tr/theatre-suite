import { useState } from "react";
import { assignPad, padButtonName, pads, usePadState, useT } from "@theatre-suite/core";
import { Button, PadAssign, Segmented, SettingsRow as Row, StatusLight, Switch } from "@theatre-suite/ui";
import { DEFAULT_PAD_MAP, PAD_ACTIONS, padActionLabel, padPress, usualPad, type PadSpeed } from "../lib/pad";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { useGuide } from "../modes/pad/guideStore";
import { PadLearn } from "./PadLearn";
import "../modes/pad/pad.css";

/** Settings → Controller: on/off, what is connected, which button does what (on the drawing), how it feels in the hand. */
export function ControllerPane() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  const { pad, last } = usePadState();
  const [learning, setLearning] = useState(false);
  const kind = pad?.kind ?? "playstation";
  if (learning) return <PadLearn onDone={() => setLearning(false)} />;
  const forget = () => {
    const id = pads.raw()?.id;
    if (!id) return;
    const { [id]: _gone, ...padLayouts } = s.padLayouts;
    update({ padLayouts });
  };
  return (
    <>
      <Row label={t("Use a controller")} hint={t("A PlayStation controller, or another one, moves the lights and gives GO in Desk and Show. It waits while a window is open; with Lock on only the commands of the evening work.")}>
        <Switch checked={s.gamepad} label={t("Use a controller")} onChange={(gamepad) => update({ gamepad })} />
      </Row>
      <div className="gv-pad__state" role="status">
        <StatusLight state={pad ? "ok" : "warn"} label={pad ? t("{name} connected", { name: pad.name }) : t("No controller seen")} strong />
        <span className="ts-field__hint">
          {!pad
            ? t("Connect it by USB or Bluetooth and press any button on it.")
            : !pad.standard
              ? t("Its buttons may be in another order: press “Recognise the buttons”.")
              : last
                ? t("Last button: {b}", { b: padButtonName(last, kind) })
                : t("Press a button: it lights up here.")}
        </span>
      </div>
      <div className="gv-padset__tools">
        <Button
          variant="sm"
          icon="info"
          onClick={() => {
            useUi.getState().closeDialog();
            useGuide.getState().show();
          }}
        >
          {t("Instructions")}
        </Button>
        <Button variant={pad && !pad.standard ? "primary" : "sm"} icon="gamepad" disabled={!pad} onClick={() => setLearning(true)} title={t("If the wrong button lights up: press them one at a time and Granvelo remembers them")}>
          {t("Recognise the buttons")}
        </Button>
        {pad?.learned ? (
          <Button variant="sm" icon="reset" onClick={forget}>
            {t("Forget what was learned")}
          </Button>
        ) : null}
      </div>
      <PadAssign
        map={s.padMap}
        actions={PAD_ACTIONS.map((id) => ({ id, label: padActionLabel(t, id), danger: padPress(id) === "hold" }))}
        onAssign={(button, action) => {
          const was = PAD_ACTIONS.find((a) => s.padMap[a] === button);
          update({ padMap: action ? assignPad(s.padMap, action, button) : was ? assignPad(s.padMap, was, null) : s.padMap });
        }}
        labels={{ none: t("Nothing"), picture: t("The controller, with the pressed buttons lit"), button: (name) => t("What {name} does", { name }) }}
      >
        <p className="gv-padset__sticks">{t("Left stick: colour. Right stick: moves the head.")}</p>
        {!usualPad(s.padMap) ? (
          <Button variant="sm" icon="reset" onClick={() => update({ padMap: DEFAULT_PAD_MAP })}>
            {t("Usual buttons")}
          </Button>
        ) : null}
      </PadAssign>
      <Row label={t("Speed of the heads")} hint={t("With the right stick fully tilted. Click the stick for the slow movements.")}>
        <Segmented<PadSpeed>
          small
          ariaLabel={t("Speed of the heads")}
          value={s.padSpeed}
          onChange={(padSpeed) => update({ padSpeed })}
          options={[
            { value: "slow", label: t("Slow") },
            { value: "normal", label: t("Normal") },
            { value: "fast", label: t("Fast") },
          ]}
        />
      </Row>
      <Row label={t("Swap left and right")} hint={t("If the head turns the opposite way from the stick.")}>
        <Switch checked={s.padInvertPan} label={t("Swap left and right")} onChange={(padInvertPan) => update({ padInvertPan })} />
      </Row>
      <Row label={t("Swap up and down")}>
        <Switch checked={s.padInvertTilt} label={t("Swap up and down")} onChange={(padInvertTilt) => update({ padInvertTilt })} />
      </Row>
      <Row label={t("Blink the lights when it saves")} hint={t("Two short blinks on stage say that the memory was saved with the controller.")}>
        <Switch checked={s.padFlicker} label={t("Blink the lights when it saves")} onChange={(padFlicker) => update({ padFlicker })} />
      </Row>
      <Row label={t("Vibrate when a command goes")} hint={pad && !pad.canVibrate ? t("This controller cannot vibrate here.") : t("A short vibration in the hand confirms the command.")}>
        <Switch checked={s.padVibrate} label={t("Vibrate when a command goes")} onChange={(padVibrate) => update({ padVibrate })} />
      </Row>
    </>
  );
}
