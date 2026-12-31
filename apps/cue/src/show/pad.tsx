import { useEffect, useRef } from "react";
import { create } from "zustand";
import { padCommands, pads, usePadState, useT, type PadButton, type TFunc } from "@theatre-suite/core";
import { freeButtons, freeSticks } from "@theatre-suite/show-files/granvelo/livePad";
import { AlertBand, PadChip as Chip, PadHoldBar } from "@theatre-suite/ui";
import { sortGos } from "../model/gos";
import { padActionLabel, padBlock, padKindOf, padWorksIn, stickScrollPx, type PadAction, type PadBlock } from "../model/pad";
import { followTarget, useAutoScroll } from "../script/follow";
import { anchorTop, scriptLive, useScriptView } from "../script/view";
import { useDoc } from "../store/doc";
import { logEvent } from "../store/evening";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { followPadUses, keepsButton, usePadLive } from "./padLive";
import { runShowAction, shortcutsOff } from "./commands";
import { setReserved } from "./run";

/**
 * The game controller at work (Shell: one for the whole app). In Show its buttons give the commands of the keys
 * (show/commands.ts) and a stick scrolls the script; in Prepara it only moves in the script and among the GOs. In
 * Controlli and in the Settings nothing fires: there the buttons can be tried.
 */
interface PadStore {
  /** The button of a held command that is down now (the bar that fills up). */
  hold: { action: PadAction; button: PadButton } | null;
  /** The controller went away during the show: its name, until it is back or the warning is closed. */
  lost: string | null;
}
export const usePadStore = create<PadStore>(() => ({ hold: null, lost: null }));

const blockNow = (on = useSettings.getState().settings.gamepad): PadBlock | null => {
  const ui = useUi.getState();
  return padBlock({
    on,
    mode: useDoc.getState().show ? ui.mode : "",
    dialog: !!ui.dialog || !!document.querySelector(".ts-overlay"),
    unavailable: ui.mode === "show" && shortcutsOff(),
    focused: document.hasFocus(),
  });
};

/** Prepara: the GO after or before the selected one is selected, and the script goes there. */
function selectBeside(delta: 1 | -1): boolean {
  const list = sortGos(useDoc.getState().show?.gos ?? []);
  const ui = useUi.getState();
  const at = list.findIndex((g) => g.id === ui.selectedGoId);
  const go = at < 0 ? list[delta > 0 ? 0 : list.length - 1] : list[at + delta];
  if (!go) return false;
  ui.selectGo(go.id);
  const g = useScriptView.getState().geometry;
  const y = g ? anchorTop(g, go.anchor) : null;
  const target = y === null ? null : followTarget(y, scriptLive.scrollTop(), scriptLive.viewHeight());
  if (target !== null) scriptLive.tweenTo(target);
  return true;
}

const LIGHT = { ms: 70, strong: 0.3, weak: 0.5 };
const FIRM = { ms: 220, strong: 0.8, weak: 0.6 };

async function run(t: TFunc, a: PadAction): Promise<void> {
  const prepare = useUi.getState().mode === "prepare";
  if (a === "pageNext" || a === "pagePrev") return scriptLive.goPage(a === "pageNext" ? 1 : -1);
  if (prepare) return void ((a === "standbyNext" || a === "standbyPrev") && selectBeside(a === "standbyNext" ? 1 : -1));
  if (a === "reserve") return setReserved(true);
  const done = await runShowAction(t, a === "emergency" ? "emergencyNow" : a);
  // Felt in the hand only when it really happened: a refused GO does not vibrate.
  if (done && useSettings.getState().settings.padVibrate && (a === "go" || padKindOf(a) === "hold")) pads.vibrate(a === "go" ? LIGHT : FIRM);
}

