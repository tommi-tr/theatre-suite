import { useMemo, useRef, useState } from "react";
import { useT } from "@theatre-suite/core";
import { sortGos, type Go } from "../model/gos";
import { goViews, type GoView } from "../model/playback";
import { reservationView } from "../model/link";
import { useDoc } from "../store/doc";
import { useLink } from "../store/link";
import { moveGoTo } from "../prepare/actions";
import { runClick, useRun } from "../show/run";
import { anchorAtPoint, useScriptView } from "./view";

/**
 * The GOs on the script itself: a dot at the point chosen in the text, and a line from there to the edge of the
 * script, where the timeline picks it up (its dot on the divider) and goes on to the GO button. Last GO given in
 * green, standby in amber, as in the timeline; the others grey and thin, not to cover the text.
 * Prepara: the dot can be dragged to move the GO (the anchor is taken again from the text under it); a click
 * selects the GO.
 */

/** Across the page when the anchor does not say (an old GO, a script without text). */
const DEFAULT_X = 0.06;

interface Mark {
  go: Go;
  x: number;
  y: number;
}

export function GoMarks({ mode, selectedGoId, onSelectGo }: { mode: "show" | "prepare"; selectedGoId?: string | null; onSelectGo?: (goId: string) => void }) {
  const t = useT();
  const gos = useDoc((s) => s.show?.gos) as Go[] | undefined;
  const g = useScriptView((s) => s.geometry);
  const playback = useRun((s) => s.playback);
  const role = useRun((s) => s.role);
  const linkState = useLink((s) => s.info);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ goId: string; x: number; y: number } | null>(null);

  const list = useMemo(() => sortGos(gos ?? []), [gos]);
  const views = useMemo(() => new Map(goViews(playback, list, role).map((v) => [v.id, v])), [playback, list, role]);
  const marks = useMemo<Mark[]>(() => {
    if (!g) return [];
    const out: Mark[] = [];
    for (const go of list) {
      const i = go.anchor.page - 1;
      if (i < 0 || i >= g.tops.length) continue;
      const ax = (go.anchor as { x?: number }).x ?? DEFAULT_X;
      out.push({ go, x: g.lefts[i] + ax * g.widths[i], y: g.tops[i] + go.anchor.y * g.heights[i] });
    }
    return out;
  }, [g, list]);

  if (!g || !marks.length) return null;
  const resv = reservationView(linkState, t);
  const color = (v: GoView | undefined): string | null => {
    if (!v) return null;
    if (v.status === "last") return "var(--go)";
    if (v.status === "standby" && v.fireable && !resv.other) return resv.mine ? "var(--pre)" : "var(--sb)";
    return null;
  };
  const prepare = mode === "prepare";
  const toContent = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: React.PointerEvent, m: Mark) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as Element;
    el.setPointerCapture(e.pointerId);
    const start = toContent(e);
    let moved = false;
    let last = start;
    const move = (ev: PointerEvent) => {
      last = toContent(ev);
      if (!moved && Math.hypot(last.x - start.x, last.y - start.y) < 4) return;
      moved = true;
      if (prepare) setDrag({ goId: m.go.id, x: last.x, y: last.y });
    };
    const up = () => {
      el.removeEventListener("pointermove", move as EventListener);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (!moved) {
        setDrag(null);
        if (prepare) onSelectGo?.(m.go.id);
        else if (!useRun.getState().locked) runClick(t, m.go.id);
        return;
      }
      if (!prepare) return;
      void anchorAtPoint(last.x, last.y).then((a) => {
        if (a) {
          moveGoTo(m.go.id, a);
          onSelectGo?.(m.go.id);
        }
        setDrag(null);
      });
    };
    el.addEventListener("pointermove", move as EventListener);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const right = g.contentWidth;
  // Grey ones first, the coloured ones over them.
  const ordered = [...marks].sort((a, b) => (color(views.get(a.go.id)) ? 1 : 0) - (color(views.get(b.go.id)) ? 1 : 0));
  return (
    <svg ref={svgRef} className="cue-gomarks" data-mode={mode} width={g.contentWidth} height={g.contentHeight} aria-hidden={prepare ? undefined : "true"}>
      {ordered.map((m) => {
        const v = views.get(m.go.id);
        const c = color(v);
        const d = drag?.goId === m.go.id ? drag : null;
        const x = d ? d.x : m.x;
        const y = d ? d.y : m.y;
        const sel = prepare && selectedGoId === m.go.id;
        // The accent of Cue is pale: on white paper the selected GO is blue (as the selection on the paper of Bardo).
        const stroke = c ?? (sel ? "var(--pre)" : "var(--text-3)");
        return (
          <g key={m.go.id} className="cue-gomark" data-active={c ? "" : undefined} data-sel={sel ? "" : undefined}>
            <path d={`M${x} ${y}H${right}`} stroke={stroke} strokeWidth={c || sel ? 2 : 1} strokeOpacity={c || sel ? 0.9 : 0.4} fill="none" />
            {sel || d ? <circle cx={x} cy={y} r={9} fill="none" stroke={stroke} strokeWidth={1.5} strokeOpacity={0.6} /> : null}
            <circle cx={x} cy={y} r={c || sel ? 5.5 : 4.5} fill={v?.status === "standby" && !c ? "var(--sb)" : stroke} stroke="rgba(0, 0, 0, 0.45)" strokeWidth={1} />
            {/* A wider invisible target, easier to take with the mouse. */}
            <circle className="cue-gomark__hit" cx={x} cy={y} r={11} fill="transparent" onPointerDown={(e) => onDown(e, m)}>
              <title>{prepare ? t("Drag to move this GO on the script") : t("Click: make it the standby")}</title>
            </circle>
          </g>
        );
      })}
    </svg>
  );
}
