import { useEffect, useRef } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Icon, NumberField, Range, VFader, registerWheel } from "@theatre-suite/ui";
import { LevelMeter } from "../common/Meter";
import { crossGains, type CrossLaw, type Side } from "../lib/decks";
import { dbLabel, dbToPos, posToDb } from "../lib/tone";
import { DECK_NAMES, useConsole } from "../state/decks";
import { autoCross, setConsole, setCross, setDeckSide, togglePrelisten } from "../state/consoleActions";
import { useDoc } from "../state/doc";
import { useSettings } from "../state/settings";
import { useUi } from "../state/ui";
import { noSpace } from "./Deck";

const NEXT_SIDE: Record<Side, Side> = { a: "thru", thru: "b", b: "a" };

/** The centre of the Console: faders and meters, crossfader, main volume and headphones. */
export function Mixer({ decks, faderHeight }: { decks: number; faderHeight: number }) {
  const t = useT();
  const order = decks === 4 ? [0, 2, 3, 1] : [0, 1];
  return (
    <section className="df-mixer" aria-label={t("Mixer")}>
      <div className={decks === 4 ? "df-mixer__strips df-mixer__strips--4" : "df-mixer__strips"}>
        {order.map((i) => (
          <Strip key={i} index={i} height={faderHeight} />
        ))}
      </div>
      <Cross decks={decks} />
      <Main />
      <Headphones />
    </section>
  );
}

function Strip({ index, height }: { index: number; height: number }) {
  const t = useT();
  const slot = useConsole((s) => s.slots[index]);
  const live = useConsole((s) => s.live.decks[index]);
  const side = useSettings((s) => s.settings.console.sides[index]);
  const letter = DECK_NAMES[index];
  const db = slot?.params.volumeDb ?? 0;
  const set = (v: number) => useConsole.getState().setParams(index, { volumeDb: Math.max(-60, Math.min(10, v)) });
  const sideText = side === "a" ? t("on the left of the crossfader") : side === "b" ? t("on the right of the crossfader") : t("not on the crossfader: always heard");
  const label = `${t("Volume")} · ${t("Deck {deck}", { deck: letter })}`;
  return (
    <div className="df-strip">
      <span className={live.playing && !live.private ? "df-letter df-letter--air" : "df-letter"}>{letter}</span>
      <div className="df-strip__body">
        <LevelMeter peaks={live.peak} />
        <VFader label={label} value={db} min={-60} max={10} zero={0} step={0.5} height={height} disabled={!slot} onChange={set} onReset={() => set(0)} />
      </div>
      <NumberField className="mono df-strip__val" value={db} text={dbLabel(db)} label={label} min={-60} max={10} disabled={!slot} onCommit={set} />
      <div className="df-strip__foot">
      <button
        type="button"
        className={`df-side df-side--${side}`}
        onClick={() => setDeckSide(index, NEXT_SIDE[side])}
        onKeyDown={noSpace}
        title={`${t("Deck {deck}", { deck: letter })}: ${sideText}. ${t("Click to change")}`}
        aria-label={`${t("Deck {deck}", { deck: letter })}: ${sideText}`}
      >
        <i />
        <i />
        <i />
      </button>
      <button
        type="button"
        className={live.prelisten ? "df-pre df-pre--on" : "df-pre"}
        disabled={!slot}
        aria-pressed={live.prelisten}
        aria-label={`${t("Pre-listen")} · ${t("Deck {deck}", { deck: letter })}`}
        onClick={() => togglePrelisten(t, index)}
        onKeyDown={noSpace}
        title={`${t("Pre-listen: only in your headphones, before the fader")} (H)`}
      >
        <Icon name="headphones" size={14} />
      </button>
      </div>
    </div>
  );
}

const LAWS: { id: CrossLaw; name: string }[] = [
  { id: "smooth", name: "Even (for music)" },
  { id: "linear", name: "Straight" },
  { id: "full", name: "Both full in the middle" },
  { id: "cut", name: "Sharp cut" },
];