/** The stick that scrolls: moves the script a little at every frame while it is tilted. */
function createStickScroll() {
  let v = 0;
  let raf: number | null = null;
  let last = 0;
  let pos = 0;
  const frame = (now: number) => {
    raf = v === 0 ? null : requestAnimationFrame(frame);
    const dt = (now - last) / 1000;
    last = now;
    if (v === 0) return;
    // Fractions of a pixel are kept here: a slow stick moves too. Moved by something else meanwhile: go on from there.
    if (Math.abs(scriptLive.scrollTop() - pos) > 1.5) pos = scriptLive.scrollTop();
    pos = Math.min(scriptLive.maxTop(), Math.max(0, pos + stickScrollPx(v, scriptLive.viewHeight(), dt)));
    scriptLive.setTop(pos);
  };
  return {
    set(next: number) {
      v = next;
      if (v === 0 || raf !== null) return;
      scriptLive.stop();
      // The automatic scroll waits for "Segui", as after the wheel.
      if (useAutoScroll.getState().on) useAutoScroll.setState({ suspended: true });
      pos = scriptLive.scrollTop();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      v = 0;
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
    },
  };
}

export function usePad() {
  const t = useT();
  useEffect(() => {
    const scroll = createStickScroll();
    const stop = padCommands<PadAction>({
      enabled: () => blockNow() === null,
      map: () => {
        const map = useSettings.getState().settings.padButtons;
        const mode = useUi.getState().mode;
        if (mode === "show") return freeButtons(map, usePadLive.getState().uses, keepsButton);
        return Object.fromEntries(Object.entries(map).map(([a, b]) => [a, padWorksIn(a as PadAction, mode) ? b : null])) as typeof map;
      },
      kind: padKindOf,
      run: (a) => void run(t, a),
      end: (a) => a === "reserve" && setReserved(false),
      onHold: (hold) => usePadStore.setState({ hold }),
      onSticks: (all) => {
        const s = useUi.getState().mode === "show" ? freeSticks(all, usePadLive.getState().uses) : all;
        const which = useSettings.getState().settings.padStick;
        scroll.set(which === "left" ? s.ly : which === "right" ? s.ry : 0);
      },
    });
    const stopLive = followPadUses(() => blockNow(true) === null && useUi.getState().mode === "show");
    return () => {
      stop();
      stopLive();
      scroll.stop();
    };
  }, [t]);

  // The controller goes away in the middle of the show (battery, cable): a band says it until it is back or read.
  const on = useSettings((s) => s.settings.gamepad);
  const name = usePadState().pad?.name ?? null;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (name && usePadStore.getState().lost) {
      logEvent("link", t("Controller connected again"));
      usePadStore.setState({ lost: null });
    }
    if (on && before.current && !name && useUi.getState().mode === "show") {
      usePadStore.setState({ lost: before.current });
      logEvent("link", t("Controller disconnected"));
    }
    if (!on) usePadStore.setState({ lost: null });
    before.current = name;
  }, [on, name, t]);
}

/** Band of the Show: the controller is gone. */
export function PadLostBand() {
  const t = useT();
  const lost = usePadStore((s) => s.lost);
  if (!lost) return null;
  return (
    <AlertBand tone="warn" icon="gamepad" title={t("{name} disconnected.", { name: lost })} action={{ label: t("Got it"), icon: "check", onClick: () => usePadStore.setState({ lost: null }) }}>
      {t("Use the keyboard or the screen. Press the PS button to connect it again, or plug in the cable.")}
    </AlertBand>
  );
}

/** Bottom bar of the Show, once a controller was seen: connected or gone. A click opens its settings. */
export function PadChip() {
  const t = useT();
  const on = useSettings((s) => s.settings.gamepad);
  const { pad } = usePadState();
  const lost = usePadStore((s) => s.lost);
  if (!on || (!pad && !lost)) return null;
  return (
    <Chip
      compact
      state={pad ? "ok" : "off"}
      text={pad ? pad.name : t("Controller disconnected")}
      title={t("Click to see what each button does")}
      onClick={() => useUi.getState().openSettings("controller")}
    />
  );
}

/** While the button of a command to hold is down: which one, and how much is left. */
export function PadHold() {
  const t = useT();
  const hold = usePadStore((s) => s.hold);
  const kind = usePadState().pad?.kind;
  if (!hold) return null;
  return (
    <PadHoldBar button={hold.button} kind={kind}>
      {t("Keep holding: {action}", { action: padActionLabel(t, hold.action) })}
    </PadHoldBar>
  );
}
