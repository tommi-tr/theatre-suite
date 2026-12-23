import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { formatTime, modKey, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { KIND_ICON, isGroup, stepLength, type Group, type Step } from "@theatre-suite/projection";
import { duplicate, group as groupSteps, move, neighbour, remove, visibleIds, type Place } from "../model/edit";
import { kindName, layerName, stepName } from "../lib/labels";
import { useMedia } from "../lib/media";
import { useDrop } from "../lib/drops";
import { placeAt } from "../lib/place";
import { refreshSlides, useSlideChanges } from "../lib/slides";
import { useDoc } from "../store/doc";
import { useStage } from "../store/stage";
import { useUi } from "../store/ui";

const change = () => useDoc.getState().change;

export function deleteSelected(): void {
  const { selected, closed, select } = useUi.getState();
  const show = useDoc.getState().show;
  if (!show || !selected.length) return;
  const next = neighbour(show, selected, closed);
  change()((s) => remove(s, selected));
  select(next ? [next] : []);
}

export function duplicateSelected(): void {
  const { selected, select } = useUi.getState();
  const show = useDoc.getState().show;
  if (!show || !selected.length) return;
  const d = duplicate(show, selected);
  change()(() => d.show);
  select(d.ids);
}

export function groupSelected(name: string): void {
  const { selected, select } = useUi.getState();
  const show = useDoc.getState().show;
  const g = show && groupSteps(show, selected, name);
  if (!g) return;
  change()(() => g.show);
  select([g.id]);
}

const samePlace = (a: Place | null, group: string | null, index: number) => !!a && a.group === group && a.index === index;

/** The steps of the show, in order, with their groups. Selection, keyboard, and moving by dragging. */
export function StepList() {
  const t = useT();
  const entries = useDoc((s) => s.show!.entries);
  const selected = useUi((s) => s.selected);
  const closed = useUi((s) => s.closed);
  const onScreen = useStage((s) => (s.outputs.length ? (s.play?.current ?? null) : null));
  const files = useDrop();
  const [drag, setDrag] = useState<Place | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<string | null>(null);
  const press = useRef<{ id: string; x: number; y: number; moving: boolean } | null>(null);
  const place = drag ?? (files.over ? files.place : null);

  const pick = (id: string, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    const ui = useUi.getState();
    if (e.shiftKey && anchor.current) {
      const ids = visibleIds(useDoc.getState().show!, ui.closed);
      const [a, b] = [ids.indexOf(anchor.current), ids.indexOf(id)].sort((x, y) => x - y);
      if (a! >= 0) return ui.select([...ids.slice(a, b! + 1).filter((x) => x !== id), id]);
    }
    anchor.current = id;
    if (modKey(e as KeyboardEvent)) ui.select(ui.selected.includes(id) ? ui.selected.filter((x) => x !== id) : [...ui.selected, id]);
    else ui.select([id]);
  };

  const onDown = useCallback((e: RPointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0) return;
    list.current?.focus({ preventScroll: true });
    press.current = { id, x: e.clientX, y: e.clientY, moving: false };
    list.current?.setPointerCapture(e.pointerId);
  }, []);
  const onMove = (e: RPointerEvent) => {
    const p = press.current;
    if (!p) return;
    if (!p.moving) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5) return;
      p.moving = true;
      if (!useUi.getState().selected.includes(p.id)) useUi.getState().select([p.id]);
    }
    const ids = useUi.getState().selected;
    setDrag(placeAt(e.clientX, e.clientY, useDoc.getState().show!.entries.some((x) => isGroup(x) && ids.includes(x.id))));
    const b = list.current!.getBoundingClientRect();
    if (e.clientY < b.top + 28) list.current!.scrollTop -= 12;
    else if (e.clientY > b.bottom - 28) list.current!.scrollTop += 12;
  };
  const onUp = (e: RPointerEvent) => {
    const p = press.current;
    press.current = null;
    setDrag(null);
    if (!p) return;
    if (!p.moving) return pick(p.id, e);
    const to = drag;
    if (to) change()((s) => move(s, useUi.getState().selected, to));
  };

  const onKey = (e: React.KeyboardEvent) => {
    const ui = useUi.getState();
    const show = useDoc.getState().show!;
    const ids = visibleIds(show, ui.closed);
    const at = ui.selected.length ? ids.indexOf(ui.selected.at(-1)!) : -1;
    const k = e.key.toLowerCase();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const next = ids[Math.min(ids.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) pick(next, { shiftKey: e.shiftKey, ctrlKey: false, metaKey: false });
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && at >= 0 && show.entries.some((x) => x.id === ids[at] && isGroup(x))) {
      if (ui.closed.includes(ids[at]!) === (e.key === "ArrowRight")) ui.toggleClosed(ids[at]!);
    } else if (e.key === "Delete" || e.key === "Backspace") deleteSelected();
    else if (modKey(e.nativeEvent) && k === "d") duplicateSelected();
    else if (modKey(e.nativeEvent) && k === "g") groupSelected(t("Group"));
    else if (modKey(e.nativeEvent) && k === "a") ui.select(ids);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // What is selected from elsewhere (a new step, an undo) comes into view.
  const last = selected.at(-1);
  useEffect(() => {
    if (last && !press.current) list.current?.querySelector(`[data-id="${last}"]`)?.scrollIntoView({ block: "nearest" });
  }, [last]);

  let n = 0;
  return (
    <div ref={list} className="vd-list" data-steplist data-drop={files.over || undefined} tabIndex={0} role="listbox" aria-label={t("Steps of the show")} aria-multiselectable onKeyDown={onKey} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => ((press.current = null), setDrag(null))}>
      {entries.map((e, i) => {
        if (!isGroup(e)) return <StepRow key={e.id} step={e} n={++n} group={null} index={i} parent={i} selected={selected.includes(e.id)} live={onScreen === e.id} line={samePlace(place, null, i) ? "above" : samePlace(place, null, i + 1) && i === entries.length - 1 ? "below" : null} onDown={onDown} />;
        const open = !closed.includes(e.id);
        const first = n + 1;
        n += e.steps.length;
        return (
          <div key={e.id} className="vd-group" data-into={place?.group === e.id || undefined}>
            <GroupRow group={e} index={i} open={open} first={first} selected={selected.includes(e.id)} live={!open && e.steps.some((s) => s.id === onScreen)} line={samePlace(place, null, i) ? "above" : samePlace(place, null, i + 1) && i === entries.length - 1 ? "below" : null} onDown={onDown} />
            {open ? e.steps.map((s, k) => <StepRow key={s.id} step={s} n={first + k} group={e.id} index={k} parent={i} selected={selected.includes(s.id) || selected.includes(e.id)} live={onScreen === s.id} line={samePlace(place, e.id, k) ? "above" : samePlace(place, e.id, k + 1) && k === e.steps.length - 1 ? "below" : null} onDown={onDown} />) : null}
          </div>
        );
      })}
      {files.over ? <div className="vd-dropnote">{t("Drop here: images, videos, PowerPoint, PDF")}</div> : null}
    </div>
  );
}

