import { useT } from "@theatre-suite/core";
import { OutputPill } from "@theatre-suite/ui";
import { useStage } from "../store/stage";
import { useUi } from "../store/ui";

/** State of the screens in the title bar; opens their window. */
export function ScreensPill() {
  const t = useT();
  const outputs = useStage((s) => s.outputs);
  const waiting = outputs.filter((o) => !o.windowed && !o.monitor).length;
  const pattern = useStage((s) => s.pattern !== null);
  const [state, label] = !outputs.length
    ? (["idle", t("Screens closed")] as const)
    : waiting
      ? (["warn", waiting === outputs.length ? t("Waiting for the projector") : t("A screen is missing")] as const)
      : pattern
        ? (["warn", t("Test grid on")] as const)
        : (["ok", outputs.length === 1 ? t("Screen on") : t("{n} screens on", { n: outputs.length })] as const);
  return <OutputPill state={state} label={label} title={t("Projectors and screens")} onClick={() => useUi.getState().openDialog("screens")} />;
}
