import { useState } from "react";
import { PAD_ORDERS, assignPad, padButtonName, usePadState, useT } from "@theatre-suite/core";
import { Button, PadAssign, Segmented, SettingsRow as Row, StatusLight, Switch } from "@theatre-suite/ui";
import { DEFAULT_PAD_MAP, PAD_ACTIONS, padActionLabel, padPress, usualPad, type PadSpeed } from "../lib/pad";
import { useSettings, type Settings } from "../store/settings";
import { useUi } from "../store/ui";
import { showSide } from "../side/store";
import { api } from "../lib/api";
import { PadLearn } from "./PadLearn";
import "../modes/pad/pad.css";

/** Settings → Controller: on/off, what is connected, which button does what (on the drawing), how it feels in the hand. */
export function ControllerPane() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  const { pad, last } = usePadState();
  const [learning, setLearning] = useState(false);
  const [wireless, setWireless] = useState(false);
  const kind = pad?.kind ?? "playstation";
  if (learning) return <PadLearn onDone={() => setLearning(false)} />;
  const forget = () => {
    if (!pad) return;
    const { [pad.id]: _gone, ...padLayouts } = s.padLayouts;
    update({ padLayouts });
  };
  const learned = pad ? s.padLayouts[pad.id] : undefined;
  const isOrder = (o: keyof typeof PAD_ORDERS) => JSON.stringify(learned) === JSON.stringify(PAD_ORDERS[o]);
  const order = !learned || isOrder("direct") ? "direct" : isOrder("adapter") ? "adapter" : "own";
  return (
    <>
      <Row label={t("Use a controller")} hint={t("Moves the lights and gives GO in Desk and Show. It waits while a window is open; with Lock on only the commands of the evening work.")}>
        <Switch checked={s.gamepad} label={t("Use a controller")} onChange={(gamepad) => update({ gamepad })} />
      </Row>
      <div className="gv-pad__state" role="status">
        <StatusLight state={pad ? "ok" : "warn"} label={pad ? t("{name} connected", { name: pad.name }) : t("No controller seen")} strong />
        <span className="ts-field__hint">
          {!pad
            ? t("Connect it by USB or Bluetooth and press any button on it.")
            : !pad.standard
              ? t("Windows does not know its buttons: press them, and if the wrong one lights up try the other order below.")
              : last
                ? t("Last button: {b}", { b: padButtonName(last, kind) })
                : t("Press a button: it lights up here.")}
        </span>
      </div>
      <Row label={t("Without a cable")} hint={t("By Bluetooth, or with the small USB receiver some controllers come with: plug it in and nothing else is needed.")}>
        <Button variant="sm" aria-expanded={wireless} onClick={() => setWireless(!wireless)}>
          {t("How to connect it")}
        </Button>
      </Row>
      {wireless ? (
        <div className="gv-padset__wireless">
          <ol>
            <li>
              {t("Unplug the cable and make the controller visible, until its light blinks fast:")}
              <ul>
                <li>{t("PlayStation: hold Share (or Create) and PS together.")}</li>
                <li>{t("Xbox: switch it on, then hold the small button on the top edge. The older ones have no Bluetooth and need Microsoft's receiver.")}</li>
                <li>{t("Nintendo: hold the small button on the top edge.")}</li>
                <li>{t("Other brands: see their sheet. If there is a switch, choose Bluetooth, or X for the computer.")}</li>
              </ul>
            </li>
            <li>{t("Open the Bluetooth settings, add a device and choose the controller (the PlayStation one is called “Wireless Controller”).")}</li>
            <li>{t("Come back here and press a button: it lights up in the drawing. From then on it is enough to switch the controller on.")}</li>
          </ol>
          <Button variant="sm" onClick={() => void api.openBluetooth().catch((e) => useUi.getState().showToast(String(e), "error"))}>
            {t("Open the Bluetooth settings")}
          </Button>
          <p className="ts-field__hint">{t("Without a cable it switches itself off after some minutes of rest. For the show charge it, or keep the cable: it is the safest way.")}</p>
        </div>
      ) : null}
      <Row label={t("Type of controller")} hint={t("Names and drawing of the buttons. Automatic recognises it by itself; other brands are nearly always seen as Xbox. The commands stay in the same places.")}>
        <Segmented<Settings["padLook"]>
          small
          ariaLabel={t("Type of controller")}
          value={s.padLook}
          onChange={(padLook) => update({ padLook })}
          options={[
            { value: "auto", label: t("Automatic kind") },
            { value: "playstation", label: "PlayStation" },
            { value: "xbox", label: "Xbox" },
            { value: "nintendo", label: "Nintendo" },
          ]}
        />
      </Row>
      {pad && !pad.known ? (
        <Row label={t("Order of the buttons")} hint={t("Windows does not know this controller. Try A, then B; if neither is right, press “Recognise the buttons”.")}>
          <Segmented<"direct" | "adapter" | "own">
            small
            ariaLabel={t("Order of the buttons")}
            value={order}
            onChange={(o) => o !== "own" && update({ padLayouts: { ...s.padLayouts, [pad.id]: PAD_ORDERS[o] } })}
            options={[{ value: "direct", label: "A" }, { value: "adapter", label: "B" }, ...(order === "own" ? [{ value: "own" as const, label: t("Recognised") }] : [])]}
          />
        </Row>
      ) : null}
      <div className="gv-padset__tools">
        <Button
          variant="sm"
          icon="info"
          onClick={() => {
            useUi.getState().closeDialog();
            showSide(t, "guide");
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
      <Row label={t("Blink the lights when it saves")} hint={t("Two short blinks on stage say that the memory was saved with the controller.")}>
        <Switch checked={s.padFlicker} label={t("Blink the lights when it saves")} onChange={(padFlicker) => update({ padFlicker })} />
      </Row>
      <Row label={t("Vibrate when a command goes")} hint={pad && !pad.canVibrate ? t("This controller cannot vibrate here.") : t("A short vibration in the hand confirms the command.")}>
        <Switch checked={s.padVibrate} label={t("Vibrate when a command goes")} onChange={(padVibrate) => update({ padVibrate })} />
      </Row>
    </>
  );
}
