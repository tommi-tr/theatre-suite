import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, HoldButton, Icon, Kbd, Segmented, StatusBar } from "@theatre-suite/ui";
import { appWindow } from "../lib/api";
import { pauseEverything, stopEverything } from "../lib/chime";
import { openDocDialog, pickAudioFiles } from "../lib/files";
import { isTyping, mod, modText, plain } from "../lib/keys";
import { OtherSound, StopPause } from "../common/AllSound";
import { isAudioPath, numbering, useDoc } from "../state/doc";
import { DECK_NAMES, useConsole } from "../state/decks";
import { autoCross, backToStart, fade, loadFile, loadTrack, loopIn, loopOut, playPause, setCross, setDeckCount, setSpeed, toggleLoop, togglePrelisten } from "../state/consoleActions";
import { useSettings } from "../state/settings";
import { useUi } from "../state/ui";
import { ConsoleList } from "./ConsoleList";
import { Deck } from "./Deck";
import { Mixer } from "./Mixer";

/** Size of the window, to choose between the roomy decks and the paged ones. */
function useWindowSize() {
  const [size, set] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => set({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

export function ConsoleMode() {
  const t = useT();
  const tracks = useDoc((s) => s.tracks);
  const locked = useDoc((s) => s.locked);
  const settings = useSettings((s) => s.settings);
  const devices = useUi((s) => s.devices);
  const deck = useUi((s) => s.deck);
  const count = settings.console.decks;
  const engine = useConsole((s) => s.live.outputs.find((o) => o.name === null && !o.prelisten));
  const lost = useConsole((s) => s.live.outputs.find((o) => o.fallback || o.error));
  const numbers = useMemo(() => numbering(tracks, settings.numberFrom), [tracks, settings.numberFrom]);
  const [selected, setSelected] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ name: string; x: number; y: number; over: number | null } | null>(null);
  const { w, h } = useWindowSize();
  const roomy = count === 2 && h >= 700 && w >= 1240;
  /** Rows that four decks can show under the knobs without a page of their own. */
  const rows = count === 2 ? 2 : h >= 840 ? 3 : h >= 740 ? 1 : 0;
  const extra = roomy ? Math.max(0, Math.min(290, h - 740)) : 0;
  const lastEsc = useRef(0);

  useEffect(() => useUi.getState().refreshDevices(), []);
  // The live spectrum is drawn for the selected deck only.
  useEffect(() => {
    useConsole.getState().send({ op: "spectrum", deck });
  }, [deck]);
  useEffect(() => () => useConsole.getState().send({ op: "spectrum", deck: null }), []);

  const openFile = async (to?: number) => {
    const files = await pickAudioFiles(t, false);
    if (files[0]) loadFile(t, files[0], to);
  };

  // Files dropped from the computer onto a deck.
  useEffect(() => {
    const un = appWindow.onDragDrop((paths, x, y) => {
      if (useUi.getState().mode !== "console") return;
      const ratio = window.devicePixelRatio || 1;
      const el = document.elementFromPoint(x / ratio, y / ratio)?.closest<HTMLElement>("[data-deck]");
      const audio = paths.filter(isAudioPath);
      if (audio[0]) loadFile(t, audio[0], el ? Number(el.dataset.deck) : undefined);
    });
    return () => {
      un.then((f) => f());
    };
  }, [t]);

  // A track dragged from the list (own drag: the system one belongs to the files).
  const onDrag = (id: string, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const from = { x: e.clientX, y: e.clientY };
    const name = useDoc.getState().tracks.find((x) => x.id === id)?.file?.name ?? "";
    let over: number | null = null;
    let moving = false;
    const move = (ev: PointerEvent) => {
      if (!moving && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return;
      moving = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-deck]");
      over = el ? Number(el.dataset.deck) : null;
      setGhost({ name, x: ev.clientX, y: ev.clientY, over });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", end);
      setGhost(null);
    };
    const up = () => {
      const to = over;
      end();
      if (moving && to !== null) loadTrack(t, id, to);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", end);
  };

  const latest = useRef({ selected, count });
  latest.current = { selected, count };
  useEffect(() => {
    const active = (e: KeyboardEvent) => useUi.getState().mode === "console" && !useUi.getState().dialog && !isTyping(e.target);
    const onKey = (e: KeyboardEvent) => {
      if (!active(e)) return;
      const ui = useUi.getState();
      const { selected, count } = latest.current;
      const d = ui.deck;
      const k = e.key;
      const stop = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (mod(e) && !e.altKey) {
        const l = k.toLowerCase();
        const doc = useDoc.getState();
        if (l === "l" && !e.shiftKey) stop(), doc.setLocked(!doc.locked);
        else if (doc.locked) return;
        else if (l === "y" || (l === "z" && e.shiftKey)) stop(), doc.redo();
        else if (l === "z") stop(), doc.undo();
        return;
      }
      if (!plain(e)) return;
      if (k === "Escape") {
        // An open panel closes first.
        if (document.querySelector(".df-menu")) return;
        stop();
        const now = Date.now();
        stopEverything(now - lastEsc.current < 900);
        lastEsc.current = now;
        return;
      }
      // Reached with the Tab key, a fader or a knob keeps its own arrows.
      if (k.startsWith("Arrow") && (e.target as HTMLElement).matches?.("[role=slider]:focus-visible, input[type=range]:focus-visible")) return;
      // Keys that make sense while held down.
      if (k === "ArrowLeft" || k === "ArrowRight") {
        stop();
        setCross(useConsole.getState().live.cross + (k === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.02 : 0.08));
        return;
      }
      if (k === "ArrowUp" || k === "ArrowDown") {
        stop();
        const list = useDoc.getState().tracks.filter((x) => !x.hidden && x.file);
        const i = list.findIndex((x) => x.id === selected);
        const n = i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + (k === "ArrowDown" ? 1 : -1)));
        if (list[n]) setSelected(list[n].id);
        return;
      }
      if (k === "," || k === ".") return stop(), useConsole.getState().send({ op: "nudge", deck: d, by: k === "," ? -5 : 5 });
      if (k === "+" || k === "=" || k === "-" || k === "0") {
        stop();
        const slot = useConsole.getState().slots[d];
        if (slot) setSpeed(d, k === "0" ? 1 : slot.params.speed + (k === "-" ? -0.01 : 0.01));
        return;
      }
      if (e.repeat) {
        if (k === " ") stop();
        return;
      }
      if (k === " " || e.code === "Space") return stop(), playPause(d);
      if (/^[1-4]$/.test(k)) return Number(k) <= count ? (stop(), ui.selectDeck(Number(k) - 1)) : undefined;
      if (k === "Enter") {
        if ((e.target as HTMLElement).tagName === "BUTTON") return;
        stop();
        if (selected) loadTrack(t, selected);
        return;
      }
      const letter = DECK_NAMES.findIndex((x) => x === k.toUpperCase());
      if (letter >= 0 && letter < count) {
        stop();
        ui.selectDeck(letter);
        if (e.shiftKey) backToStart(letter);
        else playPause(letter);
        return;
      }
      const act: Record<string, () => void> = {
        f: () => fade(d, e.shiftKey ? "out" : "in"),
        x: () => autoCross(),
        l: () => toggleLoop(d),
        i: () => loopIn(d),
        o: () => loopOut(t, d),
        h: () => togglePrelisten(t, d),
        p: () => pauseEverything(),
      };
      const fn = act[k.toLowerCase()];
      if (fn) stop(), fn();
    };
    // A focused button must not be "clicked" by the Space bar.
    const onKeyUp = (e: KeyboardEvent) => {
      if (active(e) && (e.key === " " || e.code === "Space")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [t]);

  return (
    <>
      <div className={locked ? "df-toolbar df-toolbar--locked" : "df-toolbar"}>
        {!locked ? (
          <>
            <Button icon="folderOpen" onClick={() => openDocDialog(t)} title={modText("O")}>
              <span className="df-bl">{t("Open cue list")}</span>
            </Button>
            <Button icon="fileAdd" onClick={() => openFile()} title={t("Opens an audio file on the free deck, without adding it to the cue list")}>
              <span className="df-bl">{t("Open an audio file")}</span>
            </Button>
            <Segmented
              ariaLabel={t("How many decks")}
              value={String(count)}
              onChange={(v) => setDeckCount(t, v === "4" ? 4 : 2)}
              options={[
                { value: "2", label: t("{n} decks", { n: 2 }) },
                { value: "4", label: t("{n} decks", { n: 4 }) },
              ]}
            />
          </>
        ) : (
          <>
            <span className="df-locked-note">
              <Icon name="lock" size={15} />
              {t("Show locked")}
            </span>
            <span className="ts-ellipsis" style={{ color: "var(--text-2)", fontSize: 12.5 }}>
              {t("You can play and mix; tracks and outputs cannot be changed")}
            </span>
          </>
        )}
        <span className="ts-spacer" />
        <label className="ts-btn ts-btn--ghost" title={t("Main output: the decks without an output of their own")}>
          <Icon name="speaker" size={15} />
          <span className="df-bl" style={{ color: "var(--text-3)" }}>
            {t("Output")}
          </span>
          <select
            className="df-inline-select"
            value={settings.outputDevice ?? ""}
            disabled={locked}
            aria-label={t("Audio output")}
            onFocus={() => useUi.getState().refreshDevices()}
            onChange={(e) => {
              useSettings.getState().update({ outputDevice: e.currentTarget.value || null });
              e.currentTarget.blur();
            }}
          >
            <option value="">{t("Windows default")}</option>
            {devices.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            {settings.outputDevice && !devices.includes(settings.outputDevice) ? <option value={settings.outputDevice}>{settings.outputDevice}</option> : null}
          </select>
        </label>
        {!locked ? (
          <Button icon="lock" onClick={() => useDoc.getState().setLocked(true)} kbd={modText("L")}>
            <span className="df-bl">{t("Lock")}</span>
          </Button>
        ) : (
          <HoldButton className="ts-btn ts-btn--primary" onHold={() => useDoc.getState().setLocked(false)} ariaLabel={t("Hold to unlock")}>
            <Icon name="lock" size={15} />
            {t("Locked")}
            <span style={{ opacity: 0.75, fontWeight: 500 }}>· {t("hold to unlock")}</span>
          </HoldButton>
        )}
        <StopPause row />
      </div>
      <OtherSound />
      {lost ? (
        <div className="ts-banner" style={{ borderBottomColor: "var(--stop)", background: "var(--stop-soft)" }}>
          <Icon name="alert" size={15} color="var(--stop)" />
          {lost.fallback ? t("The chosen output is not connected: the sound goes to “{name}”.", { name: lost.device }) : t("The output “{name}” does not answer: {error}", { name: lost.name ?? t("Main output"), error: lost.error ?? "" })}
        </div>
      ) : null}
      <main className={["df-console", count === 4 ? "df-console--4" : "", roomy ? "df-console--roomy" : ""].join(" ")}>
        <div className="df-desk">
          {Array.from({ length: count }, (_, i) => (
            <Deck key={i} index={i} roomy={roomy} waves={count === 2} rows={rows} extra={extra} target={ghost?.over === i} onOpenFile={openFile} />
          ))}
          <Mixer decks={count} faderHeight={roomy ? 150 + Math.round(extra * 0.6) : count === 4 ? (h >= 700 ? rows === 3 ? 270 : 190 : 120) : 90} />
        </div>
        <ConsoleList decks={count} numbers={numbers} selected={selected} onSelect={setSelected} onDrag={onDrag} />
      </main>
      <StatusBar>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span className={engine?.ready ? "ts-dot ts-dot--go" : engine?.error ? "ts-dot ts-dot--stop" : "ts-dot"} />
          {engine?.ready ? engine.device : t("The output opens when a deck is loaded")}
        </span>
        <span className="ts-spacer" />
        <span className="df-keysline">
          <Kbd>{count === 4 ? "A–D" : "A B"}</Kbd> {t("play a deck")} · <Kbd>{count === 4 ? "1–4" : "1 2"}</Kbd> {t("choose a deck")} · <Kbd>← →</Kbd> {t("crossfader")} · <Kbd>X</Kbd> {t("automatic crossfade")} · <Kbd>F</Kbd> {t("fade")} · <Kbd>L</Kbd> {t("loop")} · <Kbd>H</Kbd> {t("headphones")} · <Kbd>Esc</Kbd> {t("stop all")} · <Kbd>F1</Kbd> {t("all the keys")}
        </span>
      </StatusBar>
      {ghost ? (
        <div className="df-ghost" style={{ left: ghost.x + 12, top: ghost.y + 10 }}>
          <Icon name="music" size={13} />
          {ghost.name}
          {ghost.over !== null ? <b>→ {DECK_NAMES[ghost.over]}</b> : null}
        </div>
      ) : null}
    </>
  );
}
