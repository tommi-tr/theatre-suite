import { useMemo } from "react";
import type { OutState } from "@theatre-suite/projection";
import { OutputWindow, type OutputChannel } from "@theatre-suite/projection/view";
import { isTauri } from "../lib/api";
import { DEMO_CHANNEL } from "../store/stage";

/** The page of an output window. In the browser preview the state comes from the other tab. */
export function OutputPage({ id }: { id: string }) {
  const channel = useMemo((): OutputChannel | undefined => {
    if (isTauri) return undefined;
    const c = new BroadcastChannel(DEMO_CHANNEL);
    return {
      ready: async () => (c.postMessage({ ready: id }), null),
      onState: async (fn) => {
        const on = (e: MessageEvent<{ output?: string; state?: OutState }>) => e.data.state && e.data.output === id && fn(e.data.state);
        c.addEventListener("message", on);
        return () => c.removeEventListener("message", on);
      },
      report: () => {},
    };
  }, [id]);
  return <OutputWindow channel={channel} />;
}
