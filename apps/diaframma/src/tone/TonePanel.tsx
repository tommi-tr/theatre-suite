import { useRef, useState } from "react";
import { uid, useT } from "@theatre-suite/core";
import { Button, Icon, Label, NumberField, Range, Switch } from "@theatre-suite/ui";
import { Popover } from "../common/Popover";
import { EQ_MAX_DB, PRESETS, flatTone, freqText, freqsOf, isFlat, sameTone, type ToneSet } from "../lib/tone";
import { useSettings } from "../state/settings";
import type { Eq } from "../state/types";
import { EqCurve, type TonePhase } from "./EqCurve";

export interface ToneProps {
  value: ToneSet;
  onChange: (patch: Partial<ToneSet>, phase: TonePhase) => void;
  spectrum?: number[] | null;
}

const copy = (s: ToneSet): ToneSet => ({ eq: [...s.eq] as Eq, eqFreqs: s.eqFreqs ? ([...s.eqFreqs] as Eq) : null, tone: { ...s.tone } });

/** The name of the ready-made sound that is on, or null. */
export function usePresetName(value: ToneSet): { name: string | null; flat: boolean } {
  const t = useT();
  const own = useSettings((s) => s.settings.tonePresets);
  const flat = isFlat(value);
  if (flat) return { name: null, flat };
  const mine = own.find((p) => sameTone(p.set, value));
  if (mine) return { name: mine.name, flat };
  const ready = PRESETS.find((p) => sameTone(p.set, value));
  return { name: ready ? t(ready.name) : null, flat };
}

