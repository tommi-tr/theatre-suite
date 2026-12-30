import { useT } from "@theatre-suite/core";
import { Icon } from "@theatre-suite/ui";
import { applySavedColour, byNumber, colourLevels, hasColorPicker, pickerColor, removeColour, sameLevels, saveColour } from "../../model/desk";
import { valuesOf } from "../../model/universe";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";

const SHORT = { red: "R", green: "G", blue: "B", white: "W", amber: "A", uv: "UV" } as const;

/**
 * Colour picker for the selected lights that have red, green and blue: sets R, G, B (and W, A where the light has them).
 * Under it "My colours": the ones the person keeps, in the file of the show.
 */
export function ColorPicker() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const selection = useUi((s) => s.selection);
  const values = useDesk((s) => (s.blind ? s.blind.values : s.values));
  const presets = [
    { name: t("Red"), hex: "#FF0000" },
    { name: t("Orange"), hex: "#FF6A00" },
    { name: t("Yellow"), hex: "#FFD400" },
    { name: t("Green"), hex: "#00D84A" },
    { name: t("Cyan"), hex: "#00C8FF" },
    { name: t("Blue"), hex: "#1F3FFF" },
    { name: t("Violet"), hex: "#8A2BFF" },
    { name: t("Magenta"), hex: "#FF1FB4" },
    { name: t("Pink"), hex: "#FF8FB8" },
    { name: t("Warm white"), hex: "#FFC98A" },
    { name: t("White"), hex: "#FFFFFF" },
  ];
  const lights = byNumber(doc.fixtures.filter((f) => selection.includes(f.id) && hasColorPicker(f)));
  if (!lights.length) return null;
  const first = lights[0];
  const current = pickerColor(first, valuesOf(first, values));
  const ids = lights.map((f) => f.id);
  const now = colourLevels(first, valuesOf(first, values));
  const mine = doc.colours ?? [];
  const keep = () => {
    const say = useUi.getState().showToast;
    if (!Object.values(now).some(Boolean)) return say(t("Light {n} has every colour at zero: give it a colour first.", { n: first.number }));
    if (mine.some((c) => sameLevels(c.levels, now))) return say(t("This colour is already among yours."));
    useDoc.getState().change((d) => saveColour(d, first, valuesOf(first, values)) ?? d);
  };
  return (
    <section className="gv-picker" aria-label={t("Colour")}>
      <div className="gv-panel__head">
        <span className="gv-panel__title">{t("Colour")}</span>
        <span className="gv-count">{lights.length === 1 ? t("1 light") : t("{n} lights", { n: lights.length })}</span>
      </div>
      <div className="gv-picker__row">
        {presets.map((p) => (
          <button
            key={p.hex}
            type="button"
            className="gv-picker__swatch"
            style={{ background: p.hex }}
            title={p.name}
            aria-label={p.name}
            data-on={current.toUpperCase() === p.hex ? "" : undefined}
            onClick={() => useDesk.getState().setColor(ids, p.hex)}
          />
        ))}
        <label className="gv-picker__custom" title={t("Another colour")}>
          <input type="color" aria-label={t("Another colour")} value={current.toLowerCase()} onInput={(e) => useDesk.getState().setColor(ids, e.currentTarget.value)} onChange={() => {}} />
          <span>{t("Other…")}</span>
        </label>
      </div>
      <div className="gv-picker__mine">
        <span className="gv-picker__label">{t("My colours")}</span>
        {mine.map((c) => {
          const what = Object.entries(c.levels)
            .map(([k, v]) => `${SHORT[k as keyof typeof SHORT]} ${v}`)
            .join(" · ");
          return (
            <span key={c.id} className="gv-picker__saved">
              <button
                type="button"
                className="gv-picker__swatch"
                style={{ background: c.hex }}
                title={what}
                aria-label={t("My colour: {levels}", { levels: what })}
                data-on={sameLevels(c.levels, now) ? "" : undefined}
                onClick={() => useDesk.getState().apply((d, v) => applySavedColour(d, v, ids, c), "color")}
              />
              <button type="button" className="gv-picker__remove" title={t("Remove from my colours")} aria-label={`${t("Remove from my colours")}: ${what}`} onClick={() => useDoc.getState().change((d) => removeColour(d, c.id))}>
                <Icon name="x" size={9} />
              </button>
            </span>
          );
        })}
        <button type="button" className="gv-picker__add" onClick={keep} title={t("Keeps the colour light {n} has now in the palette of this show", { n: first.number })}>
          <Icon name="plus" size={12} />
          {t("Save this colour")}
        </button>
      </div>
    </section>
  );
}
