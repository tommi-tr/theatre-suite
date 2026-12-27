import { useCallback, useEffect, useRef, useState } from "react";
import { detectPadInput, padButtonName, pads, useT, type PadAxis, type PadButton, type PadInput, type PadLayout, type PadRaw, type PadSticks } from "@theatre-suite/core";
import { Button, PadGlyph } from "@theatre-suite/ui";
import { useSettings } from "../store/settings";

/**
 * "Riconosci i tasti": for a controller whose buttons come in an order nobody knows (many cheap ones), the person presses
 * them one at a time and Granvelo remembers where each one is.
 */

type Step = { button: PadButton } | { stick: keyof PadSticks };
const STEPS: Step[] = [
  ...(["cross", "circle", "square", "triangle", "l1", "r1", "l2", "r2", "up", "down", "left", "right", "options"] as const).map((button) => ({ button })),
  { stick: "lx" },
  { stick: "ly" },
  { stick: "rx" },
  { stick: "ry" },
  { button: "l3" },
  { button: "r3" },
];

const same = (a: PadInput, b: PadInput) => ("button" in a ? "button" in b && a.button === b.button : "axis" in b && a.axis === b.axis && Math.abs(a.value - b.value) < 0.12);
const still = (a: PadRaw, b: PadRaw) => a.buttons.every((x, i) => x === b.buttons[i]) && a.axes.every((x, i) => Math.abs(x - (b.axes[i] ?? 0)) < 0.06);

/** How long nothing must move: to trust the reading at rest, and to trust an axis at the end of its travel. */
const REST_MS = 250;
const SETTLE_MS = 120;

export function PadLearn({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [twice, setTwice] = useState(false);
  const got = useRef<PadLayout>({ buttons: {}, sticks: {} });
  const id = useRef<string | null>(null);
  const step = STEPS[i];

  const next = useCallback(() => {
    setTwice(false);
    if (i + 1 < STEPS.length) return setI(i + 1);
    const { settings, update } = useSettings.getState();
    if (id.current && Object.keys(got.current.buttons).length) update({ padLayouts: { ...settings.padLayouts, [id.current]: got.current } });
    onDone();
  }, [i, onDone]);

  useEffect(() => {
    let rest: PadRaw | null = null;
    let before: PadRaw | null = null;
    let since = performance.now();
    let found: PadInput | null = null;
    let foundAt = 0;
    const timer = setInterval(() => {
      const now = pads.raw();
      if (!now) return;
      id.current = now.id;
      const at = performance.now();
      if (!before || !still(before, now)) since = at;
      before = now;
      if (!rest) {
        // Everything released from the step before: that is what "at rest" looks like now.
        if (at - since > REST_MS && !now.buttons.some(Boolean)) rest = now;
        return;
      }
      // For a stick only the axes count (pushing it may press its button too).
      const d = detectPadInput(rest, "stick" in step ? { buttons: rest.buttons, axes: now.axes } : now);
      if (!d) {
        found = null;
        return;
      }
      if (!found || !same(found, d)) {
        found = d;
        foundAt = at;
      }
      if (at - foundAt < SETTLE_MS) return;
      const l = got.current;
      if ("stick" in step) {
        if (!("axis" in d)) return;
        const axis: PadAxis = { axis: d.axis, sign: d.value - (rest.axes[d.axis] ?? 0) < 0 ? -1 : 1 };
        if (Object.values(l.sticks).some((a) => a.axis === axis.axis)) return setTwice(true);
        l.sticks[step.stick] = axis;
      } else {
        if (Object.values(l.buttons).some((x) => same(x, d))) return setTwice(true);
        l.buttons[step.button] = d;
      }
      clearInterval(timer);
      next();
    }, 20);
    return () => clearInterval(timer);
  }, [step, next]);

  const stickText = (k: keyof PadSticks) =>
    k === "lx" ? t("Push the left stick to the right") : k === "ly" ? t("Pull the left stick down") : k === "rx" ? t("Push the right stick to the right") : t("Pull the right stick down");
  return (
    <div className="gv-learn">
      <p className="ts-field__hint">{t("Press what is asked and let go. If your controller does not have it, skip it. The names are the ones of a PlayStation controller: use the button in the same place.")}</p>
      <div className="gv-learn__ask" aria-live="polite">
        {"button" in step ? (
          <>
            <PadGlyph button={step.button} size={32} />
            {step.button === "l3" ? t("Click the left stick") : step.button === "r3" ? t("Click the right stick") : t("Press {b}", { b: padButtonName(step.button, "playstation") })}
          </>
        ) : (
          stickText(step.stick)
        )}
      </div>
      {twice ? <p className="gv-onstage__error">{t("You have already used this one: try another.")}</p> : null}
      <div className="gv-learn__bar">
        <span style={{ width: `${(i / STEPS.length) * 100}%` }} />
      </div>
      <div className="gv-padset__tools">
        <Button variant="ghost" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button onClick={next}>{t("It does not have it")}</Button>
      </div>
    </div>
  );
}
