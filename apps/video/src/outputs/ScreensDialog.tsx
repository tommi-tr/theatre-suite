import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { clamp, uid, useT } from "@theatre-suite/core";
import { AlertBand, Button, Dialog, Icon, Segmented, Switch } from "@theatre-suite/ui";
import { buildState, isConvex, isSquare, newOutput, SQUARE, startState, type MonitorInfo, type Output, type Point, type Show } from "@theatre-suite/projection";
import { ScreenView } from "@theatre-suite/projection/view";
import { outputName, stageLabels } from "../lib/labels";
import { useStepUrl } from "../lib/media";
import { useDoc } from "../store/doc";
import { closeScreen, openScreen, useStage } from "../store/stage";
import { useUi } from "../store/ui";
import { Row, Slide } from "../prepare/fields";
import { ScreenBox } from "./ScreenBox";

const close = () => {
  useStage.getState().projector?.setPattern(null);
  useUi.getState().closeDialog();
};

const monitorLabel = (t: ReturnType<typeof useT>, m: MonitorInfo, i: number) => `${m.name.replace(/^\\\\\.\\/, "").replace(/^DISPLAY(\d+)$/, (_, n: string) => t("Monitor {n}", { n })) || t("Monitor {n}", { n: i + 1 })} · ${m.width} × ${m.height}`;

