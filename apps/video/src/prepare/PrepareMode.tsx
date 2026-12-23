import { useEffect, useRef, useState } from "react";
import { formatTime, useT } from "@theatre-suite/core";
import { Button, Icon, type IconName } from "@theatre-suite/ui";
import { findStep, flatten, newStep, stepLength, type Step } from "@theatre-suite/projection";
import { addImages, addLive, addSlides, addSlideshow, addVideos, put } from "../lib/importer";
import { useMedia } from "../lib/media";
import { patchSteps } from "../model/edit";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { isTauri } from "../lib/api";
import { isMac } from "@theatre-suite/core";
import { Inspector } from "./Inspector";
import { Preview } from "./Preview";
import { deleteSelected, duplicateSelected, groupSelected, StepList } from "./StepList";

export function PrepareMode() {
  const t = useT();
  const empty = useDoc((s) => s.show!.entries.length === 0);
  const selected = useUi((s) => s.selected.length > 0);
  // The first step is shown as soon as the show opens.
  const rev = useDoc((s) => s.loadRev);
  useEffect(() => {
    const show = useDoc.getState().show;
    const ui = useUi.getState();
    if (show && !ui.selected.length) {
      const first = flatten(show)[0];
      if (first) ui.select([first.step.id]);
    }
  }, [rev]);
  return (
    <div className="vd-prepare">
      <section className="vd-left" aria-label={t("Steps of the show")}>
        <AddBar />
        {empty ? <Empty /> : <StepList />}
        <div className="vd-listbar">
          <Button variant="ghost" iconOnly icon="folder" disabled={!selected} aria-label={t("Put in a group")} title={`${t("Put in a group")} · Ctrl G`} onClick={() => groupSelected(t("Group"))} />
          <Button variant="ghost" iconOnly icon="duplicate" disabled={!selected} aria-label={t("Duplicate")} title={`${t("Duplicate")} · Ctrl D`} onClick={duplicateSelected} />
          <Button variant="ghost" iconOnly icon="trash" disabled={!selected} aria-label={t("Delete")} title={t("Delete")} onClick={deleteSelected} />
          <span className="ts-spacer" />
          <span className="ts-muted">{t("Drag the rows to put them in order")}</span>
        </div>
      </section>
      <section className="vd-center">
        <Preview />
        <Notes />
      </section>
      <Inspector />
    </div>
  );
}

/** What is said to who runs the show; slides bring the notes of the speaker. */
function Notes() {
  const t = useT();
  const id = useUi((s) => (s.selected.length === 1 ? s.selected[0]! : null));
  const step = useDoc((s) => findStep(s.show!, id)?.step ?? null);
  if (!step) return null;
  return (
    <label className="vd-notes">
      <span className="ts-label">{t("Notes")}</span>
      <textarea className="ts-input vd-area" value={step.notes} placeholder={t("When to give the GO, what to watch. Seen in Show, never on the screen.")} onChange={(e) => useDoc.getState().change((d) => patchSteps(d, [step.id], (s) => ({ ...s, notes: e.target.value })), `notes:${step.id}`)} />
    </label>
  );
}

function AddBar() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) && setOpen(false);
    window.addEventListener("pointerdown", off, true);
    window.addEventListener("keydown", off, true);
    return () => {
      window.removeEventListener("pointerdown", off, true);
      window.removeEventListener("keydown", off, true);
    };
  }, [open]);
  const main = (icon: IconName, label: string, title: string, fn: () => unknown) => (
    <button type="button" className="vd-add__btn" title={title} onClick={() => void fn()}>
      <Icon name={icon} size={18} />
      {label}
    </button>
  );
  const more = (icon: IconName, label: string, fn: () => unknown) => (
    <button type="button" className="vd-menu__item" role="menuitem" onClick={() => (setOpen(false), void fn())}>
      <Icon name={icon} size={15} />
      <span>{label}</span>
    </button>
  );
  const add = (s: Step) => put([s]);
  return (
    <div className="vd-add" role="toolbar" aria-label={t("Add to the show")}>
      {main("image", t("Images"), t("Add images"), () => addImages(t))}
      {main("video", t("Video"), t("Add videos"), () => addVideos(t))}
      {main("slides", "PowerPoint", t("Add a PowerPoint or a PDF: every slide becomes a step"), () => addSlides(t))}
      {main("type", t("Texts"), t("Surtitles, credits: paste a text and every line becomes a step"), () => useUi.getState().openDialog("text"))}
      <div ref={ref} className="vd-add__more">
        <button type="button" className="vd-add__btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="plus" size={18} />
          {t("Other")}
        </button>
        {open ? (
          <div className="vd-menu" role="menu">
            {more("title", t("Title"), () => add(newStep("text", t("Title"), { text: { text: t("Title"), style: "title" } })))}
            {more("repeat", t("Slideshow that turns by itself…"), () => addSlideshow(t))}
            {more("blackout", t("Black"), () => add(newStep("black", t("Black"))))}
            {more("droplet", t("Colour"), () => add(newStep("color", t("Colour"))))}
            {more("clock", t("Timer or clock"), () => add(newStep("timer", t("Timer"))))}
            {more("camera", t("Camera"), () => add(newStep("camera", t("Camera"))))}
            {isTauri && !isMac ? more("slides", t("Live PowerPoint, with animations…"), () => addLive(t)) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Empty() {
  const t = useT();
  return (
    <div className="vd-empty" data-steplist>
      <Icon name="layers" size={30} />
      <strong>{t("Drop images, videos and PowerPoint here")}</strong>
      <span>{t("or choose from the buttons above. Every row is a step: in Show the GO goes from one to the next.")}</span>
    </div>
  );
}

export function PrepareStatus() {
  const t = useT();
  const show = useDoc((s) => s.show!);
  const missing = useMedia((s) => s.missing.length);
  const steps = flatten(show);
  const video = steps.reduce((n, f) => n + (f.step.kind === "video" ? (stepLength(f.step) ?? 0) : 0), 0);
  return (
    <>
      <span>{steps.length === 1 ? t("1 step") : t("{n} steps", { n: steps.length })}</span>
      {video > 0 ? <span className="ts-muted">{t("{time} of video", { time: formatTime(video) })}</span> : null}
      <span className="ts-spacer" />
      <button type="button" className="ts-keycmd" onClick={() => useUi.getState().openDialog("check")}>
        <Icon name={missing ? "alert" : "check"} size={13} />
        {t("Check everything")}
      </button>
    </>
  );
}
