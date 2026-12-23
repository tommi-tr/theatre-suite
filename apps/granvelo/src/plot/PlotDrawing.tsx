import { memo, type CSSProperties } from "react";
import type { TFunc } from "@theatre-suite/core";
import type { Id } from "../model/types";
import { PlotGlyphMark } from "./glyphs";
import { SIZE, SYMBOL, type PlotLayout, type PlotLight, type PlotRow } from "./layout";

/**
 * Draws a `PlotLayout` as SVG elements. Props only and colours as `--gp-…` variables: the same markup is Granvelo's on the
 * screen (dark or light), ink on paper when printed, and what the phone receives.
 */

const UI: CSSProperties = { fontFamily: "var(--font-ui)" };
const MONO: CSSProperties = { fontFamily: "var(--font-mono)" };
const K = SYMBOL / 24;

export interface PlotDrawingProps {
  t: TFunc;
  plot: PlotLayout;
  /** Marks what colour each light is or makes. */
  colours?: boolean;
  /** Where every light points; `aimed` = only of these. */
  aim?: boolean;
  aimed?: readonly Id[];
  selected?: readonly Id[];
  /** Lights with an address problem. */
  problems?: ReadonlySet<Id>;
  /** The colour each light is making now (null = off). */
  live?: ReadonlyMap<Id, string | null>;
}

export function PlotDrawing({ t, plot, colours, aim, aimed, selected, problems, live }: PlotDrawingProps) {
  const { stage: s } = plot;
  const mid = (s.back + s.front) / 2;
  const small = { fontSize: 9.5, fill: "var(--gp-ink-3)", letterSpacing: 1.1, style: UI, fontWeight: 500 } as const;
  const wall = 34;
  return (
    <g>
      {/* The stage: floor, back wall, open wings at the sides, the front edge with the proscenium, the centre line. */}
      <rect x={s.x0} y={s.back} width={s.x1 - s.x0} height={s.front - s.back} fill="var(--gp-floor)" />
      {plot.pieces.map((p) => (
        <polygon key={p.id} points={p.points} fill="var(--gp-piece)" stroke="var(--gp-piece)" strokeWidth={2} strokeLinejoin="round" />
      ))}
      <path d={`M0 ${s.back}V${s.front}`} stroke="var(--gp-line)" strokeWidth={1} strokeDasharray="14 4 2 4" fill="none" />
      <path d={`M${s.x0} ${s.back}V${s.front}M${s.x1} ${s.back}V${s.front}`} stroke="var(--gp-line-2)" strokeWidth={1} strokeDasharray="5 4" fill="none" />
      <path d={`M${s.x0} ${s.back}H${s.x1}M${s.x0} ${s.front}H${s.x1}`} stroke="var(--gp-line-2)" strokeWidth={1.25} fill="none" />
      <path d={`M${s.x0 - wall} ${s.front}H${s.x0}M${s.x1} ${s.front}H${s.x1 + wall}`} stroke="var(--gp-ink-2)" strokeWidth={3.5} fill="none" />
      <text x={0} y={plot.backY} textAnchor="middle" {...small}>
        {t("Back of the stage").toUpperCase()}
      </text>
      <text x={0} y={plot.audienceY} textAnchor="middle" {...small}>
        {t("Audience").toUpperCase()}
      </text>
      {[-1, 1].map((k) => {
        const x = k < 0 ? s.x0 - 12 : s.x1 + 12;
        const y = plot.lights.some((l) => l.box.x0 < x + 6 && l.box.x1 > x - 6 && l.box.y0 < mid + 34 && l.box.y1 > mid - 34) ? null : mid;
        return y === null || plot.rows.some((r) => r.bar && Math.abs(r.y - y) < 40 && (k < 0 ? r.x0 < x : r.x1 > x)) ? null : (
          <text key={k} transform={`translate(${x} ${y}) rotate(${k < 0 ? -90 : 90})`} textAnchor="middle" {...small}>
            {t("Wings").toUpperCase()}
          </text>
        );
      })}
      {plot.cut !== null ? (
        <path d={`M${s.x0} ${plot.cut}H-9l4-5 9 10 4-5H${s.x1}`} stroke="var(--gp-line)" strokeWidth={1} fill="none" strokeLinejoin="round" />
      ) : null}

      {plot.poles.map((p) => (
        <path key={`${p.x} ${p.y0}`} d={`M${p.x} ${p.y0}V${p.y1}`} stroke="var(--gp-line-2)" strokeWidth={1.2} />
      ))}
      {plot.rows.map((r) => (
        <Bar key={r.id} r={r} />
      ))}

      {plot.lights.map((l) =>
        l.aim && (aim || aimed?.includes(l.id)) ? (
          <g key={l.id} stroke={selected?.includes(l.id) ? "var(--gp-accent)" : "var(--gp-ink-3)"} fill="none" strokeWidth={1} opacity={l.unused ? 0.4 : 0.8} pointerEvents="none">
            <path d={`M${l.x} ${l.y}L${l.aim.x} ${l.aim.y}`} strokeDasharray="2 4" strokeLinecap="round" />
            <circle cx={l.aim.x} cy={l.aim.y} r={2.5} fill="var(--gp-floor)" />
          </g>
        ) : null,
      )}
      {plot.lights.map((l) => (
        <Light key={l.id} l={l} colours={!!colours} selected={!!selected?.includes(l.id)} problem={!!problems?.has(l.id)} onStage={l.x > s.x0 && l.x < s.x1 && l.y > s.back && l.y < s.front} live={live?.get(l.id) ?? null} />
      ))}
    </g>
  );
}