/** The ready-made sounds, the user's own ones, and "Save this sound". */
export function PresetChips({ value, onChange }: ToneProps) {
  const t = useT();
  const own = useSettings((s) => s.settings.tonePresets);
  const [naming, setNaming] = useState<string | null>(null);
  const flat = isFlat(value);
  const save = () => {
    const name = (naming ?? "").trim().slice(0, 40);
    setNaming(null);
    if (!name) return;
    const st = useSettings.getState();
    const rest = st.settings.tonePresets.filter((p) => p.name.toLowerCase() !== name.toLowerCase());
    st.update({ tonePresets: [...rest, { id: uid(), name, set: copy(value) }] });
  };
  const known = own.some((p) => sameTone(p.set, value)) || PRESETS.some((p) => sameTone(p.set, value));
  return (
    <div className="df-presets" role="group" aria-label={t("Ready-made sounds")}>
      <button type="button" className={flat ? "df-preset df-preset--on" : "df-preset"} aria-pressed={flat} onClick={() => onChange(flatTone(), "start")}>
        {t("Flat")}
      </button>
      {PRESETS.map((p) => {
        const on = !flat && sameTone(p.set, value);
        return (
          <button key={p.id} type="button" className={on ? "df-preset df-preset--on" : "df-preset"} aria-pressed={on} title={t(p.hint ?? p.name)} onClick={() => onChange(copy(p.set), "start")}>
            {t(p.name)}
          </button>
        );
      })}
      {own.map((p) => {
        const on = !flat && sameTone(p.set, value);
        return (
          <span key={p.id} className={on ? "df-preset df-preset--own df-preset--on" : "df-preset df-preset--own"}>
            <button type="button" aria-pressed={on} title={t("Your own sound")} onClick={() => onChange(copy(p.set), "start")}>
              {p.name}
            </button>
            <button
              type="button"
              className="df-preset__x"
              aria-label={t("Delete “{name}”", { name: p.name })}
              title={t("Delete “{name}”", { name: p.name })}
              onClick={() => useSettings.getState().update({ tonePresets: own.filter((x) => x.id !== p.id) })}
            >
              <Icon name="x" size={9} />
            </button>
          </span>
        );
      })}
      {naming !== null ? (
        <input
          className="ts-input df-preset__name"
          autoFocus
          maxLength={40}
          value={naming}
          placeholder={t("Name, then Enter")}
          aria-label={t("Name of the sound")}
          onChange={(e) => setNaming(e.currentTarget.value)}
          onBlur={save}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") save();
            if (e.key === "Escape") setNaming(null);
          }}
        />
      ) : !flat && !known ? (
        <button type="button" className="df-preset df-preset--save" onClick={() => setNaming("")}>
          <Icon name="plus" size={10} />
          {t("Save this sound")}
        </button>
      ) : null}
    </div>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const pctParse = (x: string) => {
  const n = Number(x.replace(",", ".").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n / 100 : null;
};
const db1 = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1).replace(".", ",")}`;

/** The whole equalizer: curve, ready-made sounds, numbers to type, mono, echo and distortion. */
export function TonePanel({ value, onChange, spectrum }: ToneProps) {
  const t = useT();
  const f = freqsOf(value);
  const setBand = (i: number, gain: number | null, hz: number | null) => {
    const eq = [...value.eq] as Eq;
    if (gain !== null) eq[i] = Math.round(gain * 2) / 2;
    if (hz === null) return onChange({ eq }, "start");
    const freqs = [...f] as Eq;
    freqs[i] = Math.round(hz);
    onChange({ eq, eqFreqs: freqs }, "start");
  };
  const tone = (patch: Partial<ToneSet["tone"]>, phase: TonePhase = "start") => onChange({ tone: { ...value.tone, ...patch } }, phase);
  return (
    <div className="df-tone">
      <PresetChips value={value} onChange={onChange} />
      <EqCurve value={value} onChange={onChange} spectrum={spectrum} height={190} />
      <div className="df-tone__bands">
        {f.map((hz, i) => (
          <div key={i} className="df-tone__band">
            <NumberField className="mono df-tone__num" value={value.eq[i]} text={`${db1(value.eq[i])} dB`} label={`${t("Point {n}", { n: i + 1 })} · dB`} min={-EQ_MAX_DB} max={EQ_MAX_DB} onCommit={(v) => setBand(i, v, null)} />
            <NumberField
              className="mono df-tone__num df-tone__num--hz"
              value={hz}
              text={freqText(hz)}
              label={`${t("Point {n}", { n: i + 1 })} · Hz`}
              min={i > 0 ? f[i - 1] * 1.12 : 20}
              max={i < 4 ? f[i + 1] / 1.12 : 20000}
              onCommit={(v) => setBand(i, null, v)}
            />
          </div>
        ))}
      </div>
      <div className="df-tone__more">
        <span className="df-tone__ctl" title={t("The echo of a room around the sound")}>
          <Label>{t("Echo")}</Label>
          <Range label={t("Echo")} value={Math.round(value.tone.room * 100)} min={0} max={100} width={90} onChange={(v) => tone({ room: v / 100 }, "move")} />
          <NumberField className="mono df-tone__num" value={value.tone.room} text={pct(value.tone.room)} label={t("Echo")} min={0} max={1} parse={pctParse} onCommit={(v) => tone({ room: v })} />
        </span>
        <span className="df-tone__ctl" title={t("Like a small worn loudspeaker")}>
          <Label>{t("Distortion")}</Label>
          <Range label={t("Distortion")} value={Math.round(value.tone.drive * 100)} min={0} max={100} width={90} onChange={(v) => tone({ drive: v / 100 }, "move")} />
          <NumberField className="mono df-tone__num" value={value.tone.drive} text={pct(value.tone.drive)} label={t("Distortion")} min={0} max={1} parse={pctParse} onCommit={(v) => tone({ drive: v })} />
        </span>
        <span className="ts-spacer" />
        <label className="df-tone__ctl" title={t("The same sound from both speakers")}>
          <Label>{t("Mono")}</Label>
          <Switch checked={value.tone.mono} onChange={(v) => tone({ mono: v })} label={t("Mono")} />
        </label>
      </div>
      <p className="df-tone__hint">{t("Drag the points: sideways the frequency, up and down how much. Drag the two edges inwards to cut lows or highs. Double-click: back to zero.")}</p>
    </div>
  );
}

/** "Equalizer" button: lit when it changes the sound, with the name of the ready-made sound; opens the whole panel. */
export function EqButton({ value, onChange, spectrum, onOpen, className, disabled, short }: ToneProps & { onOpen?: (open: boolean) => void; className?: string; disabled?: boolean; short?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const { name, flat } = usePresetName(value);
  const toggle = (v: boolean) => {
    setOpen(v);
    onOpen?.(v);
  };
  return (
    <span ref={ref} className={className} style={{ display: "inline-flex", minWidth: 0 }}>
      <Button variant="sm" icon="sliders" on={!flat} aria-expanded={open} disabled={disabled} title={t("Equalizer: ready-made sounds and curve")} onClick={() => toggle(!open)} onKeyDown={(e) => e.key === " " && e.preventDefault()}>
        <span className="ts-ellipsis">{name ?? (short ? "EQ" : t("Equalizer"))}</span>
      </Button>
      {open ? (
        <Popover anchor={ref} onClose={() => toggle(false)} width={560} label={t("Equalizer")}>
          <TonePanel value={value} onChange={onChange} spectrum={spectrum} />
        </Popover>
      ) : null}
    </span>
  );
}
