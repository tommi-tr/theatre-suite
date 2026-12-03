import { useT } from "@theatre-suite/core";

/** Base colours of the palette (columns), as in a word processor. */
const BASE = ["#000000", "#44546a", "#4472c4", "#ed7d31", "#a5a5a5", "#ffc000", "#5b9bd5", "#70ad47", "#7a2e12", "#7030a0"];
const STANDARD = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];

function mix(hex: string, with_: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (with_ - c) * amount));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Five shades of each base colour: lighter and darker. */
function shades(hex: string): string[] {
  return [mix(hex, 255, 0.8), mix(hex, 255, 0.6), mix(hex, 255, 0.4), mix(hex, 0, 0.25), mix(hex, 0, 0.5)];
}

const GREYS = ["#ffffff", "#f2f2f2", "#d9d9d9", "#bfbfbf", "#a6a6a6", "#808080"];

/**
 * Every colour, like Word: a palette of shades, the standard colours, the
 * recent ones and "More colours…" (any colour, with the system colour window).
 */
export function ColorPicker({ value, onPick, auto, autoLabel }: { value?: string; onPick: (c: string | null) => void; auto?: string; autoLabel?: string }) {
  const t = useT();
  const cell = (c: string) => (
    <button
      key={c}
      type="button"
      className="bd-cp__cell"
      aria-label={c}
      title={c}
      aria-pressed={value?.toLowerCase() === c}
      style={{ background: c }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick(c)}
    />
  );
  const columns = BASE.map((b) => [b, ...shades(b)]);
  columns[0] = ["#000000", "#262626", "#404040", "#595959", "#7f7f7f", "#a6a6a6"];
  columns[1] = GREYS;
  return (
    <div className="bd-cp" onMouseDown={(e) => e.stopPropagation()}>
      {auto !== undefined ? (
        <button type="button" className="bd-cp__auto" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(null)}>
          <span className="bd-cp__cell" style={{ background: auto }} />
          {autoLabel ?? t("Automatic")}
        </button>
      ) : null}
      <div className="bd-cp__label">{t("Palette")}</div>
      <div className="bd-cp__grid">
        {[0, 1, 2, 3, 4, 5].map((row) => columns.map((col) => cell(col[row])))}
      </div>
      <div className="bd-cp__label">{t("Standard colours")}</div>
      <div className="bd-cp__grid">{STANDARD.map(cell)}</div>
      <label className="bd-cp__more">
        <input
          type="color"
          value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
          onChange={(e) => onPick(e.currentTarget.value)}
          aria-label={t("More colours…")}
        />
        {t("More colours…")}
      </label>
    </div>
  );
}
