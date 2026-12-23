import { memo, useId, useRef, type CSSProperties } from "react";
import { cornerMatrix, isSquare } from "../geometry";
import type { OutState } from "../state";
import { LAYERS } from "../types";
import { Layer } from "./Layer";
import { Pattern } from "./Pattern";
import { useSize } from "./size";
import { Stage } from "./Stage";

const FILL: CSSProperties = { position: "absolute", inset: 0 };

/**
 * Draws an `OutState` in the box it is put in, at any size: the output windows and every preview use this and nothing
 * else, so what is seen in the preview is what is projected.
 *
 * `flat`: the picture before the correction of the screen (corners, masks, mirror), as the preview wants it.
 */
export const ScreenView = memo(function ScreenView({ state, flat, onError }: { state: OutState; flat?: boolean; onError?: (step: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(root);
  const g = state.geometry;
  const turned = !flat && (g.rotation === 90 || g.rotation === 270);
  const pw = turned ? h : w;
  const ph = turned ? w : h;
  const spin = flat ? undefined : `translate(-50%, -50%) rotate(${g.rotation}deg) scaleX(${g.mirror ? -1 : 1})`;
  const warp = flat || isSquare(g.corners) || !w ? undefined : cornerMatrix(g.corners, w, h);
  const volume = state.audio ? state.volume : 0;
  return (
    <div ref={root} style={{ ...FILL, background: "#000", overflow: "hidden", isolation: "isolate" }}>
      <div style={{ ...FILL, transform: warp, transformOrigin: "0 0" }}>
        <div style={{ position: "absolute", left: "50%", top: "50%", width: pw, height: ph, transform: spin ?? "translate(-50%, -50%)", containerType: "size", overflow: "hidden", background: "#000" }}>
          {state.stage ? (
            <Stage info={state.stage} paused={state.paused} />
          ) : (
            <>
              {LAYERS.map((l) => (
                <Layer key={l} id={l} layer={state.layers[l]} preload={state.preload.filter((i) => i.layer === l)} paused={state.paused} volume={volume} onError={(s) => onError?.(s)} />
              ))}
              <Cover on={state.safety.on} fade={state.safety.fade}>
                {state.safety.url ? <img src={state.safety.url} alt="" style={{ ...FILL, width: "100%", height: "100%", objectFit: "contain" }} /> : <div style={{ ...FILL, background: "radial-gradient(circle at 50% 40%, #1B2A33, #0A1014 75%)" }} />}
              </Cover>
              <Cover on={state.black.on} fade={state.black.fade} />
            </>
          )}
          {state.pattern ? <Pattern label={state.pattern} w={pw} h={ph} /> : null}
          {flat ? null : <Edges edges={g.edges} />}
        </div>
      </div>
      {flat ? null : <Masks masks={g.masks} w={w} h={h} />}
      {!flat && g.brightness < 1 ? <div style={{ ...FILL, background: "#000", opacity: 1 - g.brightness }} /> : null}
    </div>
  );
});

/** Something that covers the whole picture, with a fade. Always in the page, so it is ready. */
function Cover({ on, fade, children }: { on: boolean; fade: number; children?: React.ReactNode }) {
  return <div style={{ ...FILL, background: "#000", zIndex: 1, opacity: on ? 1 : 0, visibility: on ? "visible" : "hidden", transition: `opacity ${fade}s linear, visibility 0s linear ${on ? 0 : fade}s` }}>{children}</div>;
}

function Edges({ edges: e }: { edges: OutState["geometry"]["edges"] }) {
  // An eased ramp: a straight one shows a line where it ends.
  const ramp = (to: string) => `linear-gradient(${to}, #000 0%, rgba(0,0,0,.74) 25%, rgba(0,0,0,.38) 50%, rgba(0,0,0,.1) 75%, transparent 100%)`;
  const bar = (key: string, size: number, style: CSSProperties, to: string) => (size > 0 ? <div key={key} style={{ position: "absolute", zIndex: 4, background: ramp(to), ...style }} /> : null);
  return (
    <>
      {bar("l", e.left, { left: 0, top: 0, bottom: 0, width: `${e.left * 100}%` }, "to right")}
      {bar("r", e.right, { right: 0, top: 0, bottom: 0, width: `${e.right * 100}%` }, "to left")}
      {bar("t", e.top, { left: 0, right: 0, top: 0, height: `${e.top * 100}%` }, "to bottom")}
      {bar("b", e.bottom, { left: 0, right: 0, bottom: 0, height: `${e.bottom * 100}%` }, "to top")}
    </>
  );
}

function Masks({ masks, w, h }: { masks: OutState["geometry"]["masks"]; w: number; h: number }) {
  const id = useId().replace(/[^A-Za-z0-9]/g, "");
  if (!masks.length || !w) return null;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ ...FILL, width: "100%", height: "100%" }}>
      {masks.map((m, i) => (
        <g key={m.id}>
          {m.soft > 0 ? (
            <filter id={`${id}${i}`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={m.soft * h * 0.06} />
            </filter>
          ) : null}
          <polygon points={m.points.map(([x, y]) => `${x * w},${y * h}`).join(" ")} fill="#000" filter={m.soft > 0 ? `url(#${id}${i})` : undefined} />
        </g>
      ))}
    </svg>
  );
}
