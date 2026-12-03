import type { TFunc } from "@theatre-suite/core";
import { SymbolGlyph } from "../common/symbolGlyph";
import { RIG_W, type RigData, type RigLight } from "./rigData";

/**
 * The plot by truss on white paper, in the style of the hand-drawn plot of La Piccola Ribalta: a black tag for every truss,
 * the double line of the bar, the lights along it with their number and DMX channels, the stage in a dashed outline and
 * the house below it. Props only, so the same markup goes to the preview, the printer and the phone.
 */

const INK = "#111";
const SW = 1.5;
const MONO = '"Courier New", Courier, ui-monospace, monospace';
const DOTS = (r: number) => [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r])];

/** Top and bottom of the drawing of a light (for the words above and below). */
const EXTENT: Record<RigLight["glyph"], [number, number]> = {
  fresnel: [-25, 28],
  profile: [-22, 24],
  par: [-22, 22],
  parBig: [-30, 30],
  head: [-4, 26],
  headSpot: [-4, 26],
  bar: [-9, 9],
  other: [-19, 19],
};

function Glyph({ l, house }: { l: RigLight; house: boolean }) {
  const fy = house ? -1 : 1;
  const common = { fill: "#fff", stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const };
  const num = (x: number, y: number, size = 12) => (
    <text x={x} y={y + size * 0.36} textAnchor="middle" fontSize={size} fontWeight={700} fill={INK} fontFamily={MONO}>
      {l.number}
    </text>
  );
  switch (l.glyph) {
    case "fresnel":
      return (
        <>
          <g transform={`scale(1 ${fy})`}>
            <polygon points="-9,9 -5,9 -9,28 -14,28" {...common} />
            <polygon points="5,9 9,9 14,28 9,28" {...common} />
            <rect x={-6} y={-25} width={12} height={6} rx={1} {...common} />
            <rect x={-13} y={-19} width={26} height={28} rx={1.5} {...common} />
          </g>
          {num(0, -5 * fy)}
        </>
      );
    case "profile": {
      const c = { x: -3 * Math.cos(Math.PI / 5.14) * l.lean, y: -3 * Math.sin(Math.PI / 5.14) * fy };
      return (
        <>
          <g transform={`scale(${l.lean} ${fy}) rotate(35)`}>
            <line x1={-6} y1={11} x2={-6} y2={20} stroke={INK} strokeWidth={SW * 1.6} strokeLinecap="round" />
            <polygon points="10,-7 27,-11 27,11 10,7" {...common} />
            <rect x={-16} y={-11} width={26} height={22} rx={2} {...common} />
          </g>
          {num(c.x, c.y, 11.5)}
        </>
      );
    }
    case "par":
    case "parBig": {
      const big = l.glyph === "parBig";
      return (
        <>
          <circle r={big ? 30 : 22} {...common} />
          {big ? <circle r={25} fill="none" stroke={INK} strokeWidth={SW} /> : null}
          {DOTS(big ? 12 : 9).map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={big ? 4.4 : 3.3} fill={INK} />
          ))}
        </>
      );
    }
    case "head":
    case "headSpot":
      return (
        <g transform={`scale(1 ${fy})`}>
          <rect x={-15} y={-4} width={30} height={7} rx={1} {...common} />
          <path d="M-12 3V17M12 3V17" fill="none" stroke={INK} strokeWidth={SW * 1.4} strokeLinecap="round" />
          <circle cy={15} r={10.5} {...common} />
          {l.glyph === "headSpot" ? <circle cy={15} r={3.6} fill={INK} /> : <circle cy={15} r={6} fill="none" stroke={INK} strokeWidth={1} />}
        </g>
      );
    case "bar":
      return (
        <>
          <rect x={-95} y={-9} width={190} height={18} rx={1} {...common} />
          <text y={3.2} textAnchor="middle" fontSize={8.5} fontWeight={700} letterSpacing={2.4} fill={INK} fontFamily={MONO}>
            {l.label.toUpperCase()}
          </text>
        </>
      );
    default:
      return (
        <>
          <rect x={-19} y={-19} width={38} height={38} rx={4} {...common} />
          <g transform="translate(-14.4 -14.4) scale(1.2)">
            <SymbolGlyph kind={l.symbol} />
          </g>
        </>
      );
  }
}

