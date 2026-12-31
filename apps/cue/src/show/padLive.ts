import { create } from "zustand";
import { pads } from "@theatre-suite/core";
import { keptButtons, startLivePad, type PadUse } from "@theatre-suite/show-files/granvelo/livePad";
import { dmxApi } from "../lib/dmx";
import type { PadAction } from "../model/pad";
import { useSettings } from "../store/settings";

/** What the dynamic memory on stage is played with: while it is there, that is not for the usual commands. */
export const usePadLive = create<{ uses: readonly PadUse[] }>(() => ({ uses: [] }));

export const setPadUses = (uses: readonly PadUse[]) => {
  if (uses.join() !== usePadLive.getState().uses.join()) usePadLive.setState({ uses });
};

/** The GO and Emergenza always answer: a dynamic memory cannot take their button. */
export const keepsButton = (a: PadAction) => a === "go" || a === "emergency";

/** The letters of the GO and of Emergenza, as the keys are set now. */
const keptKeys = (): string[] => {
  const { keymap } = useSettings.getState().settings;
  return [...keymap.go, ...keymap.emergency].flatMap((c) => (/^[A-Z]$/.test(c) ? [c.toLowerCase()] : []));
};

/** The controller and the keyboard play the lights while a memory on stage asks for it, until the returned function is called. */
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
      uses: () => usePadLive.getState().uses,
      may,
      pad: () => useSettings.getState().settings.gamepad,
      keptKeys,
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
