import { useState, type ReactNode } from "react";
import { Icon, NumberField, Range, type IconName } from "@theatre-suite/ui";
import { useLang } from "@theatre-suite/core";
import { create } from "zustand";

/** Which sections of the panel are open, remembered while the app is open. */
const useOpen = create<Record<string, boolean>>(() => ({}));

export function Section({ id, title, icon, note, open: initial = true, children }: { id: string; title: string; icon?: IconName; /** What is set in it, seen when it is closed. */ note?: string; open?: boolean; children: ReactNode }) {
  const open = useOpen((s) => s[id] ?? initial);
  return (
    <section className="vd-sec">
      <button type="button" className="vd-sec__head" aria-expanded={open} onClick={() => useOpen.setState({ [id]: !open })}>
        {icon ? <Icon name={icon} size={14} /> : null}
        <span>{title}</span>
        {!open && note ? <span className="vd-sec__note ts-ellipsis">{note}</span> : null}
        <span className="ts-spacer" />
        <Icon name={open ? "chevUp" : "chevDown"} size={13} />
      </button>
      {open ? <div className="vd-sec__body">{children}</div> : null}
    </section>
  );
}

export function Row({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="vd-field" title={hint}>
      <span className="vd-field__label">{label}</span>
      <span className="vd-field__ctl">{children}</span>
    </div>
  );
}

/** A slider with its value, that can also be typed. A double click on the slider goes back to `def`. */
export function Slide({ label, value, min, max, step = 1, def, unit = "", digits, onChange, disabled }: { label: string; value: number; min: number; max: number; step?: number; def?: number; unit?: string; digits?: number; onChange: (v: number) => void; disabled?: boolean }) {
  const lang = useLang();
  const d = digits ?? (step < 0.1 ? 2 : step < 1 ? 1 : 0);
  const text = `${value.toLocaleString(lang === "it" ? "it-IT" : "en-GB", { minimumFractionDigits: 0, maximumFractionDigits: d })}${unit}`;
  return (
    <Row label={label}>
      <span className="vd-slide" onDoubleClick={() => def !== undefined && !disabled && onChange(def)}>
        <Range label={label} value={value} min={min} max={max} step={step} width={128} disabled={disabled} onChange={onChange} />
      </span>
      <NumberField className="vd-slide__n" label={label} value={value} text={text} min={min} max={max} disabled={disabled} onCommit={onChange} />
    </Row>
  );
}

/** Seconds, typed: "1,5 s". `null` shows `none`. */
export function Seconds({ label, value, min = 0, max = 60, onChange, none }: { label: string; value: number | null; min?: number; max?: number; onChange: (v: number) => void; none?: string }) {
  const lang = useLang();
  return <NumberField className="vd-num" label={label} value={value} text={value === null ? (none ?? "–") : `${value.toLocaleString(lang === "it" ? "it-IT" : "en-GB", { maximumFractionDigits: 2 })} s`} min={min} max={max} onCommit={onChange} />;
}

/** A colour: the system picker, and its code to type or paste. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const v = (draft ?? "").trim().replace(/^#?/, "#");
    if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toUpperCase());
    setDraft(null);
  };
  return (
    <span className="vd-color">
      <input type="color" aria-label={label} value={value.slice(0, 7)} onChange={(e) => onChange(e.currentTarget.value.toUpperCase())} />
      <input className="ts-input" aria-label={label} value={draft ?? value} maxLength={7} onChange={(e) => setDraft(e.currentTarget.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
    </span>
  );
}