/** Projectors and screens: which monitor, how the picture sits on the scenery, the test grid. Every change is seen at once on the screen. */
export function ScreensDialog() {
  const t = useT();
  const show = useDoc((s) => s.show!);
  const change = useDoc((s) => s.change);
  const open = useStage((s) => s.outputs);
  const pattern = useStage((s) => s.pattern);
  const monitors = useStage((s) => s.monitors);
  const [id, setId] = useState(show.outputs[0]!.id);
  const [edit, setEdit] = useState<"corners" | "masks">("corners");
  const o = show.outputs.find((x) => x.id === id) ?? show.outputs[0]!;
  const window = open.find((x) => x.id === o.id);
  const set = (patch: Partial<Output>, key?: string) => change((d) => ({ ...d, outputs: d.outputs.map((x) => (x.id === o.id ? { ...x, ...patch } : x)) }), key && `out-${key}:${o.id}`);
  const others = monitors.filter((m) => !m.current);
  const add = (shows: Output["shows"]) => {
    const n = newOutput(uid(), "", { shows });
    change((d) => ({ ...d, outputs: [...d.outputs, n] }));
    setId(n.id);
  };
  // The grid follows the screen being set.
  useEffect(() => {
    if (useStage.getState().pattern !== null) useStage.getState().projector?.setPattern(o.id);
  }, [o.id]);
  const mIndex = o.monitor ? monitors.findIndex((m) => m.name === o.monitor!.name && m.width === o.monitor!.width && m.height === o.monitor!.height) : -1;
  const reset = !isSquare(o.corners) || o.masks.length || Object.values(o.edges).some(Boolean);
  return (
    <Dialog
      title={t("Projectors and screens")}
      icon="monitor"
      onClose={close}
      closeLabel={t("Close")}
      width={1040}
      footer={
        <>
          <span className="ts-muted vd-foot">{others.length ? t("The picture goes on another monitor, never on this one.") : t("No projector found: connect it and, in the settings of the computer, choose “Extend” the screen.")}</span>
          <span className="ts-spacer" />
          <Button variant="primary" onClick={close}>
            {t("Done")}
          </Button>
        </>
      }
    >
      <div className="vd-screens">
        <div className="vd-screens__list">
          {show.outputs.map((x) => {
            const w = open.find((k) => k.id === x.id);
            return (
              <button key={x.id} type="button" className="vd-screens__item" aria-pressed={x.id === o.id} onClick={() => setId(x.id)}>
                <span className={`ts-dot ${w ? (w.monitor || w.windowed ? "ts-dot--go" : "ts-dot--sb") : ""}`} />
                <span className="ts-ellipsis">{outputName(t, x, show.outputs)}</span>
              </button>
            );
          })}
          <Button variant="ghost" icon="plus" title={t("Another projector, with the same show or with steps of its own")} onClick={() => add("program")}>
            {t("Screen")}
          </Button>
          <Button variant="ghost" icon="plus" title={t("For who is on or behind the stage: what is on, what comes next, notes and clock")} onClick={() => add("stage")}>
            {t("Stage monitor")}
          </Button>
        </div>

        <div className="vd-screens__mid">
          <ScreenBox output={o} real className="vd-screens__view">
            <Geometry output={o} show={show} mode={edit} set={set} />
          </ScreenBox>
          {o.shows === "program" ? (
            <div className="vd-screens__tools">
              <Segmented
                small
                ariaLabel={t("What to move")}
                value={edit}
                onChange={setEdit}
                options={[
                  { value: "corners", label: t("Corners"), icon: "corners" },
                  { value: "masks", label: t("Masks"), icon: "edges" },
                ]}
              />
              {edit === "masks" ? (
                <Button variant="sm" icon="plus" onClick={() => set({ masks: [...o.masks, { id: uid(), name: "", soft: 0, points: [[0, 0.75], [1, 0.75], [1, 1], [0, 1]] }] })}>
                  {t("Mask")}
                </Button>
              ) : null}
              <span className="ts-muted ts-ellipsis">{edit === "corners" ? t("Drag the corners until the picture fits the scenery") : t("Black areas: drag the points, double click on a side adds one")}</span>
              <span className="ts-spacer" />
              {reset ? (
                <Button variant="sm" icon="reset" onClick={() => set({ corners: SQUARE, masks: [], edges: { left: 0, top: 0, right: 0, bottom: 0 } })}>
                  {t("Full picture")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="vd-screens__set">
          {window && !window.windowed && !window.monitor ? (
            <AlertBand tone="warn">{t("Its monitor is not connected: the picture comes back by itself when it is.")}</AlertBand>
          ) : null}
          <div className="vd-btns">
            {window ? (
              <Button icon="x" onClick={() => void closeScreen(o.id)}>
                {t("Close the screen")}
              </Button>
            ) : (
              <>
                <Button variant="primary" icon="monitor" onClick={() => void openScreen(o.id)}>
                  {t("Open the screen")}
                </Button>
                <Button icon="window" iconOnly title={t("In a window, to try without a projector")} aria-label={t("In a window, to try without a projector")} onClick={() => void openScreen(o.id, true)} />
              </>
            )}
          </div>
          <Row label={t("Test grid")} hint={t("On the screen: its borders must all be seen and the circle must look round.")}>
            <Switch checked={pattern === o.id} disabled={!window} label={t("Test grid")} onChange={(on) => useStage.getState().projector?.setPattern(on ? o.id : null)} />
          </Row>
          <Row label={t("Name")}>
            <input className="ts-input" value={o.name} maxLength={40} placeholder={outputName(t, { ...o, name: "" }, show.outputs)} aria-label={t("Name")} onChange={(e) => set({ name: e.target.value }, "name")} />
          </Row>
          <Row label={t("Monitor")}>
            <select
              className="ts-select"
              aria-label={t("Monitor")}
              value={o.monitor ? (mIndex >= 0 ? String(mIndex) : "gone") : "auto"}
              onChange={(e) => {
                const m = monitors[Number(e.target.value)];
                set({ monitor: e.target.value === "auto" || !m ? null : { name: m.name, width: m.width, height: m.height, x: m.x, y: m.y } });
              }}
            >
              <option value="auto">{t("The first one free")}</option>
              {o.monitor && mIndex < 0 ? <option value="gone">{t("{name} (not connected)", { name: `${o.monitor.width} × ${o.monitor.height}` })}</option> : null}
              {monitors.map((m, i) => (m.current ? null : (
                <option key={i} value={i}>
                  {monitorLabel(t, m, i)}
                </option>
              )))}
            </select>
          </Row>
          <Row label={t("Rotation")}>
            <Segmented small ariaLabel={t("Rotation")} value={String(o.rotation) as "0" | "90" | "180" | "270"} onChange={(r) => set({ rotation: Number(r) as Output["rotation"] })} options={(["0", "90", "180", "270"] as const).map((r) => ({ value: r, label: `${r}°` }))} />
          </Row>
          {o.shows === "program" ? (
            <>
              <Row label={t("From behind")} hint={t("Rear projection: the picture is mirrored.")}>
                <Switch checked={o.mirror} label={t("From behind")} onChange={(mirror) => set({ mirror })} />
              </Row>
              <Slide label={t("Brightness")} value={Math.round(o.brightness * 100)} min={10} max={100} def={100} unit="%" onChange={(v) => set({ brightness: v / 100 }, "bright")} />
              <div className="ts-label vd-sub">{t("Soft borders")}</div>
              {(["left", "right", "top", "bottom"] as const).map((k) => (
                <Slide key={k} label={k === "left" ? t("Left") : k === "right" ? t("Right") : k === "top" ? t("Top") : t("Bottom")} value={Math.round(o.edges[k] * 100)} min={0} max={50} def={0} unit="%" onChange={(v) => set({ edges: { ...o.edges, [k]: v / 100 } }, `edge-${k}`)} />
              ))}
              {edit === "masks"
                ? o.masks.map((m, i) => (
                    <div key={m.id} className="vd-maskrow">
                      <Slide label={t("Mask {n} · soft", { n: i + 1 })} value={Math.round(m.soft * 100)} min={0} max={100} def={0} unit="%" onChange={(v) => set({ masks: o.masks.map((x) => (x.id === m.id ? { ...x, soft: v / 100 } : x)) }, `soft-${m.id}`)} />
                      <Button variant="ghost" iconOnly icon="trash" aria-label={t("Delete the mask")} title={t("Delete the mask")} onClick={() => set({ masks: o.masks.filter((x) => x.id !== m.id) })} />
                    </div>
                  ))
                : null}
            </>
          ) : (
            <p className="vd-hint">{t("It shows what is on, the notes, what comes next, the time left and the clock.")}</p>
          )}
          {show.outputs.length > 1 ? (
            <Button
              variant="sm"
              icon="trash"
              onClick={() => {
                change((d) => removeOutput(d, o.id));
                setId(show.outputs.find((x) => x.id !== o.id)!.id);
              }}
            >
              {t("Delete this screen")}
            </Button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}

/** Steps that went only on the screen that is gone go on every screen. */
export function removeOutput(show: Show, id: string): Show {
  const fix = <S extends { outputs: string[] | null }>(s: S): S => {
    if (!s.outputs?.includes(id)) return s;
    const left = s.outputs.filter((x) => x !== id);
    return { ...s, outputs: left.length ? left : null };
  };
  return { ...show, outputs: show.outputs.filter((o) => o.id !== id), entries: show.entries.map((e) => (e.kind === "group" ? { ...e, steps: e.steps.map(fix) } : fix(e))) };
}

type Handle = { kind: "corner"; i: number } | { kind: "point"; mask: string; i: number } | { kind: "mask"; mask: string; from: Point; points: Point[] };

/** The screen with its grid, the corners and the points of the masks to drag. */
function Geometry({ output: o, show, mode, set }: { output: Output; show: Show; mode: "corners" | "masks"; set: (patch: Partial<Output>, key?: string) => void }) {
  const t = useT();
  const urlOf = useStepUrl();
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Handle | null>(null);
  const state = useMemo(() => buildState(show, startState(show), o, urlOf, { audio: false, pattern: o.shows === "program" ? outputName(t, o, show.outputs) : null, labels: stageLabels(t) }), [show, o, urlOf, t]);
  const at = (e: { clientX: number; clientY: number }): Point => {
    const b = box.current!.getBoundingClientRect();
    return [clamp((e.clientX - b.left) / b.width, 0, 1), clamp((e.clientY - b.top) / b.height, 0, 1)];
  };
  const moveCorner = (i: number, p: Point) => {
    const corners = o.corners.map((c, k) => (k === i ? p : c)) as Output["corners"];
    // Crossed corners would fold the picture on itself.
    if (isConvex(corners)) set({ corners }, "corners");
  };
  const movePoint = (mask: string, i: number, p: Point) => set({ masks: o.masks.map((m) => (m.id === mask ? { ...m, points: m.points.map((q, k) => (k === i ? p : q)) } : m)) }, `mask-${mask}`);
  const start = (h: Handle) => (e: RPointerEvent) => {
    e.stopPropagation();
    drag.current = h;
    box.current!.setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus?.();
  };
  const onMove = (e: RPointerEvent) => {
    const h = drag.current;
    if (!h) return;
    const p = at(e);
    if (h.kind === "corner") moveCorner(h.i, p);
    else if (h.kind === "point") movePoint(h.mask, h.i, p);
    else {
      const dx = p[0] - h.from[0];
      const dy = p[1] - h.from[1];
      set({ masks: o.masks.map((m) => (m.id === h.mask ? { ...m, points: h.points.map(([x, y]): Point => [clamp(x + dx, 0, 1), clamp(y + dy, 0, 1)]) } : m)) }, `mask-${h.mask}`);
    }
  };
  /** Arrows: a thousandth at a time, ten with Shift. */
  const nudge = ([x, y]: Point, to: (p: Point) => void) => (e: React.KeyboardEvent) => {
    const d = e.shiftKey ? 0.01 : 0.001;
    const m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (!m) return;
    e.preventDefault();
    to([clamp(x + m[0]!, 0, 1), clamp(y + m[1]!, 0, 1)]);
  };
  const addPoint = (mask: string) => (e: React.MouseEvent) => {
    const m = o.masks.find((x) => x.id === mask)!;
    const [px, py] = at(e);
    const far = m.points.map(([x, y], i) => {
      const [x2, y2] = m.points[(i + 1) % m.points.length]!;
      const l = (x2 - x) ** 2 + (y2 - y) ** 2 || 1;
      const k = clamp(((px - x) * (x2 - x) + (py - y) * (y2 - y)) / l, 0, 1);
      return Math.hypot(px - x - k * (x2 - x), py - y - k * (y2 - y));
    });
    const i = far.indexOf(Math.min(...far));
    set({ masks: o.masks.map((x) => (x.id === mask ? { ...x, points: [...x.points.slice(0, i + 1), [px, py] as Point, ...x.points.slice(i + 1)] } : x)) });
  };
  const corners = [t("Top left"), t("Top right"), t("Bottom right"), t("Bottom left")];
  return (
    <div ref={box} className="vd-geo" onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
      <ScreenView state={state} />
      {o.shows === "program" && mode === "masks" ? (
        <svg viewBox="0 0 1 1" preserveAspectRatio="none">
          {o.masks.map((m) => (
            <polygon key={m.id} points={m.points.map((p) => p.join(",")).join(" ")} onPointerDown={(e) => start({ kind: "mask", mask: m.id, from: at(e), points: m.points })(e)} onDoubleClick={addPoint(m.id)} />
          ))}
        </svg>
      ) : null}
      {o.shows !== "program"
        ? null
        : mode === "corners"
          ? o.corners.map((p, i) => <button key={i} type="button" className="vd-geo__h" aria-label={corners[i]} title={corners[i]} style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }} onPointerDown={start({ kind: "corner", i })} onKeyDown={nudge(p, (q) => moveCorner(i, q))} />)
          : o.masks.flatMap((m) =>
              m.points.map((p, i) => (
                <button
                  key={`${m.id}${i}`}
                  type="button"
                  className="vd-geo__h vd-geo__h--small"
                  aria-label={t("Point {n}", { n: i + 1 })}
                  title={t("Drag; right click takes the point away")}
                  style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }}
                  onPointerDown={(e) => e.button === 0 && start({ kind: "point", mask: m.id, i })(e)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (m.points.length > 3) set({ masks: o.masks.map((x) => (x.id === m.id ? { ...x, points: x.points.filter((_, k) => k !== i) } : x)) });
                  }}
                  onKeyDown={nudge(p, (q) => movePoint(m.id, i, q))}
                />
              )),
            )}
      {mode === "masks" && !o.masks.length ? (
        <div className="vd-geo__none">
          <Icon name="edges" size={18} />
          {t("No masks: add one to keep a part of the picture black")}
        </div>
      ) : null}
    </div>
  );
}
