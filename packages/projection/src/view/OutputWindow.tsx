import { useEffect, useState } from "react";
import { native, type OutReport } from "../native";
import type { OutState } from "../state";
import { ScreenView } from "./ScreenView";

/** How an output window gets its state; the demo in the browser passes its own. */
export interface OutputChannel {
  ready(): Promise<OutState | null>;
  onState(fn: (s: OutState) => void): Promise<() => void>;
  report(r: OutReport): void;
}

const NATIVE: OutputChannel = { ready: native.ready, onState: native.onState, report: (r) => void native.report(r).catch(() => {}) };

/** The whole page of an output window (`index.html?output=<id>`): black until there is something to draw. */
export function OutputWindow({ channel = NATIVE }: { channel?: OutputChannel }) {
  const [state, setState] = useState<OutState | null>(null);
  useEffect(() => {
    let off: (() => void) | null = null;
    let gone = false;
    let heard = false;
    void (async () => {
      const f = await channel.onState((s) => {
        heard = true;
        setState(s);
      });
      if (gone) return f();
      off = f;
      const s = await channel.ready();
      // What arrived meanwhile is newer.
      if (s && !heard && !gone) setState(s);
    })();
    return () => {
      gone = true;
      off?.();
    };
  }, [channel]);
  return <div style={{ position: "fixed", inset: 0, background: "#000", cursor: "none", overflow: "hidden" }}>{state ? <ScreenView state={state} onError={(step) => channel.report({ type: "media-error", step })} /> : null}</div>;
}
