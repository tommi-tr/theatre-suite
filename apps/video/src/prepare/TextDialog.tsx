import { useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog, Segmented, Switch } from "@theatre-suite/ui";
import { newGroup, newStep, splitText, textName, type Step } from "@theatre-suite/projection";
import { styleName } from "../lib/labels";
import { put } from "../lib/importer";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";

const close = () => (useUi.getState().closeDialog(), useUi.setState({ textDraft: "" }));

/** A line of its own with only a dash takes the text away. */
const isPause = (s: string) => /^[-–—]+$/.test(s.trim());

/** Surtitles, credits: a text becomes a group of steps, one for each line or paragraph. */
export function TextDialog() {
  const t = useT();
  const styles = useDoc((s) => s.show!.textStyles);
  const [text, setText] = useState(() => useUi.getState().textDraft);
  const [by, setBy] = useState<"line" | "block">(() => (/\n\s*\n/.test(useUi.getState().textDraft) ? "block" : "line"));
  const [style, setStyle] = useState(() => (styles.find((s) => s.id === "surtitle") ?? styles[0]!).id);
  const [clear, setClear] = useState(true);
  const parts = splitText(text, by);
  const add = () => {
    if (!parts.length) return;
    const steps: Step[] = parts.map((p) => (isPause(p) ? newStep("text", t("(no text)"), { text: { text: "", style } }) : newStep("text", textName(p), { text: { text: p, style }, transition: { type: "dissolve", duration: 0.3 } })));
    if (clear && !isPause(parts.at(-1)!)) steps.push(newStep("text", t("(no text)"), { text: { text: "", style } }));
    put(steps.length === 1 ? steps : [newGroup(t("Texts"), steps)]);
    close();
  };
  return (
    <Dialog
      title={t("Surtitles and texts")}
      icon="type"
      description={t("Paste or write the text: every piece becomes a step, and each GO shows the next one over what is on the screen.")}
      onClose={close}
      closeLabel={t("Close")}
      width={640}
      footer={
        <>
          <span className="ts-muted">{parts.length === 1 ? t("1 step") : t("{n} steps", { n: parts.length })}</span>
          <span className="ts-spacer" />
          <Button onClick={close}>{t("Cancel")}</Button>
          <Button variant="primary" icon="plus" disabled={!parts.length} onClick={add}>
            {t("Add to the show")}
          </Button>
        </>
      }
    >
      <textarea className="ts-input vd-area vd-area--big" autoFocus value={text} aria-label={t("Text")} placeholder={t("First line\nSecond line\n-\nThird line, after a moment without text")} onChange={(e) => setText(e.target.value)} />
      <div className="vd-textopts">
        <Segmented
          small
          ariaLabel={t("A step for each")}
          value={by}
          onChange={setBy}
          options={[
            { value: "line", label: t("A step for each line") },
            { value: "block", label: t("For each paragraph") },
          ]}
        />
        <select className="ts-select" aria-label={t("Style")} value={style} onChange={(e) => setStyle(e.target.value)}>
          {styles.map((s) => (
            <option key={s.id} value={s.id}>
              {styleName(t, s)}
            </option>
          ))}
        </select>
        <span className="ts-spacer" />
        <label className="vd-check">
          <Switch checked={clear} label={t("Then take the text away")} onChange={setClear} />
          {t("Then take the text away")}
        </label>
      </div>
      <p className="vd-hint">{t("A line with only a dash (-) takes the text away until the next GO.")}</p>
    </Dialog>
  );
}
