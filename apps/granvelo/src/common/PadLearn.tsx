import { useEffect, useRef, useState } from "react";
import { createPadLearner, padButtonName, pads, samePadInput, usePadState, useT, type PadButton, type PadInput, type PadLayout, type PadSticks } from "@theatre-suite/core";
import { Button, PadGlyph, padLayoutOf } from "@theatre-suite/ui";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";

/**
 * "Riconosci i tasti": for a controller whose buttons come in an order nobody knows (many cheap ones), the person presses
 * them one at a time and Granvelo remembers where each one is.
 */

type Step = { button: PadButton } | { stick: keyof PadSticks };
const STEPS: Step[] = [
  ...(["cross", "circle", "square", "triangle", "l1", "r1", "l2", "r2", "up", "down", "left", "right", "options", "share", "touchpad"] as const).map((button) => ({ button })),
  { stick: "lx" },
  { stick: "ly" },
  { stick: "rx" },
  { stick: "ry" },
  { button: "l3" },
  { button: "r3" },
];

/** After this long with nothing coming, it says what to try. */
const SILENT_MS = 6000;

export function PadLearn({ onDone }: { onDone: () => void }) {
  const t = useT();
  const kind = usePadState().pad?.kind ?? "playstation";
  const [i, setI] = useState(0);
  /** The step whose button was pressed again. */
  const [twice, setTwice] = useState<PadButton | "stick" | null>(null);
  const [coming, setComing] = useState<PadInput | null>(null);
  const [silent, setSilent] = useState(false);
  const [plugged, setPlugged] = useState(true);
  const got = useRef<PadLayout>({ buttons: {}, sticks: {} });
  const id = useRef<string | null>(null);
  const learner = useRef(createPadLearner());
  const step = STEPS[i];

  const go = (to: number) => {
    setTwice(null);
    learner.current.next();
    if (to < STEPS.length) return setI(to);
    const { settings, update } = useSettings.getState();
    if (id.current && Object.keys(got.current.buttons).length) {
      update({ padLayouts: { ...settings.padLayouts, [id.current]: got.current } });
      useUi.getState().showToast(t("Buttons recognised: press one, it lights up on the drawing."));
    }
    onDone();
  };
  const skip = () => {
    if ("stick" in step) delete got.current.sticks[step.stick];
    else delete got.current.buttons[step.button];
    go(i + 1);
  };
  const back = () => {
    const to = STEPS[i - 1];
    if ("stick" in to) delete got.current.sticks[to.stick];
    else delete got.current.buttons[to.button];
    go(i - 1);
  };

  const take = (d: PadInput, restAxis: number) => {
    const l = got.current;
    if ("stick" in step) {
      if (!("axis" in d)) return;
      if (Object.values(l.sticks).some((a) => a.axis === d.axis)) return setTwice("stick");
      l.sticks[step.stick] = { axis: d.axis, sign: d.value - restAxis < 0 ? -1 : 1 };
    } else {
      const used = (Object.keys(l.buttons) as PadButton[]).find((b) => samePadInput(l.buttons[b]!, d));
      if (used) return setTwice(used);
      l.buttons[step.button] = d;
    }
    go(i + 1);
  };

  // The reading goes on by itself: every button pressed draws this screen again, and that must not start it over.
  const latest = useRef({ step, take });
  latest.current = { step, take };
  useEffect(() => {
    let heard = performance.now();
    let shown = "";
    const l = learner.current;
    let calm: readonly number[] = [];
    const timer = setInterval(() => {
      const now = pads.raw();
      setPlugged(!!now);
      const at = performance.now();
      if (!now) {
        heard = at;
        return;
      }
      if (id.current !== now.id) {
        // Another controller took the place of the first: what was learned belongs to the other one.
        if (id.current) got.current = { buttons: {}, sticks: {} };
        const changed = id.current !== null;
        id.current = now.id;
        l.next();
        if (changed) setI(0);
      }
      const r = l.read(now, at, "stick" in latest.current.step ? "stick" : "button");
      if (!r.now) calm = now.axes;
      else heard = at;
      const key = JSON.stringify(r.now);
      if (key !== shown) {
        shown = key;
        setComing(r.now);
        if (r.now) setTwice(null);
      }
      setSilent(at - heard > SILENT_MS);
      if (r.got) latest.current.take(r.got, "axis" in r.got ? (calm[r.got.axis] ?? 0) : 0);
    }, 20);
    return () => clearInterval(timer);
  }, []);

  const stickText = (k: keyof PadSticks) =>
    k === "lx" ? t("Push the left stick to the right") : k === "ly" ? t("Pull the left stick down") : k === "rx" ? t("Push the right stick to the right") : t("Pull the right stick down");
  return (
    <div className="gv-learn">
      <p className="ts-field__hint">{t("Press what is asked and let go. If your controller does not have it, skip it. If the names are not the ones of yours, use the button in the same place.")}</p>
      <div className="gv-learn__ask" aria-live="polite">
        {"button" in step ? (
          <>
            <PadGlyph button={step.button} layout={padLayoutOf(kind)} size={32} />
            {step.button === "l3" ? t("Click the left stick") : step.button === "r3" ? t("Click the right stick") : t("Press {b}", { b: padButtonName(step.button, kind) })}
          </>
        ) : (
          stickText(step.stick)
        )}
      </div>
      <p className={`gv-learn__says${twice || !plugged ? " gv-onstage__error" : ""}`} role="status">
        {!plugged
          ? t("The controller is not connected any more.")
          : twice
            ? twice === "stick"
              ? t("You have already used this stick movement: try another.")
              : t("This one is already {b}: press another, or go back.", { b: padButtonName(twice, kind) })
            : coming
              ? "button" in coming
                ? t("Arriving: button {n}", { n: coming.button + 1 })
                : t("Arriving: movement {n}", { n: coming.axis + 1 })
              : silent
                ? t("Nothing is arriving. Check that the controller is on, press another button, or close other programs that use it (Steam, for example).")
                : t("Waiting for the button…")}
      </p>
      <div className="gv-learn__bar">
        <span style={{ width: `${(i / STEPS.length) * 100}%` }} />
      </div>
      <div className="gv-padset__tools">
        <Button variant="ghost" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button icon="arrowLeft" disabled={i === 0} onClick={back}>
          {t("One back")}
        </Button>
        <Button onClick={skip}>{t("It does not have it")}</Button>
      </div>
    </div>
  );
}
