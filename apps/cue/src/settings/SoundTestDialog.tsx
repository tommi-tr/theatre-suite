import { useEffect, useRef, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { audioApi, TEST_SEC, type TestSide } from "../lib/audio";
import { AUDIO_CHECK, toggleCheck, withSuggestions } from "../model/evening";
import { useDoc } from "../store/doc";
import { logEvent } from "../store/evening";
import { useAudioStatus } from "./outputStatus";

const SIDES: readonly TestSide[] = ["left", "both", "right"];

/** The test sound on the left, on the right or on both sides; "it works" ticks the item of the checklist. */
export function SoundTestDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { simulated, engine } = useAudioStatus();
  const show = useDoc((s) => s.show);
  const [side, setSide] = useState<TestSide | null>(null);
  const [heard, setHeard] = useState<ReadonlySet<TestSide>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const play = async (s: TestSide) => {
    setError(null);
    window.clearTimeout(timer.current);
    try {
      await (await audioApi()).test(s);
      setSide(s);
      setHeard((h) => new Set(h).add(s));
      timer.current = window.setTimeout(() => setSide(null), TEST_SEC * 1000);
    } catch (e) {
      setSide(null);
      setError(String((e as Error)?.message ?? e));
    }
  };
  const works = () => {
    const { show, change } = useDoc.getState();
    if (show) {
      const list = withSuggestions(show.checklist, t);
      if (!list.find((i) => i.id === AUDIO_CHECK)?.done) change((s) => ({ ...s, checklist: toggleCheck(list, AUDIO_CHECK) }));
    }
    logEvent("check", t("Sound tested: heard from both sides"));
    onClose();
  };
  const name = (s: TestSide) => (s === "left" ? t("Left") : s === "right" ? t("Right") : t("Both"));
  // Both speakers were tried, one at a time.
  const complete = heard.has("left") && heard.has("right");
  return (
    <Dialog
      title={t("Test the sound")}
      icon="speaker"
      width={460}
      onClose={onClose}
      closeLabel={t("Close")}
      description={simulated ? t("No sound card here: Cue shows what it would play.") : t("Output: {device}. Turn the speakers down first, then raise them.", { device: engine?.device || t("System default") })}
      footer={
        <>
          <Button onClick={onClose}>{t("Close")}</Button>
          {show ? (
            <Button variant="primary" icon="check" onClick={works} disabled={!complete}>
              {t("Heard from the right sides")}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="cue-sound">
        {SIDES.map((s) => (
          <button key={s} type="button" className={side === s ? "cue-sound__side cue-sound__side--on" : "cue-sound__side"} onClick={() => void play(s)}>
            <span className="cue-sound__dots" aria-hidden="true">
              <i className={s !== "right" ? "on" : ""} />
              <i className={s !== "left" ? "on" : ""} />
            </span>
            {name(s)}
          </button>
        ))}
      </div>
      <p className="cue-sound__hint" role={error ? "alert" : undefined}>
        {error ? `${t("The test sound could not be played.")} ${error}` : t("Try the left and the right one at a time: if they are swapped, swap the two cables.")}
      </p>
    </Dialog>
  );
}
