import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, isTouchpadWheel } from "@theatre-suite/ui";
import { useShallow } from "zustand/react/shallow";
import { addressProblems } from "../model/addresses";
import { fixtureType } from "../model/fixtureTypes";
import { lensColor } from "../model/universe";
import type { Id } from "../model/types";
import { fmtNum } from "../lib/format";
import { numberClick } from "../modes/setup/LightsList";
import { useSelectedIds } from "../modes/setup/common";
import { useSetup } from "../modes/setup/store";
import { addressRange } from "../print/printData";
import { lightPosition } from "../stage/geometry";
import { useDoc } from "../store/doc";
import { useOutput } from "../store/output";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { PlotDrawing, Tint } from "./PlotDrawing";
import { PlotSymbol } from "./glyphs";
import { plotLayout } from "./layout";
import { fitView, zoomAt, type PlotView } from "./view";
import "./plot.css";

/** How far a pointer may move and still be a click. */
const CLICK = 4;

/**
 * "Schema luci" (Allestimento): the stage from above in essential lines, the bars where they are and the lights attached
 * to them. The selection is the one of the list and of the stage; the wheel zooms, dragging moves the drawing.
 */
export function LightPlot() {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const show = useSettings((s) => s.settings.plot);
  const selected = useSelectedIds();
  const problems = useMemo(() => {
    const p = addressProblems(doc);
    return new Set<Id>([...p.conflicts.keys(), ...p.outOfRange]);
  }, [doc]);
  const colours = useOutput(useShallow((s) => doc.fixtures.map((f) => lensColor(f, s.output))));
  const live = useMemo(() => new Map(doc.fixtures.map((f, i) => [f.id, colours[i] ?? null])), [doc.fixtures, colours]);

  /* The view: fitted to the room until the person zooms or moves it. */
  const areaRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [own, setOwn] = useState<PlotView | null>(null);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // In a narrow window the names of the bars go above them, so the drawing keeps its size.
  const labels = size.w > 0 && size.w < 520 ? "above" : "side";
  const plot = useMemo(() => plotLayout(doc, t, lang, { addresses: show.addresses, names: show.names, labels }), [doc, t, lang, show.addresses, show.names, labels]);
  // There the zoom buttons float over the bottom: the drawing stays above them.
  const fit = useMemo(() => fitView(plot.box, size.w, size.h - (labels === "above" ? 34 : 0)), [plot.box, size, labels]);
  const view = own ?? fit;
  const viewRef = useRef({ view, fit });
  viewRef.current = { view, fit };
  const zoomBy = useCallback((f: number, x?: number, y?: number) => {
    const el = areaRef.current;
    if (!el) return;
    const { view: v, fit: base } = viewRef.current;
    const next = zoomAt(v, f, x ?? el.clientWidth / 2, y ?? el.clientHeight / 2, base.k);
    // Back to the whole drawing: it follows the size of the window again.
    setOwn(next.k <= base.k * 1.001 ? null : next);
  }, []);
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      // Two fingers on a touchpad move the drawing, a pinch (Ctrl + wheel for the browser) and the mouse wheel zoom it.
      if (!e.ctrlKey && isTouchpadWheel(e as WheelEvent & { wheelDeltaY?: number })) setOwn({ ...viewRef.current.view, x: viewRef.current.view.x - e.deltaX, y: viewRef.current.view.y - e.deltaY });
      else zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  /* Dragging the paper; a press that does not move is a click. */
  const drag = useRef<{ x: number; y: number; view: PlotView; moved: boolean } | null>(null);
  const [hover, setHover] = useState<Id | null>(null);
  const [dragging, setDragging] = useState(false);
  const idAt = (e: { target: EventTarget }) => (e.target as Element).closest?.("[data-light]")?.getAttribute("data-light") ?? null;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    drag.current = { x: e.clientX, y: e.clientY, view, moved: false };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return setHover(idAt(e));
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < CLICK) return;
    if (!d.moved) {
      d.moved = true;
      setHover(null);
      setDragging(true);
      areaRef.current?.setPointerCapture(e.pointerId);
    }
    setOwn({ ...d.view, x: d.view.x + e.clientX - d.x, y: d.view.y + e.clientY - d.y });
  };
  const justDragged = useRef(false);
  const onUp = () => {
    justDragged.current = !!drag.current?.moved;
    drag.current = null;
    setDragging(false);
  };
  const onClick = (e: MouseEvent) => {
    if (justDragged.current) return void (justDragged.current = false);
    const id = idAt(e);
    const ui = useUi.getState();
    if (useSetup.getState().numbering) return id ? numberClick(t, id) : undefined;
    if (!id) return ui.setSelection([]);
    if (e.ctrlKey || e.metaKey || e.shiftKey) ui.setSelection(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id], id, id);
    else ui.setSelection([id], id, id);
  };
  const toChannels = (id: Id) => {
    useUi.getState().setSelection([id], id, id);
    useSetup.getState().setCentre("map", true);
  };
  const onDouble = (e: MouseEvent) => {
    const id = idAt(e);
    if (id && !useSetup.getState().numbering) toChannels(id);
  };

  const set = (patch: Partial<typeof show>) => useSettings.getState().update({ plot: { ...show, ...patch } });
  const aimed = hover ? [...selected, hover] : selected;
  const one = selected.length === 1 ? doc.fixtures.find((f) => f.id === selected[0]) : undefined;

  return (
    <div className="gv-plot gp" aria-label={t("Light plot")}>
      <div className="gv-plot__bar">
        <span className="gv-plot__show" role="group" aria-label={t("Show on the plot")}>
          <Button variant="sm" on={show.addresses} aria-pressed={show.addresses} onClick={() => set({ addresses: !show.addresses })}>
            {t("Addresses")}
          </Button>
          <Button variant="sm" on={show.names} aria-pressed={show.names} onClick={() => set({ names: !show.names })}>
            {t("Names")}
          </Button>
          <Button variant="sm" on={show.colours} aria-pressed={show.colours} onClick={() => set({ colours: !show.colours })}>
            {t("Colours")}
          </Button>
          <Button variant="sm" on={show.aim} aria-pressed={show.aim} title={t("Where every light points")} onClick={() => set({ aim: !show.aim })}>
            {t("Aiming")}
          </Button>
        </span>
        <span className="ts-spacer" />
        {one ? (
          <Button variant="sm" icon="listNum" title={t("The DMX channels of light {n} on the address map (double click on the light)", { n: one.number })} onClick={() => toChannels(one.id)}>
            {t("DMX channels")}
          </Button>
        ) : null}
        <span className="gv-plot__zoom">
          <Button variant="sm" iconOnly icon="minus" aria-label={t("Smaller")} title={t("Smaller")} disabled={!own} onClick={() => zoomBy(1 / 1.3)} />
          <Button variant="sm" disabled={!own} title={t("The whole plot in view")} onClick={() => setOwn(null)}>
            {t("Fit")}
          </Button>
          <Button variant="sm" iconOnly icon="plus" aria-label={t("Larger")} title={t("Larger")} onClick={() => zoomBy(1.3)} />
        </span>
      </div>
      <div ref={areaRef} className="gv-plot__area" data-dragging={dragging ? "" : undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)} onClick={onClick} onDoubleClick={onDouble}>
        <svg width={size.w} height={size.h} role="img" aria-label={t("Light plot")}>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <PlotDrawing t={t} plot={plot} colours={show.colours} aim={show.aim} aimed={aimed} selected={selected} problems={problems} live={live} />
          </g>
        </svg>
        {hover && !dragging ? <Hover id={hover} view={view} width={size.w} height={size.h} box={plot.lights.find((l) => l.id === hover)?.box} /> : null}
        {doc.fixtures.length === 0 ? <p className="gv-plot__none">{t("There are no lights in this show yet.")}</p> : null}
      </div>
      {plot.legend.length ? (
        <div className="gv-plot__key" aria-label={t("Key")}>
          {plot.legend
            .filter((e, i, all) => all.findIndex((x) => x.glyph === e.glyph) === i)
            .map((e) => (
              <span key={e.glyph}>
                <PlotSymbol glyph={e.glyph} /> {e.short}
              </span>
            ))}
          {plot.marks.floor ? (
            <span>
              <svg width="14" height="14" aria-hidden="true">
                <path d="M2 10h10" stroke="var(--gp-ink-3)" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              {t("on the floor")}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** What a light is, next to it, while the pointer is over it. */
function Hover({ id, view, width, height, box }: { id: Id; view: PlotView; width: number; height: number; box?: { x0: number; y0: number; x1: number; y1: number } }) {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const f = doc.fixtures.find((x) => x.id === id);
  const live = useOutput((s) => (f ? lensColor(f, s.output) : null));
  if (!f || !box) return null;
  const p = lightPosition(f, doc);
  const n = (v: number) => fmtNum(v, lang, 1);
  const W = 220;
  const right = box.x1 * view.k + view.x + 10;
  const left = right + W > width ? Math.max(4, box.x0 * view.k + view.x - 10 - W) : right;
  const top = Math.max(4, Math.min(height - 100, box.y0 * view.k + view.y));
  return (
    <div className="gv-plot__card" style={{ left, top, width: W }} role="tooltip">
      <b>
        {f.number} · {f.name || t(fixtureType(f.typeId).name)}
      </b>
      <span>
        {t(fixtureType(f.typeId).name)}
        {f.unused ? ` · ${t("not used")}` : ""}
      </span>
      <span>
        DMX <span className="mono">{addressRange(f)}</span>
        {live ? (
          <svg width="10" height="10" aria-hidden="true">
            <Tint x={5} y={5} r={4} tint={live} />
          </svg>
        ) : null}
      </span>
      <span>{t("{z} m high, {x} m from the centre", { z: n(p.z), x: n(Math.abs(p.x)) })}</span>
    </div>
  );
}
