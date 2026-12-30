import type { ReactNode } from "react";
import { hueRgb } from "../../model/looks";
import { padButtonName, type PadButton, type PadKind, type TFunc } from "@theatre-suite/core";
import { PAD_LETTERS, PAD_SHAPES, PadGlyph, padLayoutOf, padPlaces, type PadLook } from "@theatre-suite/ui";
import { COLOUR_EDGE, PAD_ACTIONS, padActionHelp, padActionLabel, padPress, type PadAction, type PadMap, stickColour } from "../../lib/pad";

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
type Spot = PadButton | "ls" | "rs";
const SPOT: Partial<Record<Spot, { x: number; y: number }>> = {
  l2: { x: 60, y: 8 },
  l1: { x: 55, y: 22 },
  share: { x: 85, y: 38 },
  touchpad: { x: 152, y: 40 },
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
/** The arrows and the left stick change place with the kind of controller. */
function spotsOf(look: PadLook): typeof SPOT {
  const { arrows: a, leftStick: s, touchpad: p } = padPlaces(look);
  return {
    ...SPOT,
    up: { x: a.x, y: a.y - 18 },
    left: { x: a.x - 18, y: a.y },
    down: { x: a.x, y: a.y + 18 },
    right: { x: a.x + 18, y: a.y },
    ls: { x: s.x - 8, y: s.y + 8 },
    l3: s,
    ...(look === "playstation" ? {} : { touchpad: { x: p.x + p.width / 2, y: p.y + p.height / 2 } }),
  };
}
const TOP_LEFT: Spot[] = ["share", "l2", "l1"];
const ARROWS: Spot[] = ["up", "left", "right", "down"];
const LEFT_STICK: Spot[] = ["ls", "l3"];
const RIGHT: Spot[] = ["touchpad", "options", "r2", "r1", "triangle", "circle", "square", "cross", "rs", "r3"];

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
  const spots = spotsOf(layout);
  const at = padPlaces(layout);
  const letters = layout === "playstation" ? null : PAD_LETTERS[layout];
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
      const p = spots[s]!;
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
          <rect {...line} {...btn("touchpad")} {...at.touchpad} />
          <rect {...line} {...btn("share")} x={82} y={32} width={6} height={13} rx={3} />
          <rect {...line} {...btn("options")} x={172} y={32} width={6} height={13} rx={3} />
          {PAD_SHAPES.arrows.map(({ b, turn }) => (
            <path key={b} {...line} {...btn(b)} transform={`translate(${at.arrows.x} ${at.arrows.y}) rotate(${turn})`} d={PAD_SHAPES.arrow} />
          ))}
          {PAD_SHAPES.face.map(({ b, x, y, d }) => (
            <g key={b} transform={`translate(${x} ${y})`}>
              <circle r={8.2} {...line} {...btn(b)} />
              {letters ? (
                <text dy="0.36em" textAnchor="middle" fontSize={8.5} fontWeight={600} fill="currentColor">
                  {letters[b]}
                </text>
              ) : (
                <path d={d} fill="none" stroke="currentColor" strokeWidth={1.3} />
              )}
            </g>
          ))}
          {(["l3", "r3"] as const).map((b) => {
            const c = b === "l3" ? at.leftStick : { x: 162, y: 100 };
            return (
              <g key={b}>
                <circle cx={c.x} cy={c.y} r={16.5} fill="none" stroke="currentColor" strokeWidth={0.8} opacity={0.5} />
                <circle cx={c.x} cy={c.y} r={11.5} {...line} {...btn(b)} />
              </g>
            );
          })}
        </g>
        {column([...TOP_LEFT, ...(layout === "playstation" ? [...ARROWS, ...LEFT_STICK] : [...LEFT_STICK, ...ARROWS])], "l")}
        {column(RIGHT, "r")}
      </svg>
      </div>
      <div className="pg-how">
      <div>
      <h3>{t("Making a memory")}</h3>
      <ol>
        <li>{t("Choose the light with {a} and {b}: hold {c} to see which one it is.", { a: name("lightPrev"), b: name("lightNext"), c: name("solo") })}</li>
        <li>{t("Choose the fader with {a} and {b}, move it with {c} and {d}. The left stick gives the colour, the right one moves the head.", { a: name("faderPrev"), b: name("faderNext"), c: name("faderUp"), d: name("faderDown") })}</li>
        <li>{t("Hold {a}: the lights blink twice, the memory is saved.", { a: name("save") })}</li>
        <li>{t("{a} goes to the next memory; after the last one it starts a new one with the same lights.", { a: name("memoryNext") })}</li>
      </ol>
      <h3>{t("During the show")}</h3>
      <ol>
        <li>{t("{a} is GO: the memory marked READY starts, with its times. The next one of the sequence becomes ready by itself.", { a: name("go") })}</li>
        <li>{t("To play another one, make it ready first with {a} and {b} (or click it in the strip), then GO.", { a: name("memoryPrev"), b: name("memoryNext") })}</li>
      </ol>
      </div>
      <ColourWheel t={t} />
      </div>
      <h3>{t("What each button does")}</h3>
      <ul className="pg-list">
        <li>
          <span className="pg-keys">
            <StickIcon />
          </span>
          <span>
            <b>{t("Right stick · moves the head")}</b>
            <span className="pg-help">{t("As if you looked at the stage from above: right is the right of the stage, down is towards the audience. It moves the current light, or all the heads selected. A head tied to a point is untied. Pan fine and Tilt fine run fast meanwhile: they are the decimals of Pan and Tilt.")}</span>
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

/** What the left stick gives in each direction: the same sums as the controller, so the page cannot be wrong. */
function ColourWheel({ t }: { t: TFunc }) {
  const R = 70;
  const at = (turn: number, r: number) => `${(Math.sin(turn * Math.PI * 2) * r).toFixed(2)} ${(-Math.cos(turn * Math.PI * 2) * r).toFixed(2)}`;
  const N = 48;
  const RINGS = 7;
  const edge = COLOUR_EDGE * R;
  const cells = Array.from({ length: RINGS }, (_, k) => {
    const a = edge + ((R - edge) * k) / RINGS;
    const b = edge + ((R - edge) * (k + 1)) / RINGS;
    return Array.from({ length: N }, (_, i) => {
      const [from, to, mid] = [(i - 0.5) / N, (i + 0.52) / N, i / N];
      const d = (a + b) / 2 / R;
      const c = stickColour(Math.sin(mid * Math.PI * 2) * d, -Math.cos(mid * Math.PI * 2) * d)!;
      const { r, g, b: blue } = hueRgb(c.hue, c.sat);
      return <path key={`${k}-${i}`} d={`M${at(from, a)}L${at(from, b)}A${b} ${b} 0 0 1 ${at(to, b)}L${at(to, a)}Z`} fill={`rgb(${r},${g},${blue})`} stroke={`rgb(${r},${g},${blue})`} strokeWidth={0.5} />;
    });
  });
  const names = [t("Red"), t("Yellow"), t("Green"), t("Cyan"), t("Blue"), t("Magenta")];
  return (
    <figure className="pg-wheel">
      <h3>{t("The colours of the left stick")}</h3>
      <svg viewBox="-125 -92 250 184" role="img" aria-label={t("The colours of the left stick")} fontFamily="var(--font-ui), sans-serif">
        {cells}
        <circle r={edge} fill="none" stroke="currentColor" strokeWidth={1} opacity={0.6} />
        {names.map((n, i) => {
          const [x, y] = at(i / 6, R + 8).split(" ").map(Number);
          return (
            <text key={n} x={x} y={y + (i === 0 ? 0 : i === 3 ? 9 : 4)} textAnchor={i % 3 === 0 ? "middle" : i < 3 ? "start" : "end"} fontSize={12} fontWeight={600} fill="currentColor">
              {n}
            </text>
          );
        })}
      </svg>
      <figcaption>{t("Tilt the stick towards the colour: all the way for a full colour, less for a paler one. In the middle nothing changes.")}</figcaption>
    </figure>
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
