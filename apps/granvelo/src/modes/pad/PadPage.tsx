import type { ReactNode } from "react";
import { padButtonName, type PadButton, type PadKind, type TFunc } from "@theatre-suite/core";
import { PAD_SHAPES, PadGlyph, padLayoutOf } from "@theatre-suite/ui";
import { PAD_ACTIONS, padActionHelp, padActionLabel, padPress, type PadAction, type PadMap } from "../../lib/pad";

/**
 * The instructions of the controller: the drawing with what every button does, the explanations, how to make a memory.
 * Props only and no hooks: the panel on the screen, the sheet of paper and the phone show the same page. It follows the
 * buttons chosen in the Settings, never a fixed text.
 */

const W = 1000;
const H = 470;
/** The controller (260 × 168) in the middle of the page. */
const K = 1.75;
const OX = (W - 260 * K) / 2;
const OY = 92;

/** Where each button is on the drawing of the controller, and the side its text goes. */
const SPOT: Partial<Record<PadButton | "left" | "right" | "ls" | "rs", { x: number; y: number }>> = {
  l2: { x: 60, y: 8 },
  l1: { x: 55, y: 22 },
  up: { x: 62, y: 48 },
  left: { x: 44, y: 66 },
  down: { x: 62, y: 84 },
  right: { x: 80, y: 66 },
  share: { x: 85, y: 38 },
  ls: { x: 90, y: 108 },
  l3: { x: 98, y: 100 },
  r2: { x: 200, y: 8 },
  r1: { x: 205, y: 22 },
  options: { x: 175, y: 38 },
  triangle: { x: 198, y: 49 },
  circle: { x: 215, y: 66 },
  square: { x: 181, y: 66 },
  cross: { x: 198, y: 83 },
  rs: { x: 170, y: 108 },
  r3: { x: 162, y: 100 },
};
type Spot = PadButton | "ls" | "rs";
const LEFT: Spot[] = ["share", "l2", "l1", "up", "left", "right", "down", "ls", "l3"];
const RIGHT: Spot[] = ["options", "r2", "r1", "triangle", "circle", "square", "cross", "rs", "r3"];

/** Two buttons that do the two directions of one thing are explained once. */
const PAIRS: Partial<Record<PadAction, PadAction>> = { lightPrev: "lightNext", memoryPrev: "memoryNext", faderUp: "faderDown", faderPrev: "faderNext" };
const SECOND = new Set(Object.values(PAIRS));

export interface PadPageProps {
  t: TFunc;
  map: PadMap;
  kind?: PadKind;
  /** The buttons pressed now (screen only). */
  down?: readonly PadButton[];
}

const howTo = (t: TFunc, a: PadAction): string | null => {
  const p = padPress(a);
  return p === "hold" ? t("hold for 1 second") : p === "short" ? t("hold for half a second") : a === "solo" || a === "group" ? t("while you hold it") : null;
};
const pairTitle = (t: TFunc, a: PadAction): string =>
  a === "lightPrev" ? t("Light before / next") : a === "memoryPrev" ? t("Memory before / next") : a === "faderUp" ? t("Moves the fader up / down") : a === "faderPrev" ? t("Fader before / next") : padActionLabel(t, a);

