import { useEffect, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, SettingsRow as Row } from "@theatre-suite/ui";
import { api, type SoundDevices, type SoundHeard } from "../lib/api";
import { useSettings } from "../store/settings";
import "./output.css";

/** Which sound the lights follow, in one list: the outputs of the computer (what it plays) and the microphones. */
export function SoundChoice() {
  const t = useT();
  const sound = useSettings((s) => s.settings.sound);
  const [devices, setDevices] = useState<SoundDevices>({ outputs: [], microphones: [] });
  useEffect(() => void api.soundDevices().then(setDevices, () => {}), []);
  const key = `${sound.microphone ? "mic" : "out"}:${sound.device ?? ""}`;
  const known = (list: readonly string[], mine: boolean) => (mine && sound.device && !list.includes(sound.device) ? [...list, sound.device] : list);
  return (
    <select
      className="ts-select gv-sound__choice"
      aria-label={t("What the lights listen to")}
      value={key}
      onChange={(e) => {
        const v = e.currentTarget.value;
        useSettings.getState().update({ sound: { microphone: v.startsWith("mic:"), device: v.slice(4) || null } });
      }}
    >
      <optgroup label={t("The music this computer plays")}>
        <option value="out:">{t("The usual output")}</option>
        {known(devices.outputs, !sound.microphone).map((d) => (
          <option key={d} value={`out:${d}`}>
            {d}
          </option>
        ))}
      </optgroup>
      <optgroup label={t("Microphone or line input")}>
        <option value="mic:">{t("The usual microphone")}</option>
        {known(devices.microphones, sound.microphone).map((d) => (
          <option key={d} value={`mic:${d}`}>
            {d}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

/** What is heard now. Looking at it opens the device, only for as long as it is on the screen. */
export function SoundMeter() {
  const t = useT();
  const [heard, setHeard] = useState<SoundHeard | null>(null);
  useEffect(() => {
    let on = true;
    const ask = () => void api.soundHeard().then((h) => on && setHeard(h), () => {});
    ask();
    const id = setInterval(ask, 80);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, []);
  if (heard?.error) return <span className="gv-sound__error" role="status">{t("Nothing can be heard: {why}", { why: heard.error })}</span>;
  return (
    <span className="gv-sound__meter" role="img" aria-label={t("Level of the sound")}>
      <span style={{ transform: `scaleX(${heard?.level ?? 0})` }} />
    </span>
  );
}

/** Connections → Music: for the dynamic memories that follow it. */
export function SoundPane() {
  const t = useT();
  const [test, setTest] = useState(false);
  return (
    <>
      <Row label={t("What the lights listen to")} hint={t("For dynamic memories that follow the music, as disco(listen). Granvelo hears what the computer plays, with any program: nothing to connect. Choose a microphone if the music comes from elsewhere.")}>
        <SoundChoice />
      </Row>
      <Row label={t("Level")} hint={t("Play some music: the bar must move.")}>
        {test ? (
          <SoundMeter />
        ) : (
          <Button variant="sm" icon="music" onClick={() => setTest(true)}>
            {t("Try it")}
          </Button>
        )}
      </Row>
      <p className="ts-field__hint">{t("Granvelo listens only while a memory that follows the music is on stage. Nothing is recorded.")}</p>
    </>
  );
}
