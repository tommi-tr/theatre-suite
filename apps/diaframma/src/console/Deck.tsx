import { memo, useRef, useState } from "react";
import { formatTime, useT } from "@theatre-suite/core";
import { Button, Icon, NumberField, Range, Switch, type IconName } from "@theatre-suite/ui";
import { Knob } from "../common/Knob";
import { Popover } from "../common/Popover";
import { FADE_SHAPES, freqText, shapeId, sweepCuts, type ToneSet } from "../lib/tone";
import type { DeckParams, LiveDeck } from "../lib/decks";
import { DECK_NAMES, useConsole, type Slot } from "../state/decks";
import { backToStart, fade, loopIn, loopOut, playPause, saveToTrack, setConsole, setDeckOutput, setKeepPitch, setSpeed, toggleLoop, unloadDeck } from "../state/consoleActions";
import { useDoc } from "../state/doc";
import { useSettings } from "../state/settings";
import { useUi } from "../state/ui";
import { EqCurve } from "../tone/EqCurve";
import { EqButton } from "../tone/TonePanel";
import { DeckOverview, DeckScroll, FadePad } from "./DeckWave";

export const noSpace = (e: { key: string; preventDefault: () => void }) => e.key === " " && e.preventDefault();
const secText = (v: number) => `${v.toFixed(v < 10 && v % 1 ? 1 : 0).replace(".", ",")} s`;
const pctText = (v: number) => `${(v * 100).toFixed(1).replace(/\.0$/, "").replace(".", ",")}%`;
const pctParse = (x: string) => {
  const n = Number(x.replace(",", ".").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n / 100 : null;
};
const dbShort = (v: number) => (v <= -60 ? "−∞" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(v % 1 ? 1 : 0).replace(".", ",")}`);

function stateOf(t: (k: string) => string, d: LiveDeck, slot: Slot): { text: string; cls: string } {
  if (slot.loading) return { text: t("LOADING"), cls: "" };
  if (d.failed) return { text: t("FILE NOT READABLE"), cls: "ts-pill--stop" };
  if (d.pausedByAll) return { text: t("PAUSED"), cls: "ts-pill--sb" };
  if (d.private) return { text: t("ONLY YOU"), cls: "ts-pill--pre" };
  if (d.playing) return d.fade ? { text: d.fade.to < d.fade.from ? t("FADING OUT") : t("FADING IN"), cls: "ts-pill--go" } : { text: d.loop ? t("LOOPING") : t("PLAYING"), cls: "ts-pill--go" };
  return { text: d.pos > slot.cue + 0.05 ? t("PAUSED") : t("READY"), cls: d.pos > slot.cue + 0.05 ? "ts-pill--sb" : "" };
}

function Seconds({ value, onChange, label, max = 60 }: { value: number; onChange: (v: number) => void; label: string; max?: number }) {
  return <NumberField className="mono df-dsec" value={value} text={secText(value)} label={label} min={0.1} max={max} onCommit={(v) => onChange(Math.round(v * 10) / 10)} />;
}

/** One deck. `roomy`: everything on screen; otherwise the lower part is split in three pages. */
export const Deck = memo(function Deck({ index, roomy, waves, rows, extra, target, onOpenFile }: { index: number; roomy: boolean; /** With the moving waveform too. */ waves: boolean; /** Rows shown under the knobs, always in view. */ rows: number; /** Height to spare in a tall window. */ extra: number; target: boolean; onOpenFile: (deck: number) => void }) {
  const t = useT();
  const slot = useConsole((s) => s.slots[index]);
  const live = useConsole((s) => s.live.decks[index]);
  const selected = useUi((s) => s.deck === index);
  const letter = DECK_NAMES[index];
  const locked = useDoc((s) => s.locked);
  const air = live.playing && !live.private;
  return (
    <section
      className={["df-deck", air ? "df-deck--air" : live.private ? "df-deck--pre" : live.pausedByAll ? "df-deck--held" : "", selected ? "df-deck--sel" : "", target ? "df-deck--target" : ""].join(" ")}
      data-deck={index}
      aria-label={t("Deck {deck}", { deck: letter })}
      onPointerDownCapture={() => useUi.getState().deck !== index && useUi.getState().selectDeck(index)}
    >
      {slot ? (
        <Loaded index={index} slot={slot} live={live} roomy={roomy} waves={waves} rows={rows} extra={extra} />
      ) : (
        <div className="df-deck__empty">
          <span className="df-letter df-letter--big">{letter}</span>
          <span>{locked ? t("Empty · unlock to load a track") : t("Drag a track here, or double-click it in the list")}</span>
          {!locked ? (
            <Button variant="sm" icon="folderOpen" onClick={() => onOpenFile(index)}>
              {t("Open an audio file")}
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
});

function Loaded({ index, slot, live, roomy, waves, rows, extra }: { index: number; slot: Slot; live: LiveDeck; roomy: boolean; waves: boolean; rows: number; extra: number }) {
  const t = useT();
  const letter = DECK_NAMES[index];
  const locked = useDoc((s) => s.locked);
  const loopSec = useSettings((s) => s.settings.console.loopSec);
  const waitingIn = useUi((s) => s.loopIn[index]);
  const [curve, setCurve] = useState(false);
  const [page, setPage] = useState<"tone" | "eq" | "speed">("tone");
  const { send, setCue } = useConsole.getState();
  const st = stateOf(t, live, slot);
  const air = live.playing && !live.private;
  const end = slot.out ?? live.duration;
  const left = Math.max(0, end - live.pos) / Math.max(0.1, slot.params.speed);
  const ending = air && !live.loop && left < 10;
  return (
    <>
      <header className="df-deck__head">
        <span className={air ? "df-letter df-letter--air" : "df-letter"}>{letter}</span>
        <span className="df-deck__title ts-ellipsis" title={slot.name}>
          {slot.name}
        </span>
        <span className={`ts-pill ${st.cls}`}>{st.text}</span>
        <span className="mono df-deck__time df-hideable">{formatTime(live.pos)}</span>
        <span className={ending ? "mono df-deck__left df-deck__left--ending" : "mono df-deck__left"} title={t("Time left, at this speed")}>
          {live.loop ? "∞" : formatTime(-left)}
        </span>
        <Button variant="sm" iconOnly icon="save" disabled={locked || !slot.trackId} aria-label={t("Save to track")} title={slot.trackId ? t("Save to track: writes volume, pan, equalizer, start, volume curve and loop in the cue list") : t("This file is not in the cue list")} onClick={() => saveToTrack(t, index)} onKeyDown={noSpace} />
        <Button variant="sm" iconOnly icon="x" disabled={locked || live.playing} aria-label={t("Take off the deck")} title={live.playing ? t("Stop it before taking it off the deck") : t("Take off the deck")} onClick={() => unloadDeck(t, index)} onKeyDown={noSpace} />
      </header>

      {waves ? <DeckScroll deck={index} slot={slot} height={roomy ? 62 + Math.round(extra * 0.2) : 48} editing={curve} /> : null}
      <DeckOverview deck={index} slot={slot} live={live} height={roomy ? 66 + Math.round(extra * 0.25) : waves ? 46 : 36} editing={curve} />

      <div className="df-deck__transport">
        <Button variant="sm" iconOnly icon="prevF" aria-label={t("Back to the start")} title={`${t("Back to the start")} (Shift ${letter})`} onClick={() => backToStart(index)} onKeyDown={noSpace} />
        <button type="button" className={air ? "df-dplay df-dplay--on" : "df-dplay"} disabled={slot.loading} onClick={() => playPause(index)} onKeyDown={noSpace} title={`${air ? t("Pause") : t("Play")} (${letter})`}>
          <Icon name={air ? "pauseF" : "playF"} size={14} />
          <span>{air ? t("Pause") : t("Play")}</span>
          <kbd className="df-hideable">{letter}</kbd>
        </button>
        <Button variant="sm" className="df-hideable" onClick={() => send({ op: "nudge", deck: index, by: -5 })} title={`${t("5 seconds back")} (,)`} onKeyDown={noSpace}>
          −5
        </Button>
        <Button variant="sm" className="df-hideable" onClick={() => send({ op: "nudge", deck: index, by: 5 })} title={`${t("5 seconds forward")} (.)`} onKeyDown={noSpace}>
          +5
        </Button>
        <Button variant="sm" iconOnly icon="flag" aria-label={t("Start from here")} title={t("The start point becomes the play position")} onClick={() => setCue(index, live.pos)} onKeyDown={noSpace} />
        <span className="df-dgroup" role="group" aria-label={t("Loop")}>
          <Button variant="sm" icon="repeat" on={!!live.loop} aria-pressed={!!live.loop} onClick={() => toggleLoop(index)} onKeyDown={noSpace} title={live.loop ? `${t("Loop off: the track goes on")} (L)` : `${t("Repeats the last seconds")} (L)`}>
            {roomy ? t("Loop") : null}
          </Button>
          <Seconds value={loopSec} onChange={(v) => setConsole({ loopSec: v })} label={t("Seconds of the loop")} />
          <Button variant="sm" on={waitingIn !== null} onClick={() => loopIn(index)} onKeyDown={noSpace} title={`${t("The loop starts here")} (I)`}>
            IN
          </Button>
          <Button variant="sm" onClick={() => loopOut(t, index)} onKeyDown={noSpace} title={`${t("The loop ends here")} (O)`}>
            OUT
          </Button>
        </span>
        <span className="ts-spacer" />
        <Button variant="sm" iconOnly icon="pencil" on={curve} aria-pressed={curve} aria-label={t("Draw the volume")} title={t("Draw the volume on the wave: fades and levels, with the curve you want")} onClick={() => setCurve(!curve)} onKeyDown={noSpace} />
      </div>

      {roomy ? (
        <>
          <div className="df-deck__desk">
            <ToneCurve index={index} slot={slot} height={132 + Math.round(extra * 0.42)} />
            <div className="df-deck__right">
              <Knobs index={index} slot={slot} size={40 + Math.round(extra * 0.06)} />
              <ToneBar index={index} slot={slot} />
            </div>
          </div>
          <SpeedRow index={index} slot={slot} />
          <FadeRow index={index} live={live} />
        </>
      ) : (
        <>
        <div className="df-deck__pages">
          <div className="df-deck__tabs" role="tablist">
            {(
              [
                ["tone", "gauge", "Knobs"],
                ["eq", "sliders", "Equalizer"],
                ["speed", "fadeOut", "Fades and speed"],
              ] as [typeof page, IconName, string][]
            )
              .filter(([id]) => rows < 2 || id !== "speed")
              .map(([id, icon, name]) => (
              <button key={id} type="button" role="tab" aria-selected={page === id} aria-label={t(name)} title={t(name)} className={page === id ? "df-dtab df-dtab--on" : "df-dtab"} onClick={() => setPage(id)} onKeyDown={noSpace}>
                <Icon name={icon} size={13} />
              </button>
            ))}
          </div>
          {page === "tone" ? (
            rows === 1 || rows === 3 ? (
              <div className="df-deck__right">
                <Knobs index={index} slot={slot} />
                <ToneBar index={index} slot={slot} />
              </div>
            ) : (
              <Knobs index={index} slot={slot} />
            )
          ) : null}
          {page === "eq" ? (
            <div className="df-deck__right">
              <ToneCurve index={index} slot={slot} height={waves ? 78 : 50} />
              <ToneBar index={index} slot={slot} />
            </div>
          ) : null}
          {page === "speed" && rows < 2 ? (
            <div className="df-deck__right">
              <SpeedRow index={index} slot={slot} />
              <FadeRow index={index} live={live} />
            </div>
          ) : null}
        </div>
        {rows > 1 ? (
          <>
            <SpeedRow index={index} slot={slot} />
            <FadeRow index={index} live={live} />
          </>
        ) : null}
        </>
      )}
    </>
  );
}

const changeTone = (index: number) => (patch: Partial<ToneSet>) => Object.keys(patch).length && useConsole.getState().setParams(index, patch);

/** Equalizer of the deck, over the live spectrum. */
function ToneCurve({ index, slot, height }: { index: number; slot: Slot; height: number }) {
  const spectrum = useConsole((s) => (s.live.decks[index].playing ? s.live.spectrum : null));
  const selected = useUi((s) => s.deck === index);
  return <EqCurve small value={slot.params} onChange={changeTone(index)} spectrum={selected ? spectrum : null} height={height} />;
}

/** The ready-made sounds (with the large equalizer) and the output of the deck. */
function ToneBar({ index, slot }: { index: number; slot: Slot }) {
  const t = useT();
  const selected = useUi((s) => s.deck === index);
  const spectrum = useConsole((s) => (selected ? s.live.spectrum : null));
  const p = slot.params;
  return (
    <div className="df-deck__eqbar">
      <EqButton value={p} onChange={changeTone(index)} spectrum={spectrum} className="df-deck__eqbtn" />
      <OutputPick index={index} value={p.output} label={t("Output of deck {deck}", { deck: DECK_NAMES[index] })} />
    </div>
  );
}

function OutputPick({ index, value, label }: { index: number; value: string | null; label: string }) {
  const t = useT();
  const devices = useUi((s) => s.devices);
  const locked = useDoc((s) => s.locked);
  const out = useConsole((s) => s.live.outputs.find((o) => !o.prelisten && o.name === value));
  const wrong = value !== null && !!out && !out.ready && !!out.error;
  return (
    <label className={wrong ? "df-outpick df-outpick--wrong" : "df-outpick"} title={wrong ? t("This output is not connected: the deck cannot be heard") : t("Where this deck is heard")}>
      <Icon name={wrong ? "alert" : "speaker"} size={12} />
      <select
        className="df-inline-select"
        value={value ?? ""}
        disabled={locked}
        aria-label={label}
        onFocus={() => useUi.getState().refreshDevices()}
        onChange={(e) => {
          setDeckOutput(index, e.currentTarget.value || null);
          e.currentTarget.blur();
        }}
      >
        <option value="">{t("Main output")}</option>
        {devices.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
        {value && !devices.includes(value) ? <option value={value}>{value}</option> : null}
      </select>
    </label>
  );
}

function Knobs({ index, slot, size = 34 }: { index: number; slot: Slot; size?: number }) {
  const t = useT();
  const p = slot.params;
  const letter = DECK_NAMES[index];
  const set = (patch: Partial<DeckParams>) => useConsole.getState().setParams(index, patch);
  const label = (name: string) => `${t(name)} · ${t("Deck {deck}", { deck: letter })}`;
  const kill = (k: "low" | "mid" | "high", name: string) => (
    <Knob
      size={size}
      label={label(name)}
      name={t(name)}
      value={p[k]}
      min={-60}
      max={12}
      step={0.5}
      curve={2}
      text={dbShort(p[k])}
      off={p[k] <= -60}
      title={t("Drag up and down · click the name: takes this part away, again: gives it back")}
      onName={() => set({ [k]: p[k] <= -60 ? 0 : -60 })}
      onChange={(v) => set({ [k]: v })}
    />
  );
  const cuts = sweepCuts(p.sweep);
  return (
    <div className="df-knobs">
      <Knob size={size} label={label("Gain")} name={t("Gain")} value={p.gainDb} min={-20} max={20} step={0.5} text={dbShort(p.gainDb)} title={t("Evens out tracks that are too quiet or too loud, before the fader")} onChange={(gainDb) => set({ gainDb })} />
      {kill("low", "Low")}
      {kill("mid", "Mid")}
      {kill("high", "High")}
      <Knob
      size={size}
        label={label("Filter")}
        name={t("Filter")}
        value={p.sweep}
        min={-1}
        max={1}
        step={0.01}
        text={cuts.lowCut ? `> ${freqText(cuts.lowCut)}` : cuts.highCut ? `< ${freqText(cuts.highCut)}` : t("off")}
        title={t("To the left the sound gets darker, to the right thinner")}
        onChange={(sweep) => set({ sweep })}
      />
      <Knob size={size} label={label("Pan")} name={t("Pan")} value={p.pan} min={-1} max={1} step={0.02} text={Math.abs(p.pan) < 0.01 ? "C" : `${p.pan < 0 ? "L" : "R"} ${Math.round(Math.abs(p.pan) * 100)}`} title={t("Left or right speaker")} onChange={(pan) => set({ pan })} />
    </div>
  );
}

function SpeedRow({ index, slot }: { index: number; slot: Slot }) {
  const t = useT();
  const v = slot.params.speed;
  return (
    <div className="df-drow">
      <span className="df-drow__label">{t("Speed")}</span>
      <Button variant="sm" onClick={() => setSpeed(index, v - 0.01)} title={`${t("Slower")} (−)`} aria-label={t("Slower")} onKeyDown={noSpace}>
        −
      </Button>
      <Range label={t("Speed of deck {deck}", { deck: DECK_NAMES[index] })} value={Math.round(v * 1000)} min={500} max={1500} step={5} width={0} onChange={(x) => setSpeed(index, x / 1000)} />
      <Button variant="sm" onClick={() => setSpeed(index, v + 0.01)} title={`${t("Faster")} (+)`} aria-label={t("Faster")} onKeyDown={noSpace}>
        +
      </Button>
      <NumberField className="mono df-dval" value={v} text={pctText(v)} label={t("Speed of deck {deck}", { deck: DECK_NAMES[index] })} min={0.5} max={1.5} parse={pctParse} onCommit={(x) => setSpeed(index, x)} />
      <Button variant="sm" iconOnly icon="reset" disabled={v === 1} aria-label={t("Back to 100%")} title={`${t("Back to 100%")} (0)`} onClick={() => setSpeed(index, 1)} onKeyDown={noSpace} />
      <label className="df-drow__switch" title={t("On: only the speed changes. Off: the voice gets lower or higher, like a record")}>
        <span>{t("Keep pitch")}</span>
        <Switch checked={slot.params.keepPitch} onChange={(on) => setKeepPitch(index, on)} label={t("Keep pitch")} />
      </label>
    </div>
  );
}

function FadeRow({ index, live }: { index: number; live: LiveDeck }) {
  const t = useT();
  const c = useSettings((s) => s.settings.console);
  const air = live.playing && !live.private;
  const f = live.fade;
  return (
    <div className="df-drow">
      <span className="df-drow__label">{t("Fade")}</span>
      <Button variant="sm" icon="fadeIn" disabled={air && live.level >= 0.999 && !f} onClick={() => fade(index, "in")} title={`${t("Starts from silence, or comes back to full volume")} (F)`} onKeyDown={noSpace}>
        {t("In")}
      </Button>
      <Button variant="sm" icon="fadeOut" disabled={!air} onClick={() => fade(index, "out")} title={`${t("Fades out and stops · again: at once")} (Shift F)`} onKeyDown={noSpace}>
        {t("Out")}
      </Button>
      <span className="df-dgroup">
        <Button variant="sm" disabled={!air} onClick={() => fade(index, "level")} title={t("Goes to this level and stays there")} onKeyDown={noSpace}>
          {t("To")}
        </Button>
        <NumberField className="mono df-dsec" value={c.fadeTo} text={pctText(c.fadeTo)} label={t("Level of the fade")} min={0} max={1} parse={pctParse} onCommit={(v) => setConsole({ fadeTo: v })} />
      </span>
      <Seconds value={c.fadeSec} onChange={(v) => setConsole({ fadeSec: v })} label={t("Seconds of the fade")} max={120} />
      <ShapeButton />
      {f ? (
        <Button variant="sm" iconOnly icon="x" aria-label={t("Cancel the fade")} title={t("Cancel the fade: back to full volume")} onClick={() => useConsole.getState().send({ op: "fadeCancel", deck: index })} onKeyDown={noSpace} />
      ) : null}
    </div>
  );
}

/** The curve of the fades: four ready, or bent by hand. It also bends the fades that are running. */
export function ShapeButton() {
  const t = useT();
  const shape = useSettings((s) => s.settings.console.fadeShape);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const change = (s: { soft: boolean; bend: number }) => {
    setConsole({ fadeShape: s });
    const { live, send } = useConsole.getState();
    live.decks.forEach((d, deck) => d.fade && send({ op: "fadeEdit", deck, soft: s.soft, bend: s.bend }));
  };
  const cur = shapeId(shape);
  return (
    <>
      <button ref={ref} type="button" className={open ? "df-shapebtn df-shapebtn--on" : "df-shapebtn"} aria-expanded={open} aria-label={t("Shape of the fade")} title={`${t("Shape of the fade")}: ${cur ? t(FADE_SHAPES.find((x) => x.id === cur)!.name) : t("bent by hand")}`} onClick={() => setOpen(!open)} onKeyDown={noSpace}>
        <ShapeIcon {...shape} />
      </button>
      {open ? (
        <Popover anchor={ref} onClose={() => setOpen(false)} width={300} label={t("Shape of the fade")}>
          <div className="df-shapes">
            <FadePad {...shape} onChange={change} width={274} height={96} />
            <p className="df-tone__hint">{t("Drag the line to bend it. It also bends the fade that is running.")}</p>
            <div className="df-shapes__list">
              {FADE_SHAPES.map((s) => (
                <button key={s.id} type="button" className={cur === s.id ? "df-preset df-preset--on" : "df-preset"} aria-pressed={cur === s.id} onClick={() => change(s.shape)}>
                  <ShapeIcon {...s.shape} />
                  {t(s.name)}
                </button>
              ))}
            </div>
          </div>
        </Popover>
      ) : null}
    </>
  );
}

function ShapeIcon({ soft, bend }: { soft: boolean; bend: number }) {
  const w = 26;
  const h = 14;
  const d = Array.from({ length: 15 }, (_, i) => {
    const u = i / 14;
    const x = u ** (4 ** -bend);
    const y = soft ? x * x * (3 - 2 * x) : x;
    return `${i ? "L" : "M"}${(1 + u * (w - 2)).toFixed(1)} ${(1.5 + y * (h - 3)).toFixed(1)}`;
  }).join("");
  return (
    <svg width={w} height={h} aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
    </svg>
  );
}