type Down = (e: RPointerEvent<HTMLElement>, id: string) => void;
type Line = "above" | "below" | null;

export const Thumb = memo(function Thumb({ step }: { step: Step }) {
  const url = useMedia((s) => (step.thumb ? s.urls[`part:${step.thumb}`] : undefined) ?? (step.image ? s.urls[`part:${step.image.part}`] : undefined));
  const fill = step.kind === "color" ? step.fill : null;
  return (
    <span className="vd-thumb" data-kind={step.kind} style={fill ? { background: fill.colors.length > 1 ? `linear-gradient(${fill.angle}deg, ${fill.colors.join(", ")})` : fill.colors[0] } : undefined}>
      {url ? <img src={url} alt="" draggable={false} /> : step.kind === "text" ? <span className="vd-thumb__text">{step.text?.text.trim() || "–"}</span> : fill ? null : <Icon name={KIND_ICON[step.kind]} size={16} />}
    </span>
  );
});

const StepRow = memo(function StepRow({ step: s, n, group, index, parent, selected, live, line, onDown }: { step: Step; n: number; group: string | null; index: number; parent: number; selected: boolean; live: boolean; line: Line; onDown: Down }) {
  const t = useT();
  const missing = useMedia((m) => m.missing.includes(s.video?.path ?? s.live?.path ?? "\0"));
  const broken = useMedia((m) => m.broken.includes(s.video?.path ?? "\0"));
  const len = stepLength(s);
  return (
    <div className="vd-row" data-row="step" data-id={s.id} data-group={group ?? undefined} data-index={index} data-parent={parent} data-line={line ?? undefined} data-skip={s.skip || undefined} role="option" aria-selected={selected} onPointerDown={(e) => onDown(e, s.id)}>
      <span className="vd-row__n">{n}</span>
      <Thumb step={s} />
      <span className="vd-row__main">
        <span className="vd-row__name ts-ellipsis">{stepName(t, s)}</span>
        <span className="vd-row__sub">
          <Icon name={KIND_ICON[s.kind]} size={12} />
          {missing || broken ? <span className="vd-row__bad">{missing ? t("file missing") : t("does not play")}</span> : <span className="ts-ellipsis">{s.kind === "video" && s.play?.end === "loop" ? t("Loop") : len !== null ? formatTime(len) : kindName(t, s.kind)}</span>}
          {s.layer !== "background" && s.kind !== "text" && s.kind !== "black" ? <span className="vd-chip">{layerName(t, s.layer)}</span> : null}
        </span>
      </span>
      {live ? <span className="vd-onair">{t("ON SCREEN")}</span> : null}
      {s.skip ? <Icon name="eyeOff" size={14} title={t("Skipped by the GO")} /> : null}
      {s.follow ? (
        <span className="vd-row__follow" title={s.follow.when === "end" ? t("The next one comes by itself at the end") : t("The next one comes by itself after {n} s", { n: s.follow.seconds })}>
          <Icon name="arrowDown" size={13} />
        </span>
      ) : null}
    </div>
  );
});

