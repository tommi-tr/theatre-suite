import { useRef, type ReactNode } from "react";
import type { Output } from "@theatre-suite/projection";
import { useSize } from "@theatre-suite/projection/view";
import { useStage } from "../store/stage";

/** The proportions of a screen: of its monitor when it is known (turned with it), else 16:9. */
export function useAspect(o: Output): number {
  const monitors = useStage((s) => s.monitors);
  const open = useStage((s) => s.outputs.find((x) => x.id === o.id)?.monitor);
  const m = open ?? o.monitor ?? monitors.find((x) => !x.current);
  const a = m && m.width > 0 && m.height > 0 ? m.width / m.height : 16 / 9;
  return o.rotation === 90 || o.rotation === 270 ? 1 / a : a;
}

/** The biggest box with the proportions of the screen that fits here. `real`: as the monitor is, before the picture is turned. */
export function ScreenBox({ output, real, className, children }: { output: Output; real?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(ref);
  const turned = output.rotation === 90 || output.rotation === 270;
  const a = useAspect(output);
  const aspect = real && turned ? 1 / a : a;
  const width = Math.min(w, h * aspect);
  return (
    <div ref={ref} className={`vd-fit ${className ?? ""}`}>
      <div className="vd-screen" style={{ width, height: width / aspect }}>
        {children}
      </div>
    </div>
  );
}
