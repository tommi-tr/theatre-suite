import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { clamp, useT } from "@theatre-suite/core";
import { Button, Segmented } from "@theatre-suite/ui";
import { buildState, composeAt, findStep, isGroup, play, previousStep, type PlayState } from "@theatre-suite/projection";
import { ScreenView } from "@theatre-suite/projection/view";
import { patchSteps } from "../model/edit";
import { outputName, stageLabels } from "../lib/labels";
import { useStepUrl } from "../lib/media";
import { useDoc } from "../store/doc";
import { useStage } from "../store/stage";
import { useUi } from "../store/ui";
import { ScreenBox } from "../outputs/ScreenBox";

const MOVABLE = ["image", "video", "camera"];
const near = (v: number) => (Math.abs(v) < 0.012 ? 0 : Math.round(v * 1000) / 1000);

/** The selected step as the audience will see it, with what is under it. It can be played; images and videos can be moved by dragging and resized with the wheel. */
export function Preview() {
  const t = useT();
  const show = useDoc((s) => s.show!);
  const picked = useUi((s) => s.selected.at(-1) ?? null);
  const urlOf = useStepUrl();
  const group = show.entries.find((e) => e.id === picked && isGroup(e));
  const id = group && isGroup(group) ? (group.steps[0]?.id ?? null) : picked;
  const step = findStep(show, id)?.step ?? null;
  const programs = show.outputs.filter((o) => o.shows === "program");
  const [screen, setScreen] = useState(programs[0]?.id ?? "main");
  const output = programs.find((o) => o.id === screen) ?? programs[0] ?? show.outputs[0]!;
  const [running, setRunning] = useState<PlayState | null>(null);
  const screensOpen = useStage((s) => s.outputs.length > 0);
  useEffect(() => setRunning(null), [id]);

  const still = useMemo(() => (step ? composeAt(show, step.id, Date.now()) : null), [show, step]);
  const state = useMemo(() => {
    const p = running ?? still;
    return p && buildState(show, p, output, urlOf, { audio: !!running, pattern: null, labels: stageLabels(t) });
  }, [show, running, still, output, urlOf, t]);

  const start = () => {
    if (!step) return;
    const before = previousStep(show, step.id);
    const from = before ? { ...composeAt(show, before, Date.now()), paused: null } : { ...still!, outputs: {}, paused: null };
    setRunning(play(show, from, step.id, Date.now()));
  };

  /* ---------- dragging the picture ---------- */
  const drag = useRef<{ x: number; y: number; w: number; h: number; lx: number; ly: number } | null>(null);
  const movable = !!step && MOVABLE.includes(step.kind) && !running;
  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!movable || e.button !== 0) return;
    const b = e.currentTarget.getBoundingClientRect();
    drag.current = { x: e.clientX, y: e.clientY, w: b.width, h: b.height, lx: step!.look.x, ly: step!.look.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || (Math.abs(e.clientX - d.x) < 3 && Math.abs(e.clientY - d.y) < 3)) return;
    const x = near(clamp(d.lx + (e.clientX - d.x) / d.w, -1, 1));
    const y = near(clamp(d.ly + (e.clientY - d.y) / d.h, -1, 1));
    useDoc.getState().change((s) => patchSteps(s, [step!.id], (o) => ({ ...o, look: { ...o.look, x, y } })), `move:${step!.id}`);
  };
  const box = useRef<HTMLDivElement>(null);
  const live = useRef({ movable, id: step?.id });
  live.current = { movable, id: step?.id };
  useEffect(() => {
    const el = box.current;
    const onWheel = (e: WheelEvent) => {
      const { movable: ok, id: sid } = live.current;
      if (!ok || !sid) return;
      e.preventDefault();
      const k = Math.exp(-e.deltaY / 900);
      useDoc.getState().change((s) => patchSteps(s, [sid], (o) => ({ ...o, look: { ...o.look, scale: Math.round(clamp(o.look.scale * k, 0.05, 8) * 1000) / 1000 } })), `scale:${sid}`);
    };
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div className="vd-preview">
      <div className="vd-preview__area" ref={box}>
        <ScreenBox output={output}>
          <div className="vd-preview__pic" data-movable={movable || undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)}>
            {state ? <ScreenView state={state} flat /> : <div className="vd-preview__none">{t("Choose a step to see it here.")}</div>}
          </div>
        </ScreenBox>
      </div>
      <div className="vd-preview__bar">
        <Button icon={running ? "stopF" : "playF"} disabled={!step} onClick={() => (running ? setRunning(null) : start())} title={t("Tries it here, with its transition and sound; the projector does not change")}>
          {running ? t("Stop") : t("Try")}
        </Button>
        {movable ? <span className="ts-muted vd-preview__hint ts-ellipsis">{t("Drag to move, wheel to resize")}</span> : null}
        <span className="ts-spacer" />
        {programs.length > 1 ? <Segmented small ariaLabel={t("Screen")} value={output.id} onChange={setScreen} options={programs.map((o) => ({ value: o.id, label: outputName(t, o, show.outputs) }))} /> : null}
        {screensOpen ? (
          <Button icon="monitor" disabled={!step} onClick={() => step && useStage.getState().projector?.playStep(step.id)}>
            {t("Send to the screens")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
