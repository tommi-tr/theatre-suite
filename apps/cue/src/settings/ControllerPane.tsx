import { useMemo } from "react";
import { assignPad, padAction, padButtonName, padKind, pads, usePadState, useT, type PadButton, type TFunc } from "@theatre-suite/core";
import { AlertBand, Button, Dialog, OutputPill, PadAssign, padLayoutOf, PadGlyph, PadPicture, Segmented, SettingsRow as Row, Switch } from "@theatre-suite/ui";
import { DEFAULT_PAD_MAP, PAD_ACTIONS, padActionLabel, padKindOf, samePadMap, type PadAction, type PadStick } from "../model/pad";
import { useSettings } from "../store/settings";
import "./settings.css";

/** The command with how its button is used: "Blackout · hold 1 s", "Reserve the GO · while held". */
export function padActionText(t: TFunc, a: PadAction): string {
  const k = padKindOf(a);
  const name = padActionLabel(t, a);
  return k === "press" ? name : `${name} · ${k === "hold" ? t("hold 1 s") : t("while held")}`;
}

/** The controller in words, for a pill or a card. */
export function usePadWords(): { state: "ok" | "idle"; label: string; vibrates: boolean; standard: boolean } {
  const t = useT();
  const { pad } = usePadState();
  return pad ? { state: "ok", label: pad.name, vibrates: pad.canVibrate, standard: pad.standard } : { state: "idle", label: t("No controller"), vibrates: false, standard: true };
}

/** Settings → Controller: on or off, what each button does (on the controller itself), the stick and the vibration. */
export function ControllerPane() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  const pad = usePadWords();
  const actions = useMemo(() => PAD_ACTIONS.map((id) => ({ id, label: `${padActionLabel(t, id)}${padKindOf(id) === "hold" ? " · 1 s" : ""}`, danger: id === "emergency" })), [t]);
  const assign = (button: PadButton, action: PadAction | null) => {
    if (action) return update({ padButtons: assignPad(s.padButtons, action, button) });
    const now = padAction(s.padButtons, button);
    if (now) update({ padButtons: assignPad(s.padButtons, now, null) });
  };
  return (
    <>
      <Row label={t("Use the controller")} hint={t("PlayStation 5 or 4, with the cable or by Bluetooth. In Show it gives the commands of the keys, with the same rules; in Prepare it only moves in the script.")}>
        <Switch checked={s.gamepad} onChange={(gamepad) => update({ gamepad })} label={t("Use the controller")} />
      </Row>
      {s.gamepad ? (
        <>
          <Row
            label={t("State")}
            hint={
              pad.state === "idle"
                ? t("Connect it by USB or Bluetooth and press any button on it.")
                : pad.standard
                  ? t("Press a button: it lights up below. Nothing fires while the settings are open.")
                  : t("Unknown layout: check here which button is which before using it.")
            }
          >
            <OutputPill state={pad.state} label={pad.label} />
          </Row>
          {s.padButtons.go === null ? (
            <AlertBand tone="warn" title={t("No button gives the GO.")} className="cue-out__band">
              {t("Choose one below, or keep giving it with the keyboard.")}
            </AlertBand>
          ) : null}
          <PadAssign
            map={s.padButtons}
            actions={actions}
            onAssign={assign}
            labels={{ none: t("Nothing"), picture: t("The controller, with the pressed buttons lit"), button: (name) => t("What {button} does", { button: name }) }}
          >
            <span className="ts-field__hint">{t("Commands with “1 s” work when held for a second. Reserve works while it is held.")}</span>
            <Button variant="ghost" icon="reset" disabled={samePadMap(s.padButtons, DEFAULT_PAD_MAP)} onClick={() => update({ padButtons: { ...DEFAULT_PAD_MAP } })}>
              {t("Restore the defaults")}
            </Button>
          </PadAssign>
          <Row label={t("Stick that scrolls the script")} hint={t("The further you push it, the faster the script goes.")}>
            <Segmented<PadStick>
              small
              ariaLabel={t("Stick that scrolls the script")}
              value={s.padStick}
              onChange={(padStick) => update({ padStick })}
              options={[
                { value: "left", label: t("Left") },
                { value: "right", label: t("Right") },
                { value: "off", label: t("Neither") },
              ]}
            />
          </Row>
          <Row label={t("Vibration")} hint={t("A short one when a GO really goes, a longer one for the commands to hold. A refused GO does not vibrate.")}>
            <Switch checked={s.padVibrate} onChange={(padVibrate) => update({ padVibrate })} label={t("Vibration")} />
          </Row>
        </>
      ) : null}
    </>
  );
}

/** Controlli → Controller → try the buttons: the picture, the last button and the command it gives. Nothing fires. */
export function PadTestDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const map = useSettings((x) => x.settings.padButtons);
  const { pad, down, last } = usePadState();
  const words = usePadWords();
  const kind = pad?.kind ?? padKind("");
  const button = down[down.length - 1] ?? last;
  const action = button ? padAction(map, button) : null;
  return (
    <Dialog title={t("Try the controller")} icon="gamepad" onClose={onClose} closeLabel={t("Close")} width={460}>
      <div className="cue-padtest">
        <PadPicture width={300} label={t("The controller, with the pressed buttons lit")} />
        <div className="cue-padtest__say" aria-live="polite">
          {!pad ? (
            t("Connect it by USB or Bluetooth and press any button on it.")
          ) : button ? (
            <>
              <PadGlyph button={button} layout={padLayoutOf(kind)} size={24} title={padButtonName(button, kind)} />
              <strong>{action ? padActionText(t, action) : button === "ps" ? t("Belongs to the system") : t("Nothing")}</strong>
            </>
          ) : (
            t("Press the buttons one by one: here you read what each one does. Nothing fires.")
          )}
        </div>
        {pad ? (
          <Button variant="sm" disabled={!words.vibrates} title={words.vibrates ? undefined : t("This controller or this system cannot vibrate from Cue.")} onClick={() => pads.vibrate({ ms: 300, strong: 0.7, weak: 0.7 })}>
            {t("Try the vibration")}
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}
