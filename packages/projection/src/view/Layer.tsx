import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { settle, syncStack, type StackEntry } from "../stack";
import type { DrawItem, LayerState } from "../state";
import type { LayerId } from "../types";
import { enterFrames, leaveFrames } from "./anim";
import { Item } from "./Item";

/** A picture that does not say it is ready (a broken file) does not hold the transition longer than this. */
const READY_MS = 1500;

interface Props {
  id: LayerId;
  layer: LayerState | null;
  preload: DrawItem[];
  paused: number | null;
  volume: number;
  onError: (step: string) => void;
}

/** One layer: the picture on screen, the transition from the one before, the next ones already loaded and hidden. */
export function Layer({ id, layer, preload, paused, volume, onError }: Props) {
  const uid = useRef(0);
  const [stack, setStack] = useState<StackEntry[]>(() => syncStack([], layer, preload, () => ++uid.current));
  const [seen, setSeen] = useState({ layer, preload });
  // Derived during render: the first frame after a GO already has the new picture in the page.
  if (seen.layer !== layer || seen.preload !== preload) {
    setSeen({ layer, preload });
    setStack(syncStack(stack, layer, preload, () => ++uid.current));
  }
  const live = stack.filter((e) => e.key !== null);
  const top = live[live.length - 1];
  return (
    <div style={{ position: "absolute", inset: 0, isolation: "isolate" }}>
      {/* Always in the order they were made: moving a playing video in the page would stop it. */}
      {[...stack].sort((a, b) => a.uid - b.uid).map((e) => (
        <Slot
          key={e.uid}
          entry={e}
          layer={id}
          top={top}
          z={live.indexOf(e) + 1}
          alone={live.length === 1}
          paused={paused}
          volume={volume}
          onError={onError}
          onSettled={() => setStack((s) => settle(s, e.uid))}
        />
      ))}
    </div>
  );
}

function Slot({ entry, layer, top, z, alone, paused, volume, onError, onSettled }: { entry: StackEntry; layer: LayerId; top: StackEntry | undefined; z: number; alone: boolean; paused: number | null; volume: number; onError: Props["onError"]; onSettled: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(entry.item === null);
  const live = entry.key !== null;
  const isTop = entry === top;
  // The background covers what is under it, unless it is being cleared.
  const overlay = layer !== "background";
  const [started, setStarted] = useState<number | null>(null);

  useEffect(() => {
    if (!live || ready) return;
    const t = setTimeout(() => setReady(true), READY_MS);
    return () => clearTimeout(t);
  }, [live, ready]);

  // Coming in: when the picture is ready, from hidden to shown.
  useLayoutEffect(() => {
    if (!isTop || !live || !ready || started === entry.key) return;
    setStarted(entry.key);
    const el = box.current;
    const t = entry.transition;
    const frames = entry.item && t.duration > 0 ? enterFrames(t, overlay) : null;
    if (el) el.dataset.shown = "1";
    if (!el || !frames) {
      const id = setTimeout(onSettled, entry.item ? 60 : t.duration * 1000);
      return () => clearTimeout(id);
    }
    const a = el.animate(frames, { duration: t.duration * 1000, easing: t.type === "push" || t.type === "wipe" || t.type === "iris" ? "ease-in-out" : "linear", fill: "backwards" });
    a.onfinish = onSettled;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTop, live, ready, entry.key]);

  // Going out: follows the transition of the picture that takes its place.
  const leaving = live && !isTop && top ? top : null;
  const leaveAt = useRef(0);
  if (leaving && !leaveAt.current) leaveAt.current = Date.now();
  useLayoutEffect(() => {
    if (!leaving) return;
    const el = box.current;
    if (!el) return;
    const t = leaving.transition;
    const covered = !overlay && leaving.item !== null;
    const run = () => {
      const frames = t.duration > 0 ? leaveFrames(t, covered) : null;
      if (frames) return el.animate(frames, { duration: t.duration * 1000, easing: t.type === "push" || t.type === "wipe" ? "ease-in-out" : "linear", fill: "forwards" });
      if (t.type === "cut" || t.duration === 0) if (!covered) el.style.visibility = "hidden";
      return null;
    };
    // Waits for the new picture, so that nothing goes away before it can be shown.
    let raf = 0;
    const t0 = performance.now();
    const wait = () => {
      const next = el.parentElement?.querySelector<HTMLElement>(`[data-key="${leaving.key}"]`);
      if (!next || next.dataset.shown === "1" || performance.now() - t0 > READY_MS + 200) run();
      else raf = requestAnimationFrame(wait);
    };
    wait();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving?.key]);

  const visible = live && (!isTop || started === entry.key || (ready && alone));
  return (
    <div ref={box} data-key={entry.key ?? undefined} style={{ position: "absolute", inset: 0, overflow: "hidden", visibility: visible ? "visible" : "hidden", zIndex: z, background: overlay || !entry.item ? undefined : "#000", willChange: "opacity, transform" }}>
      {entry.item ? (
        <Item
          item={entry.item}
          live={live}
          at={entry.at}
          paused={paused}
          volume={volume}
          leaving={leaving && leaveAt.current ? { at: leaveAt.current, duration: leaving.transition.type === "cut" ? 0 : leaving.transition.duration } : null}
          onReady={() => setReady(true)}
          onError={() => entry.item && onError(entry.item.id)}
        />
      ) : null}
    </div>
  );
}
