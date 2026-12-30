import type { CSSProperties, ReactNode } from "react";

/** The buttons of a controller (same names as `PadButton` in packages/core/gamepad). */
export type PadGlyphButton =
  | "cross"
  | "circle"
  | "square"
  | "triangle"
  | "l1"
  | "r1"
  | "l2"
  | "r2"
  | "share"
  | "options"
  | "l3"
  | "r3"
  | "up"
  | "down"
  | "left"
  | "right"
  | "ps"
  | "touchpad";

const FACE: Partial<Record<PadGlyphButton, string>> = {
  cross: "M8.4 8.4l7.2 7.2M15.6 8.4l-7.2 7.2",
  circle: "M12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8z",
  square: "M8.2 8.2h7.6v7.6H8.2z",
  triangle: "M12 7.2l4.7 8.1H7.3z",
};
/** Whose names and shapes the buttons have. */
export type PadLook = "playstation" | "xbox" | "nintendo";
/** What is written on the buttons of the controllers that have letters, by position. */
export const PAD_LETTERS: Record<Exclude<PadLook, "playstation">, Partial<Record<PadGlyphButton, string>>> = {
  xbox: { cross: "A", circle: "B", square: "X", triangle: "Y", ps: "X", l1: "LB", r1: "RB", l2: "LT", r2: "RT", l3: "LS", r3: "RS" },
  nintendo: { cross: "B", circle: "A", square: "Y", triangle: "X", ps: "H", l1: "L", r1: "R", l2: "ZL", r2: "ZR", l3: "LS", r3: "RS", share: "−", options: "+" },
};
const TURN: Partial<Record<PadGlyphButton, number>> = { up: 0, right: 90, down: 180, left: 270 };

const word = (s: string, size = 9) => (
  <text x={12} y={12} dy="0.36em" textAnchor="middle" fontSize={size} fontWeight={600} fill="currentColor" stroke="none" style={{ fontFamily: "var(--font-ui)" }}>
    {s}
  </text>
);

/**
 * One button of a game controller, drawn as on the pad (✕ ○ □ △, L1, the arrows, Options…) in the line of the suite's
 * icons and in the colour of the text. `layout` "xbox" writes A B X Y, LB, RT; "nintendo" B A Y X, L, ZR.
 */
export function PadGlyph({ button, layout = "playstation", size = 22, title, className, style }: { button: PadGlyphButton; layout?: PadLook; size?: number; title?: string; className?: string; style?: CSSProperties }) {
  const letters = layout === "playstation" ? null : PAD_LETTERS[layout];
  let body: ReactNode;
  if (FACE[button])
    body = (
      <>
        <circle cx={12} cy={12} r={10} />
        {letters ? word(letters[button]!, 11) : <path d={FACE[button]} strokeWidth={1.8} />}
      </>
    );
  else if (TURN[button] !== undefined)
    body = (
      <g transform={`rotate(${TURN[button]} 12 12)`}>
        <path d="M9 2.5h6V9h6.5v6H15v6.5H9V15H2.5V9H9z" />
        <path d="M9 2.5h6V9l-3 3-3-3z" fill="currentColor" />
      </g>
    );
  else if (button === "l3" || button === "r3")
    body = (
      <>
        <circle cx={12} cy={12} r={10} />
        {word(letters?.[button] ?? button.toUpperCase(), 8.5)}
      </>
    );
  else if (button === "ps")
    body = (
      <>
        <circle cx={12} cy={12} r={10} />
        {word(letters?.ps ?? "PS", 8.5)}
      </>
    );
  else if ((button === "options" || button === "share") && layout === "nintendo")
    body = (
      <>
        <circle cx={12} cy={12} r={8} />
        <path d={button === "options" ? "M8.5 12h7M12 8.5v7" : "M8.5 12h7"} />
      </>
    );
  else if (button === "share" && layout === "xbox") body = <path d="M4 5h11v8H4zM9 13v5h11v-8h-5" />;
  else if (button === "options" || button === "share")
    body = (
      <>
        <rect x={6} y={2.5} width={12} height={19} rx={6} />
        <path d={button === "options" ? "M9.7 9h4.6M9.7 12h4.6M9.7 15h4.6" : "M12 8.6v5.2M9.7 10.6L12 8.3l2.3 2.3M9.7 16h4.6"} />
      </>
    );
  else if (button === "touchpad" && letters) body = <rect x={5} y={7} width={14} height={10} rx={5} />;
  else if (button === "touchpad") body = <path d="M4.5 5h15a2 2 0 0 1 2 2.3l-1.4 9.4a2.4 2.4 0 0 1-2.4 2.1H6.3a2.4 2.4 0 0 1-2.4-2.1L2.5 7.3A2 2 0 0 1 4.5 5z" />;
  else {
    const trigger = button === "l2" || button === "r2";
    body = (
      <>
        <path d={trigger ? "M7 3.5h10a4.5 4.5 0 0 1 4.5 4.5v9.5a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3V8A4.5 4.5 0 0 1 7 3.5z" : "M6 6.5h12a3.5 3.5 0 0 1 3.5 3.5v4.5a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3V10A3.5 3.5 0 0 1 6 6.5z"} />
        {word(letters?.[button] ?? button.toUpperCase())}
      </>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} className={className} style={{ flex: "none", ...style }}>
      {title ? <title>{title}</title> : null}
      {body}
    </svg>
  );
}
