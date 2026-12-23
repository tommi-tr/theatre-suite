import { PAD_BUTTONS, assignPad, isPadButton, padButtonName, usePadState, useT } from "@theatre-suite/core";
import { Button, PadGlyph, SettingsRow as Row, StatusLight, Switch } from "@theatre-suite/ui";
import { DEFAULT_PAD_MAP, PAD_ACTIONS, needsHold, padActionLabel } from "../lib/pad";
import { useSettings } from "../store/settings";

/** Settings → Controller: on/off, what is connected now, which button does what (the row of the button pressed lights up). */
export function ControllerPane() {
  const t = useT();
  const on = useSettings((x) => x.settings.gamepad);
  const map = useSettings((x) => x.settings.padButtons);
  const vibrate = useSettings((x) => x.settings.padVibrate);
  const update = useSettings((x) => x.update);
  const { pad, down, last } = usePadState();
  const kind = pad?.kind ?? "playstation";
  const layout = kind === "xbox" ? "xbox" : "playstation";
  const usual = PAD_ACTIONS.every((a) => map[a] === DEFAULT_PAD_MAP[a]);
  return (
    <>
      <Row label={t("Use a controller in the Show")} hint={t("A PlayStation controller (or another one) gives GO and the other commands. It works only in the Show, also with Lock on, never with a window open.")}>
        <Switch checked={on} label={t("Use a controller in the Show")} onChange={(gamepad) => update({ gamepad })} />
      </Row>
      <div className="gv-pad__state" role="status">
        <StatusLight state={pad ? "ok" : "warn"} label={pad ? t("{name} connected", { name: pad.name }) : t("No controller seen")} strong />
        <span className="ts-field__hint">
          {!pad
            ? t("Connect it by USB or Bluetooth and press any button on it.")
            : !pad.standard
              ? t("This controller may have its buttons in another order: press them and look at which row lights up.")
              : last
                ? t("Last button: {b}", { b: padButtonName(last, kind) })
                : t("Press a button: its row lights up.")}
        </span>
      </div>
      <div className="gv-pad__list" role="group" aria-label={t("What each button does")}>
        {PAD_ACTIONS.map((a) => {
          const b = map[a];
          return (
            <div key={a} className="gv-pad__row" data-down={b && down.includes(b) ? "" : undefined}>
              <span className="gv-pad__glyph">{b ? <PadGlyph button={b} layout={layout} size={24} /> : null}</span>
              <span className="gv-pad__name">
                {padActionLabel(t, a)}
                {needsHold(a) ? <span className="gv-pad__hold">{t("hold for 1 second")}</span> : null}
              </span>
              <select className="ts-select gv-pad__select" aria-label={t("Button for {action}", { action: padActionLabel(t, a) })} value={b ?? ""} onChange={(e) => update({ padButtons: assignPad(map, a, isPadButton(e.currentTarget.value) ? e.currentTarget.value : null) })}>
                <option value="">{t("No button")}</option>
                {PAD_BUTTONS.map((x) => (
                  <option key={x} value={x}>
                    {padButtonName(x, kind)}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
      <Row label={t("Vibrate when a command goes")} hint={pad && !pad.canVibrate ? t("This controller cannot vibrate here.") : t("A short vibration in the hand confirms the command.")}>
        <Switch checked={vibrate} label={t("Vibrate when a command goes")} onChange={(padVibrate) => update({ padVibrate })} />
      </Row>
      {!usual ? (
        <Button variant="sm" icon="reset" onClick={() => update({ padButtons: DEFAULT_PAD_MAP })}>
          {t("Usual buttons")}
        </Button>
      ) : null}
    </>
  );
}
