import { useRef, type PointerEvent, type RefObject } from "react";
import { useT } from "@theatre-suite/core";

/**
 * A horizontal bar to drag up and down: it sets how much of `container` (from the bottom) the part below it takes,
 * as a share 0–1 (clamped to `min`…`max`). Double click: back to `reset`. Arrows move it by 5 %.
 */
export function Splitter({ container, value, onChange, min = 0.2, max = 0.85, reset, label }: { container: RefObject<HTMLElement | null>; value: number; onChange: (v: number) => void; min?: number; max?: number; reset: number; label?: string }) {
  const t = useT();
  const dragging = useRef(false);
  const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)) * 1000) / 1000;
  const fromEvent = (e: PointerEvent<HTMLDivElement>) => {
    const r = container.current?.getBoundingClientRect();
    if (!r || r.height <= 0) return;
    onChange(clamp((r.bottom - e.clientY) / r.height));
  };
  return (
    <div
      className="gv-splitter"
      role="separator"
      aria-orientation="horizontal"
      aria-label={label ?? t("Drag to change the height of the desk")}
      title={`${label ?? t("Drag to change the height of the desk")} · ${t("double click: back as it was")}`}
      aria-valuemin={Math.round(min * 100)}
      aria-valuemax={Math.round(max * 100)}
      aria-valuenow={Math.round(value * 100)}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
      }}
      onPointerMove={(e) => dragging.current && fromEvent(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onDoubleClick={() => onChange(reset)}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") onChange(clamp(value + 0.05));
        else if (e.key === "ArrowDown") onChange(clamp(value - 0.05));
        else return;
        e.preventDefault();
      }}
    >
      <span className="gv-splitter__grip" />
    </div>
  );
}
