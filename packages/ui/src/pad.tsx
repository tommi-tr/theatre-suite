import { useEffect, useRef, type ReactNode } from "react";
import { PAD_HOLD_MS, padButtonName, pads, usePadState, type PadButton, type PadKind, type PadMonitor } from "@theatre-suite/core";
import { Icon } from "./icons";
import { PAD_LETTERS, PadGlyph, type PadLook } from "./padGlyph";

/**
 * The game controller in the interface, shared by the apps that take commands from it (Granvelo, Cue). What the buttons
 * do is the app's (`padCommands` in packages/core); here is only how it is shown. Texts come from the app.
 */

export const padLayoutOf = (kind: PadKind | undefined): PadLook => (kind === "xbox" || kind === "nintendo" ? kind : "playstation");

/** While the button of a command that asks to be held is down: which one, and how much is left. */
export function PadHoldBar({ button, kind, holdMs = PAD_HOLD_MS, children }: { button: PadButton; kind?: PadKind; holdMs?: number; children: ReactNode }) {
  return (
    <div className="ts-padhold" role="status">
      <PadGlyph button={button} layout={padLayoutOf(kind)} size={20} title={padButtonName(button, kind)} />
      <span>{children}</span>
      <span className="ts-padhold__bar" key={button} style={{ animationDuration: `${holdMs}ms` }} />
    </div>
  );
}

/** In a bottom bar: is the controller there (`ok`), missing (`off`, amber) or held back (`idle`)? `compact` = only the icon. */
export function PadChip({ state, text, title, compact, disabled, onClick }: { state: "ok" | "off" | "idle"; text: string; title: string; compact?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className="ts-padchip" data-state={state} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={compact ? `${text}. ${title}` : title} aria-label={compact ? text : undefined}>
      <Icon name="gamepad" size={compact ? 17 : 15} />
      {compact ? null : <span className="ts-padchip__text">{text}</span>}
    </button>
  );
}

const BODY = "M84 24H176C190 24 202 26 212 32C226 40 236 74 244 112C250 142 244 160 230 162C218 164 210 152 200 134C194 124 188 120 178 120H82C72 120 66 124 60 134C50 152 42 164 30 162C16 160 10 142 16 112C24 74 34 40 48 32C58 26 70 24 84 24Z";
const FACE: { b: PadButton; x: number; y: number; d?: string }[] = [
  { b: "triangle", x: 198, y: 49, d: "M0 -3.6L3.6 2.6H-3.6Z" },
  { b: "square", x: 181, y: 66, d: "M-3 -3H3V3H-3Z" },
  { b: "circle", x: 215, y: 66, d: "M0 -3.5A3.5 3.5 0 1 0 0 3.5A3.5 3.5 0 1 0 0 -3.5Z" },
  { b: "cross", x: 198, y: 83, d: "M-3 -3L3 3M3 -3L-3 3" },
];
const ARROWS: { b: PadButton; turn: number }[] = [
  { b: "up", turn: 0 },
  { b: "right", turn: 90 },
  { b: "down", turn: 180 },
  { b: "left", turn: 270 },
];
const STICK_TRAVEL = 6;

/** On Xbox and Nintendo controllers the left stick is above the arrows, and there is a small button instead of the touchpad. */
export const padPlaces = (look: PadLook) => {
  const swapped = look !== "playstation";
  const low = { x: 98, y: 100 };
  const high = { x: 62, y: 66 };
  return { arrows: swapped ? low : high, leftStick: swapped ? high : low, touchpad: swapped ? { x: 123, y: 52, width: 14, height: 8, rx: 4 } : { x: 94, y: 29, width: 72, height: 38, rx: 6 } };
};

/** The shapes of `PadPicture` (260 × 168), for a page that must draw it by itself: on paper, on a phone. */
export const PAD_SHAPES = { body: BODY, face: FACE, arrows: ARROWS, arrow: "M-5.5 -20.5A2 2 0 0 1 -3.5 -22.5H3.5A2 2 0 0 1 5.5 -20.5V-11L0 -5L-5.5 -11Z" };

