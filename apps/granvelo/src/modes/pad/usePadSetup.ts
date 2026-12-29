import { useEffect, useRef } from "react";
import { pads, usePadState, useT } from "@theatre-suite/core";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";

/** For the whole window: the learned layouts, and a word when a controller is plugged in while it is switched off. */
export function usePadSetup() {
  const t = useT();
  const layouts = useSettings((s) => s.settings.padLayouts);
  const on = useSettings((s) => s.settings.gamepad);
  const loaded = useSettings((s) => s.loaded);
  const name = usePadState().pad?.name ?? null;
  useEffect(() => pads.setLayouts(layouts), [layouts]);
  const told = useRef(false);
  useEffect(() => {
    if (!name || on || !loaded || told.current) return;
    told.current = true;
    useUi.getState().showToast(t("{name} connected: turn it on in Settings → Controller to use it.", { name }));
  }, [name, on, loaded, t]);
}
