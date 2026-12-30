import { useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Icon, Segmented } from "@theatre-suite/ui";
import { applySavedColour, byNumber, colourLevels, hasColorPicker, pickerColor, removeColour, sameLevels, saveColour } from "../../model/desk";
import { isHead } from "../../model/heads";
import { valuesOf } from "../../model/universe";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";
import { tiePoint } from "../pad/engine";
import { switchMode } from "../show/actions";

const SHORT = { red: "R", green: "G", blue: "B", white: "W", amber: "A", uv: "UV" } as const;

/** The palette of the Banco, always in the same place: colours for the colour lights, points for the moving heads. */
export function Palette() {
  const t = useT();
  const [tab, setTab] = useState<"colour" | "points">("colour");
  return (
    <section className="gv-picker" aria-label={tab === "colour" ? t("Colour") : t("Points")}>
      <Segmented<"colour" | "points">
        small
        ariaLabel={t("Palette")}
        value={tab}
        onChange={setTab}
        options={[
          { value: "colour", label: t("Colour") },
          { value: "points", label: t("Points") },
        ]}
      />
      {tab === "colour" ? <ColorPicker /> : <PointPalette />}
    </section>
  );
}

/** The points of the stage: a click sends the selected moving heads there (and ties them: they follow it if it moves). */
function PointPalette() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const selection = useUi((s) => s.selection);
  const ties = useDesk((s) => (s.blind ? s.blind.ties : s.ties));
  const heads = byNumber(doc.fixtures.filter((f) => selection.includes(f.id) && !f.unused && isHead(f)));
  const points = doc.points ?? [];
  const ids = heads.map((f) => f.id);
  const hint = !doc.fixtures.some(isHead)
    ? t("Points are for the moving heads: this show has none.")
    : !points.length
      ? t("A point is a place on stage (Centre, Lectern) where the moving heads can look. Make the first one in the Stage page.")
      : !heads.length
        ? t("Select one or more moving heads, then click the point they should light.")
        : heads.length === 1
          ? t("Light {n}: click where it should look.", { n: heads[0].number })
          : t("{n} moving heads: click where they should look.", { n: heads.length });
  return (
    <>
      <p className="gv-picker__hint">{hint}</p>
      {points.length ? (
        <div className="gv-picker__points">
          {points.map((p) => (
            <button key={p.id} type="button" className="gv-picker__point" disabled={!heads.length} aria-pressed={heads.length > 0 && ids.every((id) => ties[id] === p.id)} onClick={() => tiePoint(t, ids, p.id)}>
              <Icon name="pin" size={13} />
              <span className="ts-ellipsis">{p.name || t("Unnamed")}</span>
            </button>
          ))}
        </div>
      ) : doc.fixtures.some(isHead) ? (
        <Button variant="sm" icon="stage" onClick={() => void switchMode(t, "stage")}>
          {t("Go to Stage")}
        </Button>
      ) : null}
    </>
  );
}

/**
 * Colour picker for the selected lights that have red, green and blue: sets R, G, B (and W, A where the light has them).
 * Under it "My colours": the ones the person keeps, in the file of the show.
 */
function ColorPicker() {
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
  const none = !lights.length;
  const first = lights.at(0);
  const current = first ? pickerColor(first, valuesOf(first, values)) : "";
  const ids = lights.map((f) => f.id);
  const now = first ? colourLevels(first, valuesOf(first, values)) : {};
  const mine = doc.colours ?? [];
  const keep = () => {
    if (!first) return;
    const say = useUi.getState().showToast;
    if (!Object.values(now).some(Boolean)) return say(t("Light {n} has every colour at zero: give it a colour first.", { n: first.number }));
    if (mine.some((c) => sameLevels(c.levels, now))) return say(t("This colour is already among yours."));
    useDoc.getState().change((d) => saveColour(d, first, valuesOf(first, values)) ?? d);
  };
  return (
    <>
      <p className="gv-picker__hint">{!first ? t("Select one or more colour lights, then click a colour.") : lights.length === 1 ? t("Light {n}: click its colour.", { n: first.number }) : t("{n} lights: click their colour.", { n: lights.length })}</p>
      <div className="gv-picker__row">
        {presets.map((p) => (
          <button
            key={p.hex}
            type="button"
            className="gv-picker__swatch"
            style={{ background: p.hex }}
            title={p.name}
            aria-label={p.name}
            disabled={none}
            data-on={current.toUpperCase() === p.hex ? "" : undefined}
            onClick={() => useDesk.getState().setColor(ids, p.hex)}
          />
        ))}
        <label className="gv-picker__custom" data-disabled={none ? "" : undefined} title={t("Another colour")}>
          <input type="color" aria-label={t("Another colour")} disabled={none} value={current.toLowerCase() || "#ffffff"} onInput={(e) => useDesk.getState().setColor(ids, e.currentTarget.value)} onChange={() => {}} />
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
                disabled={none}
                data-on={!none && sameLevels(c.levels, now) ? "" : undefined}
                onClick={() => useDesk.getState().apply((d, v) => applySavedColour(d, v, ids, c), "color")}
              />
              <button type="button" className="gv-picker__remove" title={t("Remove from my colours")} aria-label={`${t("Remove from my colours")}: ${what}`} onClick={() => useDoc.getState().change((d) => removeColour(d, c.id))}>
                <Icon name="x" size={9} />
              </button>
            </span>
          );
        })}
        <button type="button" className="gv-picker__add" disabled={none} onClick={keep} title={first ? t("Keeps the colour light {n} has now in the palette of this show", { n: first.number }) : undefined}>
          <Icon name="plus" size={12} />
          {t("Save this colour")}
        </button>
      </div>
    </>
  );
}