const GroupRow = memo(function GroupRow({ group: g, index, open, first, selected, live, line, onDown }: { group: Group; index: number; open: boolean; first: number; selected: boolean; live: boolean; line: Line; onDown: Down }) {
  const t = useT();
  const changed = useSlideChanges((s) => s.changed.includes(g.id));
  return (
    <div className="vd-row vd-row--group" data-row="group" data-id={g.id} data-index={index} data-open={open || undefined} data-count={g.steps.length} data-line={line ?? undefined} role="option" aria-selected={selected} onPointerDown={(e) => onDown(e, g.id)} onDoubleClick={() => useUi.getState().toggleClosed(g.id)}>
      <button type="button" className="vd-row__open" aria-label={open ? t("Close the group") : t("Open the group")} aria-expanded={open} onPointerDown={(e) => e.stopPropagation()} onClick={() => useUi.getState().toggleClosed(g.id)}>
        <Icon name={open ? "chevDown" : "chevRight"} size={14} />
      </button>
      <Icon name={g.source ? "slides" : g.auto !== null ? "repeat" : "folder"} size={15} />
      <span className="vd-row__name ts-ellipsis">{g.name || t("Group")}</span>
      {live ? <span className="vd-onair">{t("ON SCREEN")}</span> : null}
      {changed ? (
        <span onPointerDown={(e) => e.stopPropagation()}>
          <Button variant="sm" icon="sync" title={t("The presentation changed: bring the new slides in, keeping what you set")} onClick={() => void refreshSlides(t, g.id)}>
            {t("Update slides")}
          </Button>
        </span>
      ) : null}
      <span className="vd-row__count">{g.steps.length ? `${first}–${first + g.steps.length - 1}` : "0"}</span>
    </div>
  );
});