function Cross({ decks }: { decks: number }) {
  const t = useT();
  const cross = useConsole((s) => s.live.cross);
  const to = useConsole((s) => s.live.crossTo);
  const left = useConsole((s) => s.live.crossLeft);
  const c = useSettings((s) => s.settings.console);
  const ref = useRef<HTMLDivElement>(null);
  const holding = useRef(false);
  const names = (side: Side) =>
    Array.from({ length: decks }, (_, i) => i)
      .filter((i) => c.sides[i] === side)
      .map((i) => DECK_NAMES[i])
      .join(" ") || "—";
  const at = useRef(cross);
  at.current = cross;
  useEffect(() => registerWheel(ref.current, (steps, fine) => setCross(at.current + steps * (fine ? 0.02 : 0.06))), []);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = ref.current!.getBoundingClientRect();
    const v = ((e.clientX - r.left - 11) / (r.width - 22)) * 2 - 1;
    setCross(Math.abs(v) < 0.04 ? 0 : v);
  };
  const pos = (cross + 1) / 2;
  const [ga, gb] = crossGains(c.law, cross);
  return (
    <div className="df-crossbox">
      <div className="df-crossbox__names">
        <b style={{ opacity: 0.35 + ga * 0.65 }}>{names("a")}</b>
        <select className="df-inline-select" value={c.law} aria-label={t("Curve of the crossfader")} title={t("Curve of the crossfader")} onChange={(e) => (setConsole({ law: e.currentTarget.value as CrossLaw }), e.currentTarget.blur())}>
          {LAWS.map((l) => (
            <option key={l.id} value={l.id}>
              {t(l.name)}
            </option>
          ))}
        </select>
        <b style={{ opacity: 0.35 + gb * 0.65 }}>{names("b")}</b>
      </div>
      <div
        ref={ref}
        className={to !== null ? "df-xfader df-xfader--auto" : "df-xfader"}
        role="slider"
        tabIndex={0}
        aria-label={t("Crossfader")}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round(cross * 100)}
        title={`${t("Crossfader: drag from one side to the other · double-click: centre")} (← →)`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          holding.current = true;
          move(e);
        }}
        onPointerMove={(e) => holding.current && move(e)}
        onPointerUp={() => (holding.current = false)}
        onPointerCancel={() => (holding.current = false)}
        onDoubleClick={() => setCross(0)}
      >
        <span className="df-xfader__track" />
        <span className="df-xfader__mid" />
        <span className="df-xfader__cap" style={{ left: `calc(${(pos * 100).toFixed(2)}% - ${(pos * 22).toFixed(1)}px)` }} />
      </div>
      <div className="df-crossbox__auto">
        <Button variant="sm" icon="chevLeft" on={to === -1} disabled={to !== -1 && cross <= -0.999} onClick={() => autoCross(-1)} onKeyDown={noSpace} title={`${t("Crossfades by itself to this side: starts the deck that waits there and pauses the other at the end · again: stops where it is")} (X)`}>
          {names("a")}
        </Button>
        <NumberField className="mono df-dsec" value={c.crossSec} text={to !== null ? `${left.toFixed(1).replace(".", ",")} s` : `${String(c.crossSec).replace(".", ",")} s`} label={t("Seconds of the crossfade")} min={0.1} max={60} onCommit={(v) => setConsole({ crossSec: Math.round(v * 10) / 10 })} />
        <Button variant="sm" on={to === 1} disabled={to !== 1 && cross >= 0.999} onClick={() => autoCross(1)} onKeyDown={noSpace} title={`${t("Crossfades by itself to this side: starts the deck that waits there and pauses the other at the end · again: stops where it is")} (X)`}>
          {names("b")}
          <Icon name="chevRight" size={13} />
        </Button>
      </div>
    </div>
  );
}

function Main() {
  const t = useT();
  const db = useSettings((s) => s.settings.mainDb);
  const peaks = useConsole((s) => s.live.main);
  const set = (v: number) => useSettings.getState().update({ mainDb: Math.max(-60, Math.min(10, v)) });
  return (
    <div className="df-mixrow" title={t("Main volume: the same as in Show mode (double-click: 0 dB)")} onDoubleClick={() => set(0)}>
      <Icon name="volume" size={13} />
      <span className="df-mixrow__name">{t("Main")}</span>
      <div className="df-mixrow__fader">
        <Range label={t("Main volume")} value={Math.round(dbToPos(db))} min={0} max={100} width={0} onChange={(p) => set(posToDb(p))} />
        <LevelMeter peaks={peaks} vertical={false} />
      </div>
      <NumberField className="mono df-dval" value={db} text={dbLabel(db)} label={t("Main volume")} min={-60} max={10} onCommit={set} />
    </div>
  );
}

function Headphones() {
  const t = useT();
  const device = useSettings((s) => s.settings.prelistenDevice);
  const db = useSettings((s) => s.settings.prelistenDb);
  const main = useSettings((s) => s.settings.outputDevice);
  const devices = useUi((s) => s.devices);
  const locked = useDoc((s) => s.locked);
  const out = useConsole((s) => s.live.outputs.find((o) => o.prelisten));
  const peak = useConsole((s) => s.live.decks.reduce((m, d) => (d.prelisten ? Math.max(m, d.peakPre) : m), 0));
  const set = (v: number) => useSettings.getState().update({ prelistenDb: Math.max(-60, Math.min(10, v)) });
  const same = !!device && device === main;
  const problem = same ? t("Same output as the room: everyone would hear it") : out?.error ? t("The headphones output is not connected") : null;
  return (
    <div className="df-phones">
      <label className={problem ? "df-outpick df-outpick--wrong" : "df-outpick"} title={problem ?? t("Where you pre-listen: an output only you hear, for example headphones")}>
        <Icon name={problem ? "alert" : "headphones"} size={13} />
        <select
          className="df-inline-select"
          value={device ?? ""}
          disabled={locked}
          aria-label={t("Headphones output")}
          onFocus={() => useUi.getState().refreshDevices()}
          onChange={(e) => {
            useSettings.getState().update({ prelistenDevice: e.currentTarget.value || null });
            e.currentTarget.blur();
          }}
        >
          <option value="">{t("Choose the headphones…")}</option>
          {devices.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
          {device && !devices.includes(device) ? <option value={device}>{device}</option> : null}
        </select>
      </label>
      {device ? (
        <div className="df-mixrow" onDoubleClick={() => set(0)}>
          <span className="df-mixrow__name">{t("Level")}</span>
          <div className="df-mixrow__fader">
            <Range label={t("Volume of the headphones")} value={Math.round(dbToPos(db))} min={0} max={100} width={0} onChange={(p) => set(posToDb(p))} />
            <LevelMeter peaks={[peak]} vertical={false} tone="pre" />
          </div>
          <NumberField className="mono df-dval" value={db} text={dbLabel(db)} label={t("Volume of the headphones")} min={-60} max={10} onCommit={set} />
        </div>
      ) : null}
      {problem ? <span className="df-phones__warn">{problem}</span> : null}
    </div>
  );
}
