import { useEffect, useState, type CSSProperties } from "react";
import { useT } from "@theatre-suite/core";
import { systemFonts } from "../lib/api";
import { FONT_LABELS } from "../format/css";
import type { FontKey } from "../format/model";

let cache: Promise<string[]> | null = null;

/** The fonts installed on the computer (read once). */
export function useSystemFonts(): string[] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    cache ??= systemFonts().catch(() => []);
    let alive = true;
    cache.then((l) => alive && setList(l));
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

const OWN: FontKey[] = ["serif", "sans", "mono"];

/** Choice of a typeface: Bardo's three, then every font installed on the computer. */
export function FontSelect({ value, onChange, label, style, placeholder }: { value: string; onChange: (v: string) => void; label: string; style?: CSSProperties; placeholder?: string }) {
  const t = useT();
  const fonts = useSystemFonts();
  const known = !value || OWN.includes(value as FontKey) || fonts.includes(value);
  return (
    <select className="ts-input bd-select" style={style} aria-label={label} title={label} value={value} onChange={(e) => e.currentTarget.value && onChange(e.currentTarget.value)}>
      {placeholder !== undefined ? (
        <option value="" disabled>
          {placeholder}
        </option>
      ) : null}
      <optgroup label={t("Bardo's typefaces")}>
        {OWN.map((k) => (
          <option key={k} value={k}>
            {FONT_LABELS[k]}
          </option>
        ))}
      </optgroup>
      {!known ? (
        <optgroup label={t("Not installed on this computer")}>
          <option value={value}>{value}</option>
        </optgroup>
      ) : null}
      {fonts.length ? (
        <optgroup label={t("Installed on this computer")}>
          {fonts.map((f) => (
            <option key={f} value={f} style={{ fontFamily: `'${f}'` }}>
              {f}
            </option>
          ))}
        </optgroup>
      ) : null}
    </select>
  );
}
