import { create } from "zustand";
import { pads } from "@theatre-suite/core";
import { keptButtons, startLivePad, type PadUse } from "@theatre-suite/show-files/granvelo/livePad";
import { dmxApi } from "../lib/dmx";
import type { PadAction } from "../model/pad";
import { useSettings } from "../store/settings";

/** What of the controller the dynamic memory on stage uses: while it is there, it is not for the usual commands. */
export const usePadLive = create<{ uses: readonly PadUse[] }>(() => ({ uses: [] }));

export const setPadUses = (uses: readonly PadUse[]) => {
  if (uses.join() !== usePadLive.getState().uses.join()) usePadLive.setState({ uses });
};

/** The GO and Emergenza always answer: a dynamic memory cannot take their button. */
export const keepsButton = (a: PadAction) => a === "go" || a === "emergency";

/** The controller plays the lights while a memory on stage asks for it, until the returned function is called. */
export function followPadUses(may: () => boolean): () => void {
  let live: (() => void) | null = null;
  const follow = () => {
    if (!!live === usePadLive.getState().uses.length > 0) return;
    if (live) {
      live();
      live = null;
      return;
    }
    live = startLivePad({
      monitor: pads,
      may,
      kept: () => keptButtons(useSettings.getState().settings.padButtons, keepsButton),
      send: (p) =>
        void dmxApi()
          .then((d) => d.pad(p))
          .catch(() => {}),
    });
  };
  follow();
  const stop = usePadLive.subscribe(follow);
  return () => {
    stop();
    live?.();
  };
}