/** The plot by truss: one A4 landscape sheet. */
export function RigSheet({ t, title, rig, hit }: { t: TFunc; title: string; rig: RigData; hit?: readonly string[] }) {
  return (
    <section className="gv-sheet gv-sheet--plan gv-sheet--rig" aria-label={t("Plot by truss")}>
      <header className="gv-sheet__head">
        <h1>{title}</h1>
      </header>
      <div className="gv-sheet__body">
        <svg className="gv-sheet__plan" viewBox={`0 0 ${RIG_W} ${rig.height}`} preserveAspectRatio="xMidYMin meet" role="img" aria-label={t("Plot by truss")}>
          {rig.stage ? <rect x={132} y={rig.stage.top} width={RIG_W - 132 - 18} height={rig.stage.bottom - rig.stage.top} fill="none" stroke="#555" strokeWidth={0.8} strokeDasharray="4 3" /> : null}
          {rig.rows.map((r) => (
            <g key={r.key}>
              {r.bar ? (
                <path d={`M112 ${r.y - 2.6}H${RIG_W - 6}M112 ${r.y + 2.6}H${RIG_W - 6}`} stroke={INK} strokeWidth={1.4} fill="none" />
              ) : (
                <path d={`M112 ${r.y}H${RIG_W - 6}`} stroke="#9a9a9a" strokeWidth={0.8} strokeDasharray="1.5 4" fill="none" />
              )}
              <rect x={14} y={r.y - 21} width={98} height={42} rx={3} fill={INK} />
              {r.tagSmall ? (
                <>
                  <text x={63} y={r.y - 5} textAnchor="middle" fontSize={r.tagSmall.length > 11 ? 6.5 : 8} fontWeight={700} fill="#fff" fontFamily={MONO}>
                    {r.tagSmall}
                  </text>
                  <text x={63} y={r.y + 13} textAnchor="middle" fontSize={r.tagBig.length > 6 ? 10 : 15} fontWeight={700} fill="#fff" fontFamily={MONO}>
                    {r.tagBig}
                  </text>
                </>
              ) : (
                <text x={63} y={r.y + 4} textAnchor="middle" fontSize={r.tagBig.length > 9 ? 8.5 : 11} fontWeight={700} fill="#fff" fontFamily={MONO}>
                  {r.tagBig}
                </text>
              )}
              {r.lights.map((l) => {
                const [top, bottom] = EXTENT[l.glyph];
                const up = r.house && l.glyph !== "bar" ? -bottom : top;
                const down = r.house && l.glyph !== "bar" ? -top : bottom;
                return (
                  <g key={l.id} data-light={l.id} transform={`translate(${l.x} ${r.y})`} opacity={l.unused ? 0.4 : 1}>
                    <rect x={-l.width / 2 + 4} y={up - 22} width={l.width - 8} height={down - up + 42} fill="transparent" />
                    {hit?.includes(l.id) ? <rect className="gv-sheet__hit" x={-l.width / 2 + 4} y={up - 22} width={l.width - 8} height={down - up + 42} rx={8} /> : null}
                    <Glyph l={l} house={r.house} />
                    {l.label && l.glyph !== "bar" ? (
                      <text y={up - 7} textAnchor="middle" fontSize={8.5} fontWeight={700} letterSpacing={0.4} fill={INK} fontFamily={MONO}>
                        {l.label.toUpperCase()}
                      </text>
                    ) : null}
                    {l.channels ? (
                      <text y={down + 14} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={INK} fontFamily={MONO}>
                        {l.channels}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
