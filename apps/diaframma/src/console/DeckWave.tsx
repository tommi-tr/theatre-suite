import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { formatTime, useT } from "@theatre-suite/core";
import { addPoint, bendHandles, bendStretch, curvePath, levelY, movePoint, yLevel } from "../lib/curve";
import { bendFor, envelopeAt, fadeCourse } from "../lib/tone";
import type { LiveDeck } from "../lib/decks";
import { useConsole, waveDetail, type Slot, type WaveDetail } from "../state/decks";
import { consoleSettings, setConsole } from "../state/consoleActions";
import { useDoc } from "../state/doc";

type Drag = { kind: "point"; index: number } | { kind: "bend"; index: number } | { kind: "loop"; edge: 0 | 1 } | { kind: "fadeEnd" } | { kind: "fadeBend" } | { kind: "seek" };

/**
 * The whole track: a click moves the play position; the volume curve is drawn on the wave and the wave follows it. While a
 * fade runs, its curve is drawn where it will happen and can be bent, made longer or stopped higher.
 */
export function DeckOverview({ deck, slot, live, height, editing }: { deck: number; slot: Slot; live: LiveDeck; height: number; editing: boolean }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const last = useRef<{ index: number; at: number } | null>(null);
  const info = useDoc((s) => s.infos[slot.path]);
  const peaks = info && typeof info === "object" ? info.peaks : null;
  const dur = live.duration || (info && typeof info === "object" ? info.durationSec : 0);
  const pct = (s: number) => (dur ? `${Math.min(100, Math.max(0, (s / dur) * 100))}%` : "0%");
  const env = slot.envelope;

  const BARS = 280;
  const bars = useMemo(() => {
    if (!peaks?.length || !dur) return [];
    return Array.from({ length: BARS }, (_, i) => {
      const a = Math.floor((i * peaks.length) / BARS);
      const b = Math.max(a + 1, Math.floor(((i + 1) * peaks.length) / BARS));
      let m = 0;
      for (let k = a; k < b; k++) m = Math.max(m, peaks[k] ?? 0);
      return m * envelopeAt(env, ((i + 0.5) / BARS) * dur);
    });
  }, [peaks, dur, env]);
  const path = (from: number, to: number) => {
    let d = "";
    for (let i = from; i < to; i++) {
      const h = Math.max(1, Math.min(46, bars[i] * 46));
      d += `M${i + 0.5} ${(50 - h).toFixed(1)}V${(50 + h).toFixed(1)}`;
    }
    return d;
  };
  const split = dur && bars.length ? Math.min(BARS, Math.round((live.pos / dur) * BARS)) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const played = useMemo(() => path(0, split), [bars, split]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rest = useMemo(() => path(split, bars.length), [bars, split]);
  const curve = useMemo(() => curvePath(env, dur, levelY), [env, dur]);
  const handles = editing ? bendHandles(env) : [];

  // The running fade, on the time of the file.
  const f = live.fade;
  const speed = slot.params.speed;
  const fadeEnd = f ? Math.min(dur, live.pos + Math.max(0, f.sec - f.t) * speed) : 0;
  const fadeFrom = f ? fadeEnd - f.sec * speed : 0;
  const fadeLevel = (u: number) => (f ? f.from + (f.to - f.from) * fadeCourse(u, f) : 0);
  const fadePath = f && dur ? Array.from({ length: 41 }, (_, i) => `${i ? "L" : "M"}${(((fadeFrom + (i / 40) * f.sec * speed) / dur) * 1000).toFixed(1)} ${levelY(fadeLevel(i / 40)).toFixed(1)}`).join("") : "";

  const at = (e: RPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { sec: Math.min(dur, Math.max(0, ((e.clientX - r.left) / r.width) * dur)), v: yLevel(((e.clientY - r.top) / r.height) * 100), h: r.height, y: e.clientY - r.top };
  };
  const { send, setEnvelope } = useConsole.getState();
  const cur = () => useConsole.getState().slots[deck]?.envelope ?? [];

  const apply = (d: Drag, e: RPointerEvent) => {
    const p = at(e);
    if (d.kind === "seek") send({ op: "seek", deck, sec: p.sec });
    else if (d.kind === "point") setEnvelope(deck, movePoint(cur(), d.index, p.sec, p.v, dur));
    else if (d.kind === "bend") setEnvelope(deck, bendStretch(cur(), d.index, p.v));
    else if (d.kind === "loop") {
      const l = useConsole.getState().live.decks[deck].loop;
      if (!l) return;
      send({ op: "loop", deck, points: d.edge === 0 ? [Math.min(p.sec, l[1] - 0.1), l[1]] : [l[0], Math.max(p.sec, l[0] + 0.1)] });
    } else {
      const now = useConsole.getState().live.decks[deck];
      if (!now.fade) return;
      if (d.kind === "fadeEnd") send({ op: "fadeEdit", deck, sec: Math.max(now.fade.t + 0.2, now.fade.t + (p.sec - now.pos) / speed), ...(Math.abs(p.v - now.fade.to) > 0.03 ? { to: p.v < 0.04 ? 0 : p.v } : {}) });
      else if (Math.abs(now.fade.to - now.fade.from) > 0.01) send({ op: "fadeEdit", deck, bend: bendFor((p.v - now.fade.from) / (now.fade.to - now.fade.from), now.fade.soft) });
    }
  };

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!dur || e.button !== 0) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-h]");
    const kind = el?.dataset.h;
    const index = Number(el?.dataset.i ?? 0);
    let d: Drag;
    if (kind === "point") {
      if (last.current?.index === index && Date.now() - last.current.at < 400) {
        last.current = null;
        setEnvelope(deck, env.filter((_, i) => i !== index));
        return;
      }
      last.current = { index, at: Date.now() };
      d = { kind: "point", index };
    } else if (kind === "bend") d = { kind: "bend", index };
    else if (kind === "loop") d = { kind: "loop", edge: index === 0 ? 0 : 1 };
    else if (kind === "fadeEnd" || kind === "fadeBend") d = { kind };
    else if (editing) {
      const p = at(e);
      const made = addPoint(env, p.sec, p.v);
      setEnvelope(deck, made.points);
      d = { kind: "point", index: made.index };
    } else {
      d = { kind: "seek" };
      apply(d, e);
    }
    drag.current = d;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  return (
    <div
      ref={ref}
      className={editing ? "df-dwave df-dwave--edit" : "df-dwave"}
      style={{ height }}
      title={editing ? t("Click: a new point · drag the points and the small diamonds to bend the volume · double-click a point: remove it") : t("Click to move the play position")}
      onPointerDown={onDown}
      onPointerMove={(e) => {
        const d = drag.current;
        // Moving the play position: only on the click and at the end, never a flutter of jumps.
        if (d && d.kind !== "seek") apply(d, e);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">
        <path d={played} className="df-dwave__played" vectorEffect="non-scaling-stroke" />
        <path d={rest} className="df-dwave__rest" vectorEffect="non-scaling-stroke" />
      </svg>
      {slot.cue > 0 ? <div className="df-wave__dim" style={{ left: 0, width: pct(slot.cue) }} /> : null}
      {slot.out !== null ? <div className="df-wave__dim" style={{ left: pct(slot.out), right: 0 }} /> : null}
      {live.loop ? (
        <div className="df-dwave__loop" style={{ left: pct(live.loop[0]), width: `calc(${pct(live.loop[1])} - ${pct(live.loop[0])})` }}>
          <i data-h="loop" data-i={0} style={{ left: 0 }} />
          <i data-h="loop" data-i={1} style={{ right: 0 }} />
        </div>
      ) : null}
      {curve.line || editing ? (
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" width="100%" height="100%" className="df-dwave__over" aria-hidden="true">
          <path d={curve.line || `M0 ${levelY(1)}L1000 ${levelY(1)}`} className={curve.line ? "df-dwave__curve" : "df-dwave__curve df-dwave__curve--none"} vectorEffect="non-scaling-stroke" />
        </svg>
      ) : null}
      {editing ? env.map((p, i) => <b key={i} data-h="point" data-i={i} className="df-dwave__pt" style={{ left: pct(p.t), top: `${levelY(p.v)}%` }} />) : null}
      {handles.map((h) => (
        <b key={`b${h.index}`} data-h="bend" data-i={h.index} className="df-dwave__bend" style={{ left: pct(h.t), top: `${levelY(h.v)}%` }} />
      ))}
      {f ? (
        <>
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" width="100%" height="100%" className="df-dwave__over" aria-hidden="true">
            <path d={fadePath} className="df-dwave__fade" vectorEffect="non-scaling-stroke" />
          </svg>
          <b data-h="fadeBend" className="df-dwave__bend df-dwave__bend--fade" style={{ left: pct(fadeFrom + (f.sec * speed) / 2), top: `${levelY(fadeLevel(0.5))}%` }} title={t("Drag up or down: bends the fade")} />
          <b data-h="fadeEnd" className="df-dwave__pt df-dwave__pt--fade" style={{ left: pct(fadeEnd), top: `${levelY(f.to)}%` }} title={t("Drag: where the fade ends and at which level")} />
        </>
      ) : null}
      {slot.points.map((m) => (
        <button
          key={m}
          type="button"
          className="df-dwave__mk"
          style={{ left: pct(m) }}
          title={`${t("Marker")} ${formatTime(m, true)}`}
          aria-label={`${t("Marker")} ${formatTime(m, true)}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => send({ op: "seek", deck, sec: m })}
          onKeyDown={(e) => e.key === " " && e.preventDefault()}
        />
      ))}
      <div className={live.playing ? "df-dwave__head" : "df-dwave__head df-dwave__head--still"} style={{ left: pct(live.pos) }} />
      {!peaks ? <span className="df-dwave__wait">{info === "error" ? t("The waveform is not available") : t("Reading the file…")}</span> : null}
    </div>
  );
}

/** The sound around the play position, moving under a fixed line. Dragged sideways it moves the position; the wheel zooms. */
export function DeckScroll({ deck, slot, height }: { deck: number; slot: Slot; height: number }) {
  const t = useT();
  const ref = useRef<HTMLCanvasElement>(null);
  const [detail, setDetail] = useState<WaveDetail | null>(null);
  const info = useDoc((s) => s.infos[slot.path]);
  const ready = typeof info === "object";
  const drag = useRef<{ x: number; from: number; by: number } | null>(null);
  useEffect(() => {
    let on = true;
    setDetail(null);
    if (slot.loading) return;
    waveDetail(slot.path).then((d) => on && setDetail(d));
    return () => {
      on = false;
    };
  }, [slot.path, slot.loading, ready]);
  const latest = useRef({ detail, slot });
  latest.current = { detail, slot };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let seen: unknown = null;
    let since = 0;
    let key = "";
    const colors = { theme: "", played: "", rest: "", line: "", mark: "", loop: "", env: "" };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { live } = useConsole.getState();
      const d = live.decks[deck];
      const now = performance.now();
      if (live !== seen) {
        seen = live;
        since = now;
      }
      const { detail, slot } = latest.current;
      const zoom = consoleSettings().zoomSec;
      // Between two answers of the engine the wave goes on by itself.
      const pos = drag.current ? drag.current.from + drag.current.by : d.pos + (d.playing ? Math.min(0.1, (now - since) / 1000) * slot.params.speed : 0);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      const theme = document.documentElement.dataset.theme ?? "";
      const next = `${pos.toFixed(3)}/${w}/${h}/${zoom}/${theme}/${d.loop}/${detail ? 1 : 0}`;
      if (!w || (next === key && latest.current.slot.envelope === (canvas as unknown as { env?: unknown }).env)) return;
      key = next;
      (canvas as unknown as { env?: unknown }).env = slot.envelope;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (colors.theme !== theme || !colors.rest) {
        const css = getComputedStyle(document.documentElement);
        const c = (n: string) => css.getPropertyValue(n).trim();
        Object.assign(colors, { theme, played: c("--go"), rest: c("--wave-hi"), line: c("--text"), mark: c("--sb"), loop: c("--accent-soft"), env: c("--accent") });
      }
      const g = canvas.getContext("2d")!;
      g.clearRect(0, 0, w, h);
      const toX = (s: number) => w / 2 + ((s - pos) / zoom) * w;
      if (d.loop) {
        g.fillStyle = colors.loop;
        g.fillRect(toX(d.loop[0]), 0, toX(d.loop[1]) - toX(d.loop[0]), h);
      }
      if (detail) {
        const bar = Math.max(2, Math.round(2 * dpr));
        const secPerBar = (bar / w) * zoom;
        // Bars stuck to the file, not to the screen: they slide instead of shimmering.
        const first = Math.floor((pos - zoom / 2) / secPerBar);
        for (let i = first; i <= first + w / bar + 1; i++) {
          const s = i * secPerBar;
          if (s < 0 || s > d.duration) continue;
          const a = Math.floor(s * detail.rate);
          const b = Math.max(a + 1, Math.floor((s + secPerBar) * detail.rate));
          let m = 0;
          for (let k = a; k < b; k++) m = Math.max(m, detail.peaks[k] ?? 0);
          const y = Math.max(dpr, (m / 255) * envelopeAt(slot.envelope, s) * h * 0.48);
          g.fillStyle = s < pos ? colors.played : colors.rest;
          g.fillRect(toX(s), h / 2 - y, bar - dpr * 0.5, y * 2);
        }
      }
      g.fillStyle = colors.mark;
      for (const m of slot.points) {
        const x = toX(m);
        if (x > -10 && x < w + 10) g.fillRect(x, 0, 1.5 * dpr, h);
      }
      g.fillStyle = colors.line;
      g.fillRect(w / 2 - dpr, 0, 2 * dpr, h);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [deck]);

  // The wheel zooms (a plain listener: React's are passive).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setConsole({ zoomSec: Math.max(4, Math.min(60, consoleSettings().zoomSec * (e.deltaY > 0 ? 1.15 : 1 / 1.15))) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <canvas
      ref={ref}
      className="df-dscroll"
      style={{ height }}
      title={t("Drag sideways to move the play position · wheel: zoom")}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, from: useConsole.getState().live.decks[deck].pos, by: 0 };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) d.by = ((d.x - e.clientX) / e.currentTarget.clientWidth) * consoleSettings().zoomSec;
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d && Math.abs(d.by) > 0.01) useConsole.getState().send({ op: "seek", deck, sec: Math.max(0, d.from + d.by) });
      }}
      onPointerCancel={() => (drag.current = null)}
    />
  );
}

/** A small drawing of the fade: the four shapes, or any other by dragging the line up and down. */
export function FadePad({ soft, bend, onChange, width = 58, height = 30 }: { soft: boolean; bend: number; onChange: (s: { soft: boolean; bend: number }) => void; width?: number; height?: number }) {
  const t = useT();
  const y = (u: number) => 3 + fadeCourse(u, { soft, bend }) * (height - 6);
  const d = Array.from({ length: 25 }, (_, i) => `${i ? "L" : "M"}${(2 + (i / 24) * (width - 4)).toFixed(1)} ${y(i / 24).toFixed(1)}`).join("");
  return (
    <svg
      className="df-fadepad"
      width={width}
      height={height}
      role="slider"
      tabIndex={0}
      aria-label={t("Shape of the fade")}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={bend}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const r = e.currentTarget.getBoundingClientRect();
        const b = bendFor((e.clientY - r.top - 3) / (height - 6), soft);
        onChange({ soft, bend: Math.abs(b) < 0.06 ? 0 : b });
      }}
      onDoubleClick={() => onChange({ soft: true, bend: 0 })}
      onKeyDown={(e) => {
        const by = e.key === "ArrowUp" ? -0.1 : e.key === "ArrowDown" ? 0.1 : 0;
        if (!by) return;
        e.preventDefault();
        e.stopPropagation();
        onChange({ soft, bend: Math.round(Math.min(1, Math.max(-1, bend + by)) * 100) / 100 });
      }}
    >
      <title>{t("Drag up or down: bends the fade · double-click: soft")}</title>
      <path d={d} />
      <circle cx={width / 2} cy={y(0.5)} r={3.5} />
    </svg>
  );
}