/** The controller drawn from the front: what is pressed lights up in the accent, the sticks move with the real ones. */
export function PadPicture({ width = 210, monitor = pads, label }: { width?: number; monitor?: PadMonitor; label: string }) {
  const { pad, down } = usePadState(monitor);
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const there = !!pad;
  useEffect(() => {
    if (!there) return;
    let raf = 0;
    // The drawing shows the position of the stick, not the speed it gives (which starts gently).
    const at = (v: number) => (Math.sign(v) * Math.sqrt(Math.abs(v)) * STICK_TRAVEL).toFixed(2);
    const move = () => {
      const s = monitor.sticks();
      left.current?.setAttribute("transform", `translate(${at(s.lx)} ${at(s.ly)})`);
      right.current?.setAttribute("transform", `translate(${at(s.rx)} ${at(s.ry)})`);
      raf = requestAnimationFrame(move);
    };
    move();
    return () => cancelAnimationFrame(raf);
  }, [there, monitor]);
  const on = (b: PadButton) => (down.includes(b) ? "" : undefined);
  const look = padLayoutOf(pad?.kind);
  const letters = look === "playstation" ? null : PAD_LETTERS[look];
  const at = padPlaces(look);
  return (
    <svg className="ts-padpic" data-connected={there ? "" : undefined} width={width} height={(width * 168) / 260} viewBox="0 0 260 168" role="img" aria-label={label}>
      <path className="ts-padpic__btn" data-on={on("l2")} d="M52 13C54 5 60 2 68 2S80 5 81 13Z" />
      <path className="ts-padpic__btn" data-on={on("r2")} d="M208 13C206 5 200 2 192 2S180 5 179 13Z" />
      <path className="ts-padpic__btn" data-on={on("l1")} d="M46 28C48 19 54 16 62 16H78C82 16 84 18 84 22Z" />
      <path className="ts-padpic__btn" data-on={on("r1")} d="M214 28C212 19 206 16 198 16H182C178 16 176 18 176 22Z" />
      <path className="ts-padpic__body" d={BODY} />
      <rect className="ts-padpic__btn" data-on={on("touchpad")} {...at.touchpad} />
      <rect className="ts-padpic__btn" data-on={on("share")} x={82} y={32} width={6} height={13} rx={3} />
      <rect className="ts-padpic__btn" data-on={on("options")} x={172} y={32} width={6} height={13} rx={3} />
      {ARROWS.map(({ b, turn }) => (
        <path key={b} className="ts-padpic__btn" data-on={on(b)} transform={`translate(${at.arrows.x} ${at.arrows.y}) rotate(${turn})`} d={PAD_SHAPES.arrow} />
      ))}
      {FACE.map(({ b, x, y, d }) => (
        <g key={b} className="ts-padpic__btn" data-on={on(b)} transform={`translate(${x} ${y})`}>
          <circle r={8.2} />
          {letters ? (
            <text dy="0.36em" textAnchor="middle" fontSize={8.5} fontWeight={600} className="ts-padpic__sign">
              {letters[b]}
            </text>
          ) : (
            <path d={d} className="ts-padpic__sign" />
          )}
        </g>
      ))}
      <circle className="ts-padpic__btn" data-on={on("ps")} cx={130} cy={92} r={5} />
      <circle className="ts-padpic__well" cx={at.leftStick.x} cy={at.leftStick.y} r={16.5} />
      <circle className="ts-padpic__well" cx={162} cy={100} r={16.5} />
      <g ref={left}>
        <circle className="ts-padpic__btn" data-on={on("l3")} cx={at.leftStick.x} cy={at.leftStick.y} r={11.5} />
      </g>
      <g ref={right}>
        <circle className="ts-padpic__btn" data-on={on("r3")} cx={162} cy={100} r={11.5} />
      </g>
    </svg>
  );
}

const LEFT: PadButton[] = ["l2", "l1", "up", "left", "right", "down", "l3", "share"];
const RIGHT: PadButton[] = ["r2", "r1", "triangle", "square", "circle", "cross", "r3", "options"];

export interface PadAssignProps<A extends string> {
  map: Record<A, PadButton | null>;
  actions: { id: A; label: string; danger?: boolean }[];
  /** The button gets this action (null = none); the app keeps "one button, one action" with `assignPad`. */
  onAssign: (button: PadButton, action: A | null) => void;
  labels: { none: string; picture: string; button: (name: string) => string };
  /** Under the drawing. */
  children?: ReactNode;
  monitor?: PadMonitor;
}

/**
 * Which button does what, on the controller itself: the drawing in the middle, every button at its side with the command it
 * gives. Pressing a button on the pad lights up its row. The system button (PS) is left to the system.
 */
export function PadAssign<A extends string>({ map, actions, onAssign, labels, children, monitor = pads }: PadAssignProps<A>) {
  const { pad, down } = usePadState(monitor);
  const kind = pad?.kind ?? "playstation";
  const row = (b: PadButton) => {
    const action = actions.find((a) => map[a.id] === b);
    return (
      <label key={b} className="ts-padassign__row" data-on={down.includes(b) ? "" : undefined} data-empty={action ? undefined : ""} data-danger={action?.danger ? "" : undefined}>
        <PadGlyph button={b} layout={padLayoutOf(kind)} size={22} />
        <select className="ts-select ts-padassign__select" aria-label={labels.button(padButtonName(b, kind))} value={action?.id ?? ""} onChange={(e) => onAssign(b, (e.currentTarget.value || null) as A | null)}>
          <option value="">{labels.none}</option>
          {actions.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
    );
  };
  return (
    <div className="ts-padassign">
      <div className="ts-padassign__side">{LEFT.map(row)}</div>
      <div className="ts-padassign__mid">
        <PadPicture label={labels.picture} monitor={monitor} />
        {row("touchpad")}
        {children}
      </div>
      <div className="ts-padassign__side">{RIGHT.map(row)}</div>
    </div>
  );
}