/** A bar: two fine lines with their end caps, its name and measures. Lights of the house with no bar only get the words. */
const Bar = memo(function Bar({ r }: { r: PlotRow }) {
  const side = r.label.anchor === "end";
  return (
    <g>
      {r.bar ? (
        <path d={`M${r.x0} ${r.y - 2.5}H${r.x1}V${r.y + 2.5}H${r.x0}z`} fill="var(--gp-floor)" stroke="var(--gp-bar)" strokeWidth={1.2} />
      ) : r.x1 > r.x0 ? (
        <path d={`M${r.x0} ${r.y}H${r.x1}`} stroke="var(--gp-line-2)" strokeWidth={1} strokeDasharray="1 5" strokeLinecap="round" />
      ) : null}
      {side ? (
        <>
          <text x={r.label.x} y={r.label.y - 7} textAnchor="end" fontSize={SIZE.bar} fontWeight={600} fill="var(--gp-ink)" style={UI}>
            {r.name}
          </text>
          {r.detail.map((d, i) => (
            <text key={i} x={r.label.x} y={r.label.y + 7 + i * 13} textAnchor="end" fontSize={SIZE.detail} fill="var(--gp-ink-3)" style={UI}>
              {d}
            </text>
          ))}
        </>
      ) : (
        <text x={r.label.x} y={r.label.y} fontSize={SIZE.bar} fontWeight={600} fill="var(--gp-ink)" style={UI}>
          {r.name}
          <tspan dx={8} fontSize={SIZE.detail} fontWeight={400} fill="var(--gp-ink-3)">
            {r.detail.join(" · ")}
          </tspan>
        </text>
      )}
    </g>
  );
});

/** The words stay readable over a line: a thin edge in the colour of what is behind them. */
const HALO = { paintOrder: "stroke", strokeWidth: 3, strokeLinejoin: "round" } as const;

const Light = memo(function Light({ l, colours, selected, problem, onStage, live }: { l: PlotLight; colours: boolean; selected: boolean; problem: boolean; onStage: boolean; live: string | null }) {
  const ink = selected ? "var(--gp-accent)" : "var(--gp-ink)";
  const below = SYMBOL / 2 + 4;
  const halo = { ...HALO, stroke: selected ? "none" : onStage ? "var(--gp-floor)" : "var(--gp-paper)" };
  const { box: b } = l;
  const mark = l.x + String(l.number).length * SIZE.number * 0.31 + 6;
  return (
    <g data-light={l.id} className="gp-light" opacity={l.unused ? 0.5 : undefined}>
      <rect className="gp-hit" x={b.x0 - 3} y={b.y0 - 2} width={b.x1 - b.x0 + 6} height={b.y1 - b.y0 + 6} rx={7} fill={selected ? "var(--gp-accent-soft)" : "transparent"} stroke={selected ? "var(--gp-accent)" : "none"} strokeWidth={1.25} />
      {l.from ? (
        <g stroke="var(--gp-ink-3)" fill="var(--gp-ink-3)" strokeWidth={1}>
          {l.stand === "bar" ? <path d={`M${l.from.x} ${l.y - 6}V${l.y + 6}`} fill="none" /> : <path d={`M${l.x} ${l.y}L${l.from.x} ${l.from.y}`} fill="none" />}
          {l.stand === "bar" ? null : <circle cx={l.from.x} cy={l.from.y} r={2} stroke="none" />}
        </g>
      ) : null}
      <g transform={`translate(${l.x} ${l.y}) rotate(${l.rotate}) scale(${K}) translate(-12 -12)`}>
        <PlotGlyphMark glyph={l.glyph} lens={live} unused={l.unused} stroke={ink} />
      </g>
      {l.stand === "floor" ? <path d={`M${l.x - 5} ${l.y + SYMBOL / 2 + 1}h10`} stroke="var(--gp-ink-3)" strokeWidth={2} strokeLinecap="round" /> : null}
      <text x={l.x} y={l.y - below} textAnchor="middle" fontSize={SIZE.number} fontWeight={600} fill={ink} style={UI} {...halo}>
        {l.number}
      </text>
      {colours && l.tint ? <Tint x={mark} y={l.y - below - 4.6} tint={live ?? l.tint} /> : null}
      {l.address ? (
        <text x={l.x} y={l.y + below + SIZE.address - 1} textAnchor="middle" fontSize={SIZE.address} fontWeight={problem ? 600 : 400} fill={problem ? "var(--gp-warn)" : "var(--gp-ink-2)"} style={MONO} {...halo}>
          {l.address}
        </text>
      ) : null}
      {l.name.map((line, i) => (
        <text key={i} x={l.x} y={l.y + below + (l.address ? SIZE.address + 1 : 0) + (i + 1) * (SIZE.name + 1.5) - 2} textAnchor="middle" fontSize={SIZE.name} fill="var(--gp-ink-2)" style={UI} {...halo}>
          {line}
        </text>
      ))}
    </g>
  );
});

/** The small colour mark next to the number: one colour, or three thirds for a light that changes colour. */
export function Tint({ x, y, tint, r = 3 }: { x: number; y: number; tint: string; r?: number }) {
  if (tint !== "mix") return <circle cx={x} cy={y} r={r} fill={tint} stroke="var(--gp-line-2)" strokeWidth={0.75} />;
  const p = (a: number) => `${(x + r * Math.cos(a)).toFixed(2)} ${(y + r * Math.sin(a)).toFixed(2)}`;
  const third = (Math.PI * 2) / 3;
  return (
    <>
      {["#F2484B", "#3DD66A", "#3D7BFF"].map((c, i) => (
        <path key={c} d={`M${x} ${y}L${p(i * third - Math.PI / 2)}A${r} ${r} 0 0 1 ${p((i + 1) * third - Math.PI / 2)}z`} fill={c} />
      ))}
    </>
  );
}
