import { useCallback, useEffect, useMemo, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog, Icon } from "@theatre-suite/ui";
import { flatten, isGroup } from "@theatre-suite/projection";
import { acceptVideo, gather, issuesOf, type Facts, type Issue } from "../lib/check";
import { replaceMedia } from "../lib/importer";
import { refreshSlides } from "../lib/slides";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";

const close = () => useUi.getState().closeDialog();

/** Shows the step (or the group) an issue is about. */
function goTo(id: string): void {
  const ui = useUi.getState();
  const show = useDoc.getState().show!;
  const group = show.entries.find((e) => isGroup(e) && e.steps.some((s) => s.id === id));
  if (group && ui.closed.includes(group.id)) ui.toggleClosed(group.id);
  ui.setMode("prepare");
  ui.select([id]);
  close();
}

/** "Check everything" before the evening: files, videos that may not play, projectors. */
export function CheckDialog() {
  const t = useT();
  const show = useDoc((s) => s.show!);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [step, setStep] = useState("");
  const run = useCallback(async () => {
    setFacts(null);
    setFacts(await gather((n, total) => setStep(total ? t("File {n} of {total}…", { n: n + 1, total }) : "")).catch(() => ({ files: [], monitors: [], powerpoint: false, changedSlides: [] })));
  }, [t]);
  useEffect(() => void run(), [run]);
  const issues = useMemo(() => (facts ? issuesOf(t, show, facts) : null), [facts, show, t]);
  const videos = facts?.files.filter((f) => f.kind === "video").length ?? 0;

  const action = (i: Issue) => {
    if ((i.kind === "missing" || i.kind === "unplayable") && flatten(show).find((f) => f.step.id === i.steps[0])?.step.kind === "video")
      return (
        <Button
          variant="sm"
          onClick={async () => {
            for (const id of i.steps.slice(0, 1)) await replaceMedia(t, id, "video");
            await run();
          }}
        >
          {t("Replace…")}
        </Button>
      );
    if (i.kind === "changed")
      return (
        <Button variant="sm" icon="check" onClick={() => void acceptVideo(i.target!).then(run)}>
          {t("Use this version")}
        </Button>
      );
    if (i.kind === "slides")
      return (
        <Button variant="sm" icon="sync" onClick={() => void refreshSlides(t, i.target!).then(run)}>
          {t("Update slides")}
        </Button>
      );
    if (i.kind === "monitor")
      return (
        <Button variant="sm" onClick={() => useUi.getState().openDialog("screens")}>
          {t("Screens…")}
        </Button>
      );
    return null;
  };

  return (
    <Dialog
      title={t("Check everything")}
      icon="check"
      onClose={close}
      closeLabel={t("Close")}
      width={680}
      footer={
        <>
          <Button icon="reset" disabled={!facts} onClick={() => void run()}>
            {t("Check again")}
          </Button>
          <span className="ts-spacer" />
          <Button variant="primary" onClick={close}>
            {t("Done")}
          </Button>
        </>
      }
    >
      <div className="vd-checklist">
        {!issues ? (
          <p className="vd-text ts-muted">{t("Checking…")} {step}</p>
        ) : (
          <>
            {!issues.some((i) => i.level !== "info") ? (
              <div className="vd-ok">
                <Icon name="check" size={20} />
                <div>
                  <strong>{t("Everything is in order.")}</strong>
                  <div className="ts-muted">{t("{steps} steps, {videos} videos that play, the projector is connected.", { steps: flatten(show).length, videos })}</div>
                </div>
              </div>
            ) : null}
            {issues.map((i, n) => (
              <div key={n} className="vd-issue" data-level={i.level}>
                <Icon name={i.level === "info" ? "info" : "alert"} size={16} />
                <div className="vd-issue__text">
                  <strong>{i.title}</strong>
                  <span>{i.text}</span>
                </div>
                {i.steps.length ? (
                  <Button variant="ghost" iconOnly icon="eye" aria-label={t("See the step")} title={t("See the step")} onClick={() => goTo(i.steps[0]!)} />
                ) : null}
                {action(i)}
              </div>
            ))}
          </>
        )}
      </div>
    </Dialog>
  );
}
