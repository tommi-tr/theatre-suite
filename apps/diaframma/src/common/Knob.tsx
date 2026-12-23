import { useEffect, useRef } from "react";
import { NumberField, registerWheel } from "@theatre-suite/ui";

const START = -135;
const point = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(20 + r * Math.cos(a)).toFixed(2)} ${(20 + r * Math.sin(a)).toFixed(2)}`;
};
const arc = (from: number, to: number) => {
  const [a, b] = from < to ? [from, to] : [to, from];
  return `M${point(a, 16)} A16 16 0 ${b - a > 180 ? 1 : 0} 1 ${point(b, 16)}`;
};

/**
 * A round control: dragged up and down (Shift: finer), mouse wheel, arrows; a double click puts it back.
 * The value under it can be typed.
 */
export function Knob({
  label,
  name,
  value,
  min,
  max,
  zero = 0,
  step,
  text,
  onChange,
  onName,
  off,
  title,
  size = 34,
  curve = 1,
}: {
  /** For screen readers and the typed value: says which deck too. */
  label: string;
  name: string;
  value: number;
  min: number;
  max: number;
  /** The neutral value, at the top of the knob. */
  zero?: number;
  step: number;
  text: string;
  onChange: (v: number) => void;
  /** A click on the name (used for the kill of the tone knobs). */
  onName?: () => void;
  /** The name is lit: the band is killed. */
  off?: boolean;
  title?: string;
  size?: number;
  /** More than 1: the travel towards the minimum speeds up (dB down to silence). */
  curve?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; at: number } | null>(null);
  /** The neutral value is at the centre of the travel: 0…1. */
  const toTravel = (v: number) => (v >= zero ? 0.5 + ((v - zero) / (max - zero)) * 0.5 : 0.5 - ((zero - v) / (zero - min)) ** (1 / curve) * 0.5);
  const fromTravel = (x: number) => {
    const u = Math.min(1, Math.max(0, x));
    const v = u >= 0.5 ? zero + (u - 0.5) * 2 * (max - zero) : zero - ((0.5 - u) * 2) ** curve * (zero - min);
    return Math.min(max, Math.max(min, Math.round(v / step) * step));
  };
  const live = useRef({ value, onChange, toTravel, fromTravel });
  live.current = { value, onChange, toTravel, fromTravel };
  const nudge = (by: number) => {
    const c = live.current;
    const next = c.fromTravel(c.toTravel(c.value) + by);
    c.onChange(next === c.value ? Math.min(max, Math.max(min, c.value + Math.sign(by) * step)) : next);
  };
  const move = useRef(nudge);
  move.current = nudge;
  useEffect(() => registerWheel(ref.current, (steps, fine) => move.current(steps * (fine ? 0.01 : 0.03))), []);
  const deg = START + toTravel(value) * 270;
  return (
    <div className="df-knob" title={title}>
      <div
        ref={ref}
        className="df-knob__dial"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        style={{ width: size, height: size }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, at: toTravel(value) };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const by = (d.y - e.clientY) / (e.shiftKey ? 700 : 160);
          drag.current = { y: e.clientY, at: Math.min(1, Math.max(0, d.at + by)) };
          let next = fromTravel(drag.current.at);
          // The neutral value holds the knob a little.
          if (Math.abs(drag.current.at - 0.5) < 0.015) next = zero;
          if (next !== value) onChange(next);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(zero)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            e.stopPropagation();
            nudge((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 0.1 : 0.02));
          } else if (e.key === "Home") {
            e.preventDefault();
            onChange(zero);
          }
        }}
      >
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d={arc(START, -START)} className="df-knob__track" />
          {Math.abs(deg) > 1 ? <path d={arc(0, deg)} className={off ? "df-knob__fill df-knob__fill--off" : "df-knob__fill"} /> : null}
          <circle cx="20" cy="20" r="11.5" className="df-knob__cap" />
          <line x1="20" y1="11" x2="20" y2="16" className="df-knob__mark" transform={`rotate(${deg.toFixed(1)} 20 20)`} />
        </svg>
      </div>
      {onName ? (
        <button type="button" className={off ? "df-knob__name df-knob__name--btn df-knob__name--off" : "df-knob__name df-knob__name--btn"} aria-pressed={!!off} onClick={onName} onKeyDown={(e) => e.key === " " && e.preventDefault()}>
          {name}
        </button>
      ) : (
        <span className="df-knob__name">{name}</span>
      )}
      <NumberField className="df-knob__val mono" value={value} text={text} label={label} min={min} max={max} onCommit={onChange} />
    </div>
  );
}
