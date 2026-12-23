import { useEffect } from "react";
import { native } from "@theatre-suite/projection";
import { isTauri } from "../lib/api";
import { useUi } from "../store/ui";

/** Something long is going on (slides being drawn, a video being copied): what, and how far. */
export function BusyVeil() {
  const busy = useUi((s) => s.busy);
  useEffect(() => {
    if (!isTauri) return;
    const off = native.onCopy((progress) => {
      const b = useUi.getState().busy;
      if (b) useUi.getState().setBusy({ ...b, progress });
    });
    return () => void off.then((f) => f());
  }, []);
  if (!busy) return null;
  return (
    <div className="vd-busy" role="status">
      <div className="vd-busy__box">
        <div className="ts-ellipsis">{busy.text}</div>
        <div className="vd-bar" data-wait={busy.progress === null || undefined}>
          <span style={{ width: `${(busy.progress ?? 0.3) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