export function PadPage({ t, map, kind = "playstation", down = [] }: PadPageProps) {
  const layout = padLayoutOf(kind);
  const by = (b: PadButton) => PAD_ACTIONS.find((a) => map[a] === b) ?? null;
  const accent = "var(--pg-accent)";
  const text = (s: Spot): { title: string; sub: string | null } | null => {
    if (s === "ls") return { title: t("Colour"), sub: t("left stick: point it at the colour") };
    if (s === "rs") return { title: t("Moves the head"), sub: t("right stick: the spot, seen from above") };
    const a = by(s);
    return a && { title: padActionLabel(t, a), sub: howTo(t, a) };
  };
  const column = (list: Spot[], side: "l" | "r"): ReactNode => {
    const rows = list.filter((s) => text(s));
    const gap = Math.min(56, (H - 20) / Math.max(1, rows.length));
    const top = (H - gap * (rows.length - 1)) / 2;
    return rows.map((s, i) => {
      const y = top + i * gap;
      const p = SPOT[s]!;
      const px = OX + p.x * K;
      const py = OY + p.y * K;
      const x = side === "l" ? 236 : W - 236;
      const { title, sub } = text(s)!;
      const on = s !== "ls" && s !== "rs" && down.includes(s);
      const elbow = side === "l" ? x + 34 : x - 34;
      return (
        <g key={s}>
          <path d={`M${x} ${y}H${elbow}L${px} ${py}`} fill="none" stroke={accent} strokeWidth={on ? 2.6 : 1.1} opacity={on ? 1 : 0.55} />
          <circle cx={px} cy={py} r={on ? 5 : 3} fill={accent} />
          <text x={side === "l" ? x - 8 : x + 8} y={sub ? y - 1 : y + 5} textAnchor={side === "l" ? "end" : "start"} fontSize={16} fontWeight={650} fill={on ? accent : "currentColor"}>
            {title}
          </text>
          {sub ? (
            <text x={side === "l" ? x - 8 : x + 8} y={y + 15} textAnchor={side === "l" ? "end" : "start"} fontSize={12} fill="currentColor" opacity={0.7}>
              {sub}
            </text>
          ) : null}
        </g>
      );
    });
  };
  const btn = (b: PadButton) => (down.includes(b) ? { fill: accent, stroke: accent } : by(b) ? { fill: "var(--pg-accent-soft, transparent)", stroke: "currentColor" } : { fill: "none", stroke: "currentColor", opacity: 0.45 });
  const line = { stroke: "currentColor", strokeWidth: 1.2 };
  const listed = PAD_ACTIONS.filter((a) => (!SECOND.has(a) || !Object.entries(PAIRS).some(([x, y]) => y === a && map[x as PadAction])) && map[a]);
  const name = (a: PadAction) => (map[a] ? padButtonName(map[a]!, kind) : "–");
  return (
    <div className="pg">
      <div className="pg-draw">
      <svg className="pg-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("The controller, with what each button does")} fontFamily="var(--font-ui), sans-serif">
        <g transform={`translate(${OX} ${OY}) scale(${K})`} strokeLinecap="round" strokeLinejoin="round">
          <path {...line} {...btn("l2")} d="M52 13C54 5 60 2 68 2S80 5 81 13Z" />
          <path {...line} {...btn("r2")} d="M208 13C206 5 200 2 192 2S180 5 179 13Z" />
          <path {...line} {...btn("l1")} d="M46 28C48 19 54 16 62 16H78C82 16 84 18 84 22Z" />
          <path {...line} {...btn("r1")} d="M214 28C212 19 206 16 198 16H182C178 16 176 18 176 22Z" />
          <path d={PAD_SHAPES.body} fill="none" stroke="currentColor" strokeWidth={1.5} />
          <rect {...line} {...btn("touchpad")} x={94} y={29} width={72} height={38} rx={6} />
          <rect {...line} {...btn("share")} x={82} y={32} width={6} height={13} rx={3} />
          <rect {...line} {...btn("options")} x={172} y={32} width={6} height={13} rx={3} />
          {PAD_SHAPES.arrows.map(({ b, turn }) => (
            <path key={b} {...line} {...btn(b)} transform={`translate(62 66) rotate(${turn})`} d={PAD_SHAPES.arrow} />
          ))}
          {PAD_SHAPES.face.map(({ b, x, y, d, letter }) => (
            <g key={b} transform={`translate(${x} ${y})`}>
              <circle r={8.2} {...line} {...btn(b)} />
              {layout === "xbox" ? (
                <text dy="0.36em" textAnchor="middle" fontSize={8.5} fontWeight={600} fill="currentColor">
                  {letter}
                </text>
              ) : (
                <path d={d} fill="none" stroke="currentColor" strokeWidth={1.3} />
              )}
            </g>
          ))}
          {(["l3", "r3"] as const).map((b) => (
            <g key={b}>
              <circle cx={b === "l3" ? 98 : 162} cy={100} r={16.5} fill="none" stroke="currentColor" strokeWidth={0.8} opacity={0.5} />
              <circle cx={b === "l3" ? 98 : 162} cy={100} r={11.5} {...line} {...btn(b)} />
            </g>
          ))}
        </g>
        {column(LEFT, "l")}
        {column(RIGHT, "r")}
      </svg>
      </div>
      <h3>{t("Making a memory")}</h3>
      <ol>
        <li>{t("Choose the light with {a} and {b}: hold {c} to see which one it is.", { a: name("lightPrev"), b: name("lightNext"), c: name("solo") })}</li>
        <li>{t("Choose the fader with {a} and {b}, move it with {c} and {d}. The left stick gives the colour, the right one moves the head.", { a: name("faderPrev"), b: name("faderNext"), c: name("faderUp"), d: name("faderDown") })}</li>
        <li>{t("Hold {a}: the lights blink twice, the memory is saved.", { a: name("save") })}</li>
        <li>{t("{a} goes to the next memory; after the last one it starts a new one with the same lights.", { a: name("memoryNext") })}</li>
      </ol>
      <h3>{t("What each button does")}</h3>
      <ul className="pg-list">
        <li>
          <span className="pg-keys">
            <StickIcon />
          </span>
          <span>
            <b>{t("Right stick · moves the head")}</b>
            <span className="pg-help">{t("As if you looked at the stage from above: right is the right of the stage, down is towards the audience. It moves the current light, or all the heads selected. A head tied to a point is untied.")}</span>
          </span>
        </li>
        <li>
          <span className="pg-keys">
            <StickIcon />
          </span>
          <span>
            <b>{t("Left stick · colour")}</b>
            <span className="pg-help">{t("Like a colour wheel: up is red, then around through yellow, green, blue. Near the centre the colour is paler. Let it go and the colour stays.")}</span>
          </span>
        </li>
        {listed.map((a) => {
          const second = PAIRS[a] && map[PAIRS[a]!] ? PAIRS[a]! : null;
          const how = howTo(t, a);
          return (
            <li key={a}>
              <span className="pg-keys">
                <PadGlyph button={map[a]!} layout={layout} size={26} />
                {second ? <PadGlyph button={map[second]!} layout={layout} size={26} /> : null}
              </span>
              <span>
                <b>
                  {second ? pairTitle(t, a) : padActionLabel(t, a)}
                  {how ? ` · ${how}` : ""}
                </b>
                <span className="pg-help">{padActionHelp(t, a)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const StickIcon = () => (
  <svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden>
    <circle cx={12} cy={12} r={10} />
    <circle cx={12} cy={12} r={5} />
    <path d="M12 4.2v1.6M12 18.2v1.6M4.2 12h1.6M18.2 12h1.6" strokeLinecap="round" />
  </svg>
);

/** On paper: one A4 landscape. */
export function PadSheet(p: PadPageProps) {
  return (
    <div className="gv-sheet gv-sheet--pad">
      <h2>{p.t("Granvelo · controller")}</h2>
      <PadPage {...p} />
    </div>
  );
}
