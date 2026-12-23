import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { formatTime, useT } from "@theatre-suite/core";
import { addPoint, bendHandles, bendStretch, curvePath, levelY, movePoint, yLevel } from "../lib/curve";
import { bendFor, envelopeAt, fadeCourse } from "../lib/tone";
import type { LiveDeck } from "../lib/decks";
import { useConsole, waveDetail, type Slot, type WaveDetail } from "../state/decks";
import { consoleSettings, setConsole } from "../state/consoleActions";
import { useDoc } from "../state/doc";

type Drag = { kind: "point"; index: number } | { kind: "bend"; index: number } | { kind: "loop"; edge: 0 | 1 } | { kind: "fadeEnd" } | { kind: "fadeBend" } | { kind: "seek" };

/** The handles of a running fade: its end (when and at which level) and its middle (how it bends). */
function dragFade(deck: number, handle: "fadeEnd" | "fadeBend", sec: number, v: number): void {
  const { live, slots, send } = useConsole.getState();
  const d = live.decks[deck];
  const f = d.fade;
  if (!f) return;
  if (handle === "fadeEnd") {
    const to = v < 0.05 ? 0 : v > 0.96 ? 1 : v;
    send({ op: "fadeEdit", deck, sec: Math.max(f.t + 0.2, f.t + (sec - d.pos) / (slots[deck]?.params.speed ?? 1)), ...(Math.abs(to - f.to) > 0.02 ? { to } : {}) });
  } else if (Math.abs(f.to - f.from) > 0.01) send({ op: "fadeEdit", deck, bend: bendFor((v - f.from) / (f.to - f.from), f.soft) });
}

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
    } else dragFade(deck, d.kind, p.sec, p.v);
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
      {f && (f.sec * speed) / dur > 0.08 ? (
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

type ScrollDrag = { kind: "move"; x: number; from: number; by: number } | { kind: "point" | "bend"; index: number } | { kind: "fadeEnd" | "fadeBend" };

/**
 * The sound around the play position, moving under a fixed line: dragged sideways it moves the position, the wheel zooms.
 * Close up it is also the place to bend a fade while it runs, and to draw the volume (`editing`).
 */
export function DeckScroll({ deck, slot, height, editing }: { deck: number; slot: Slot; height: number; editing: boolean }) {
  const t = useT();
  const ref = useRef<HTMLCanvasElement>(null);
  const [detail, setDetail] = useState<WaveDetail | null>(null);
  const info = useDoc((s) => s.infos[slot.path]);
  const ready = typeof info === "object";
  const drag = useRef<ScrollDrag | null>(null);
  const last = useRef<{ index: number; at: number } | null>(null);
  useEffect(() => {
    let on = true;
    setDetail(null);
    if (slot.loading) return;
    waveDetail(slot.path).then((d) => on && setDetail(d));
    return () => {
      on = false;
    };
  }, [slot.path, slot.loading, ready]);
  const latest = useRef({ detail, slot, editing });
  latest.current = { detail, slot, editing };

  /** What the canvas shows now, for drawing and for the mouse. */
  const view = useRef({ pos: 0, zoom: 12 });
  const fadeView = () => {
    const d = useConsole.getState().live.decks[deck];
    const f = d.fade;
    if (!f) return null;
    const speed = latest.current.slot.params.speed;
    const end = view.current.pos + Math.max(0, f.sec - f.t) * speed;
    return { f, end, from: end - f.sec * speed, speed, level: (u: number) => f.from + (f.to - f.from) * fadeCourse(u, f) };
  };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    let seen: unknown = null;
    let since = 0;
    let key = "";
    let env: unknown = null;
    const colors = { theme: "", played: "", rest: "", line: "", mark: "", loop: "", env: "", back: "" };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { live } = useConsole.getState();
      const d = live.decks[deck];
      const now = performance.now();
      if (live !== seen) {
        seen = live;
        since = now;
      }
      const { detail, slot, editing } = latest.current;
      const g0 = drag.current;
      // Between two answers of the engine the wave goes on by itself.
      const pos = g0?.kind === "move" ? g0.from + g0.by : d.pos + (d.playing ? Math.min(0.1, (now - since) / 1000) * slot.params.speed : 0);
      // A running fade is always seen up to its end.
      const ahead = d.fade ? (d.fade.sec - d.fade.t) * slot.params.speed * 2.3 : 0;
      const zoom = Math.max(consoleSettings().zoomSec, Math.min(120, ahead));
      view.current = { pos, zoom };
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      const theme = document.documentElement.dataset.theme ?? "";
      const next = `${pos.toFixed(3)}/${w}/${h}/${zoom.toFixed(2)}/${theme}/${d.loop}/${detail ? 1 : 0}/${editing}/${d.fade ? `${d.fade.bend}${d.fade.sec}${d.fade.to}${d.fade.soft}` : ""}`;
      if (!w || (next === key && slot.envelope === env)) return;
      key = next;
      env = slot.envelope;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (colors.theme !== theme || !colors.rest) {
        const css = getComputedStyle(document.documentElement);
        const c = (n: string) => css.getPropertyValue(n).trim();
        Object.assign(colors, { theme, played: c("--go"), rest: c("--wave-hi"), line: c("--text"), mark: c("--sb-fill"), loop: c("--accent-soft"), env: c("--accent"), back: c("--bg") });
      }
      const g = canvas.getContext("2d")!;
      g.clearRect(0, 0, w, h);
      const toX = (s: number) => w / 2 + ((s - pos) / zoom) * w;
      const toY = (v: number) => (levelY(v) / 100) * h;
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
      const curve = (from: number, to: number, level: (s: number) => number, color: string, width: number) => {
        g.strokeStyle = color;
        g.lineWidth = width * dpr;
        g.beginPath();
        const a = Math.max(-5, toX(from));
        const b = Math.min(w + 5, toX(to));
        for (let x = a; x <= b; x += 3 * dpr) g.lineTo(x, toY(level(pos + ((x - w / 2) / w) * zoom)));
        g.lineTo(b, toY(level(pos + ((b - w / 2) / w) * zoom)));
        g.stroke();
      };
      const dot = (x: number, y: number, color: string, diamond: boolean) => {
        g.save();
        g.translate(x, y);
        if (diamond) g.rotate(Math.PI / 4);
        g.beginPath();
        if (diamond) g.rect(-3.8 * dpr, -3.8 * dpr, 7.6 * dpr, 7.6 * dpr);
        else g.arc(0, 0, 5 * dpr, 0, 7);
        g.fillStyle = color;
        g.fill();
        g.lineWidth = 1.5 * dpr;
        g.strokeStyle = colors.back;
        g.stroke();
        g.restore();
      };
      if (slot.envelope.length || editing) curve(0, d.duration, (s) => envelopeAt(slot.envelope, s), colors.env, 2);
      g.fillStyle = colors.line;
      g.fillRect(w / 2 - dpr, 0, 2 * dpr, h);
      if (editing) {
        slot.envelope.forEach((p) => dot(toX(p.t), toY(p.v), colors.env, false));
        bendHandles(slot.envelope).forEach((b) => dot(toX(b.t), toY(b.v), colors.env, true));
      }
      const fv = fadeView();
      if (fv) {
        curve(fv.from, fv.end, (s) => fv.level((s - fv.from) / Math.max(0.01, fv.end - fv.from)), colors.mark, 2.5);
        dot(toX((fv.from + fv.end) / 2), toY(fv.level(0.5)), colors.mark, true);
        dot(toX(fv.end), toY(fv.f.to), colors.mark, false);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const { send, setEnvelope } = useConsole.getState();
  const at = (e: RPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const { pos, zoom } = view.current;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    return { x, y, sec: Math.max(0, pos + (x / r.width - 0.5) * zoom), v: yLevel((y / r.height) * 100), px: (s: number) => ((s - pos) / zoom + 0.5) * r.width, py: (v: number) => (levelY(v) / 100) * r.height };
  };
  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e);
    const near = (s: number, v: number) => Math.hypot(p.px(s) - p.x, p.py(v) - p.y) < 12;
    const fv = fadeView();
    if (fv && near(fv.end, fv.f.to)) drag.current = { kind: "fadeEnd" };
    else if (fv && near((fv.from + fv.end) / 2, fv.level(0.5))) drag.current = { kind: "fadeBend" };
    else if (editing) {
      const env = slot.envelope;
      const index = env.findIndex((q) => near(q.t, q.v));
      const bend = bendHandles(env).find((b) => near(b.t, b.v));
      if (index >= 0) {
        if (last.current?.index === index && Date.now() - last.current.at < 400) {
          last.current = null;
          return setEnvelope(deck, env.filter((_, i) => i !== index));
        }
        last.current = { index, at: Date.now() };
        drag.current = { kind: "point", index };
      } else if (bend) drag.current = { kind: "bend", index: bend.index };
      else {
        const made = addPoint(env, p.sec, p.v);
        setEnvelope(deck, made.points);
        drag.current = { kind: "point", index: made.index };
      }
    } else drag.current = { kind: "move", x: e.clientX, from: view.current.pos, by: 0 };
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === "move") {
      d.by = ((d.x - e.clientX) / e.currentTarget.clientWidth) * view.current.zoom;
      return;
    }
    const p = at(e);
    const cur = useConsole.getState();
    const env = cur.slots[deck]?.envelope ?? [];
    if (d.kind === "point") setEnvelope(deck, movePoint(env, d.index, p.sec, p.v, cur.live.decks[deck].duration));
    else if (d.kind === "bend") setEnvelope(deck, bendStretch(env, d.index, p.v));
    else dragFade(deck, d.kind, p.sec, p.v);
  };

  return (
    <canvas
      ref={ref}
      className="df-dscroll"
      style={{ height, cursor: editing ? "crosshair" : "ew-resize" }}
      title={editing ? t("Click: a new point · drag the points and the small diamonds to bend the volume · double-click a point: remove it") : t("Drag sideways to move the play position · wheel: zoom")}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d?.kind === "move" && Math.abs(d.by) > 0.01) send({ op: "seek", deck, sec: Math.max(0, d.from + d.by) });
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

