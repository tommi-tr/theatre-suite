import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useT } from "@theatre-suite/core";
import { registerWheel } from "@theatre-suite/ui";
import { EQ_MAX_DB, FREQ_MAX, FREQ_MIN, freqText, freqToX, freqsOf, responseDb, xToFreq, type ToneSet } from "../lib/tone";
import type { Eq } from "../state/types";

export type TonePhase = "start" | "move" | "end";

const GRID = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
const LABELS: Record<number, string> = { 100: "100", 1000: "1k", 10000: "10k" };

type Drag = { band: number } | { cut: "low" | "high" };

/**
 * The equalizer as a line over what is being heard: five points dragged with the mouse (sideways the frequency, up and
 * down how much), and the two edges, dragged inwards to cut the lows and the highs.
 */
export function EqCurve({
  value,
  onChange,
  spectrum,
  height,
  disabled,
  small,
}: {
  value: ToneSet;
  onChange: (patch: Partial<ToneSet>, phase: TonePhase) => void;
  /** 96 levels in dB from 20 Hz to 20 kHz; null = nothing is playing. */
  spectrum?: number[] | null;
  height: number;
  disabled?: boolean;
  small?: boolean;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  const [hot, setHot] = useState<Drag | null>(null);
  const drag = useRef<Drag | null>(null);
  const live = useRef({ value, onChange, hot });
  live.current = { value, onChange, hot };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(60, el.clientWidth)));
    ro.observe(el);
    // The wheel moves the gain of the point under the mouse.
    registerWheel(el, (steps, fine) => {
      const h = live.current.hot;
      if (h && "band" in h) setBand(h.band, live.current.value.eq[h.band] + steps * (fine ? 0.5 : 1), null, "move");
    });
    return () => ro.disconnect();
  }, []);

  const yOf = (db: number) => height / 2 - (Math.max(-EQ_MAX_DB - 3, Math.min(EQ_MAX_DB + 3, db)) / (EQ_MAX_DB + 3)) * (height / 2);
  const freqs = freqsOf(value);

  function setBand(i: number, gain: number, freq: number | null, phase: TonePhase) {
    const v = live.current.value;
    const eq = [...v.eq] as Eq;
    const g = Math.max(-EQ_MAX_DB, Math.min(EQ_MAX_DB, gain));
    eq[i] = Math.abs(g) < 0.4 ? 0 : Math.round(g * 2) / 2;
    if (freq === null) return live.current.onChange({ eq }, phase);
    const f = [...freqsOf(v)] as Eq;
    // The points never jump over each other.
    const lo = i > 0 ? f[i - 1] * 1.12 : FREQ_MIN;
    const hi = i < 4 ? f[i + 1] / 1.12 : FREQ_MAX;
    f[i] = Math.round(Math.max(lo, Math.min(hi, freq)));
    live.current.onChange({ eq, eqFreqs: f }, phase);
  }
  function setCut(side: "low" | "high", x: number, phase: TonePhase) {
    const v = live.current.value;
    const u = x / width;
    if (side === "low") {
      const hz = u < 0.03 ? 0 : Math.round(Math.min(xToFreq(u), v.tone.highCut ? v.tone.highCut / 1.5 : 8000));
      live.current.onChange({ tone: { ...v.tone, lowCut: hz } }, phase);
    } else {
      const hz = u > 0.97 ? 0 : Math.round(Math.max(xToFreq(u), v.tone.lowCut ? v.tone.lowCut * 1.5 : 100));
      live.current.onChange({ tone: { ...v.tone, highCut: hz } }, phase);
    }
  }

  const line = useMemo(() => {
    const n = Math.max(40, Math.round(width / 3));
    let d = "";
    for (let i = 0; i <= n; i++) d += `${i ? "L" : "M"}${((i / n) * width).toFixed(1)} ${yOf(responseDb(value, xToFreq(i / n))).toFixed(1)}`;
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, width, height]);
  const heard = useMemo(() => {
    if (!spectrum) return "";
    let d = `M0 ${height}`;
    spectrum.forEach((db, i) => (d += `L${(((i + 0.5) / spectrum.length) * width).toFixed(1)} ${(height - Math.max(0, Math.min(1, (db + 80) / 75)) * height).toFixed(1)}`));
    return `${d}L${width} ${height}Z`;
  }, [spectrum, width, height]);

  const lowX = value.tone.lowCut > 0 ? freqToX(value.tone.lowCut) * width : 0;
  const highX = value.tone.highCut > 0 ? freqToX(value.tone.highCut) * width : width;
  const pointAt = (i: number) => ({ x: freqToX(freqs[i]) * width, y: yOf(value.eq[i]) });

  const near = (e: RPointerEvent): Drag | null => {
    const r = ref.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best: Drag | null = null;
    let d0 = 22;
    for (let i = 0; i < 5; i++) {
      const p = pointAt(i);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < d0) {
        d0 = d;
        best = { band: i };
      }
    }
    if (best) return best;
    if (Math.abs(x - lowX) < 9) return { cut: "low" };
    if (Math.abs(x - highX) < 9) return { cut: "high" };
    return null;
  };
  const apply = (d: Drag, e: RPointerEvent, phase: TonePhase) => {
    const r = ref.current!.getBoundingClientRect();
    const x = Math.min(width, Math.max(0, e.clientX - r.left));
    if ("cut" in d) return setCut(d.cut, x, phase);
    const db = ((height / 2 - (e.clientY - r.top)) / (height / 2)) * (EQ_MAX_DB + 3);
    setBand(d.band, db, xToFreq(x / width), phase);
  };

  const same = (a: Drag | null, b: Drag) => !!a && (("band" in a && "band" in b && a.band === b.band) || ("cut" in a && "cut" in b && a.cut === b.cut));
  const tip = hot ? ("band" in hot ? `${freqText(freqs[hot.band])} · ${value.eq[hot.band] > 0 ? "+" : ""}${String(value.eq[hot.band]).replace(".", ",").replace("-", "−")} dB` : hot.cut === "low" ? (value.tone.lowCut ? `${t("Lows cut below")} ${freqText(value.tone.lowCut)}` : t("Drag inwards: cuts the lows")) : value.tone.highCut ? `${t("Highs cut above")} ${freqText(value.tone.highCut)}` : t("Drag inwards: cuts the highs")) : null;

  return (
    <div
      ref={ref}
      className={["df-eqcurve", disabled ? "df-eqcurve--off" : "", small ? "df-eqcurve--small" : ""].join(" ")}
      style={{ height, cursor: disabled ? "default" : hot ? ("cut" in hot ? "ew-resize" : "grab") : "default" }}
      role="group"
      aria-label={t("Equalizer")}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        const d = near(e);
        if (!d) return;
        drag.current = d;
        setHot(d);
        e.currentTarget.setPointerCapture(e.pointerId);
        live.current.onChange({}, "start");
      }}
      onPointerMove={(e) => {
        if (disabled) return;
        if (drag.current) apply(drag.current, e, "move");
        else {
          const d = near(e);
          if (d ? !same(hot, d) : hot) setHot(d);
        }
      }}
      onPointerUp={() => {
        if (drag.current) onChange({}, "end");
        drag.current = null;
      }}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => !drag.current && setHot(null)}
      onDoubleClick={(e) => {
        if (disabled) return;
        const d = near(e as unknown as RPointerEvent);
        if (d && "band" in d) setBand(d.band, 0, null, "start");
        else if (d) onChange({ tone: { ...value.tone, ...(d.cut === "low" ? { lowCut: 0 } : { highCut: 0 }) } }, "start");
      }}
    >
      <svg width={width} height={height} aria-hidden="true">
        {GRID.map((f) => (
          <line key={f} x1={freqToX(f) * width} x2={freqToX(f) * width} y1={0} y2={height} className={LABELS[f] ? "df-eqcurve__grid df-eqcurve__grid--strong" : "df-eqcurve__grid"} />
        ))}
        {[-12, 12].map((db) => (
          <line key={db} x1={0} x2={width} y1={yOf(db)} y2={yOf(db)} className="df-eqcurve__grid" />
        ))}
        {heard ? <path d={heard} className="df-eqcurve__heard" /> : null}
        <line x1={0} x2={width} y1={height / 2} y2={height / 2} className="df-eqcurve__zero" />
        {lowX > 0 ? <rect x={0} y={0} width={lowX} height={height} className="df-eqcurve__cut" /> : null}
        {highX < width ? <rect x={highX} y={0} width={width - highX} height={height} className="df-eqcurve__cut" /> : null}
        <path d={`${line}L${width} ${height / 2}L0 ${height / 2}Z`} className="df-eqcurve__fill" />
        <path d={line} className="df-eqcurve__line" />
        {(["low", "high"] as const).map((side) => {
          const x = side === "low" ? Math.max(2, lowX) : Math.min(width - 2, highX);
          return <rect key={side} x={x - 2} y={height / 2 - 11} width={4} height={22} rx={2} className={same(hot, { cut: side }) ? "df-eqcurve__edge df-eqcurve__edge--hot" : "df-eqcurve__edge"} />;
        })}
        {freqs.map((_, i) => {
          const p = pointAt(i);
          return <circle key={i} cx={p.x} cy={p.y} r={same(hot, { band: i }) ? 7 : small ? 4.5 : 5.5} className={value.eq[i] !== 0 ? "df-eqcurve__dot df-eqcurve__dot--on" : "df-eqcurve__dot"} />;
        })}
        {!small
          ? Object.entries(LABELS).map(([f, l]) => (
              <text key={f} x={freqToX(Number(f)) * width + 4} y={height - 5} className="df-eqcurve__label">
                {l}
              </text>
            ))
          : null}
      </svg>
      {tip ? <span className="df-eqcurve__tip mono">{tip}</span> : null}
    </div>
  );
}
