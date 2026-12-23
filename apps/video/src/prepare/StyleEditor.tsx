import { uid, useT } from "@theatre-suite/core";
import { Button, Segmented, Switch } from "@theatre-suite/ui";
import { flatten, type Show, type TextStyle } from "@theatre-suite/projection";
import { styleName } from "../lib/labels";
import { useDoc } from "../store/doc";
import { ColorField, Row, Slide } from "./fields";

/** Fonts every Windows and Mac has, after the three that come with the app. */
const FONTS = ["Arial", "Georgia", "Times New Roman", "Verdana", "Trebuchet MS", "Impact", "Courier New"];

/** A text style of the show: every text that uses it changes with it. */
export function StyleEditor({ style: s, show, onPick }: { style: TextStyle; show: Show; onPick: (id: string) => void }) {
  const t = useT();
  const change = useDoc.getState().change;
  const set = (patch: Partial<TextStyle>, key?: string) => change((d) => ({ ...d, textStyles: d.textStyles.map((x) => (x.id === s.id ? { ...x, ...patch } : x)) }), key && `style-${key}:${s.id}`);
  const users = flatten(show).filter((f) => (f.step.text?.style ?? f.step.timer?.style) === s.id).length;
  const add = () => {
    const id = uid();
    change((d) => ({ ...d, textStyles: [...d.textStyles, { ...s, id, name: t("{name} (copy)", { name: styleName(t, s) }) }] }));
    onPick(id);
  };
  return (
    <div className="vd-style">
      <p className="vd-hint">{users === 1 ? t("Used by 1 step.") : t("Used by {n} steps: they all change together.", { n: users })}</p>
      <Row label={t("Name")}>
        <input className="ts-input" value={s.name} placeholder={styleName(t, s)} maxLength={60} aria-label={t("Name")} onChange={(e) => set({ name: e.target.value }, "name")} />
      </Row>
      <Row label={t("Font")}>
        <select className="ts-select" value={s.font} aria-label={t("Font")} onChange={(e) => set({ font: e.target.value })}>
          <option value="sans">{t("Plain")}</option>
          <option value="serif">{t("Book")}</option>
          <option value="mono">{t("Typewriter")}</option>
          {(FONTS.includes(s.font) || ["sans", "serif", "mono"].includes(s.font) ? FONTS : [s.font, ...FONTS]).map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </Row>
      <Slide label={t("Size")} value={s.size} min={2} max={30} step={0.5} unit="%" onChange={(size) => set({ size }, "size")} />
      <Row label={t("Weight")}>
        <Segmented
          small
          ariaLabel={t("Weight")}
          value={String(s.weight) as "400" | "600" | "700"}
          onChange={(w) => set({ weight: Number(w) as TextStyle["weight"] })}
          options={[
            { value: "400", label: t("Normal") },
            { value: "600", label: t("Medium") },
            { value: "700", label: t("Bold") },
          ]}
        />
      </Row>
      <Row label={t("Italic")}>
        <Switch checked={s.italic} label={t("Italic")} onChange={(italic) => set({ italic })} />
      </Row>
      <Row label={t("Colour")}>
        <ColorField label={t("Colour")} value={s.color} onChange={(color) => set({ color }, "color")} />
      </Row>
      <Row label={t("Place")}>
        <Segmented
          small
          ariaLabel={t("Place")}
          value={s.position}
          onChange={(position) => set({ position })}
          options={[
            { value: "top", label: t("Top") },
            { value: "middle", label: t("Centre") },
            { value: "bottom", label: t("Bottom") },
          ]}
        />
      </Row>
      <Row label={t("Lines")}>
        <Segmented
          small
          ariaLabel={t("Lines")}
          value={s.align}
          onChange={(align) => set({ align })}
          options={[
            { value: "left", label: t("Left") },
            { value: "center", label: t("Centre") },
            { value: "right", label: t("Right") },
          ]}
        />
      </Row>
      <Slide label={t("From the border")} value={s.margin} min={0} max={30} step={0.5} unit="%" onChange={(margin) => set({ margin }, "margin")} />
      <Slide label={t("Dark strip behind")} value={Math.round(s.box * 100)} min={0} max={100} unit="%" def={0} onChange={(v) => set({ box: v / 100 }, "box")} />
      <Row label={t("Shadow")}>
        <Switch checked={s.shadow} label={t("Shadow")} onChange={(shadow) => set({ shadow })} />
      </Row>
      <div className="vd-btns">
        <Button variant="sm" icon="duplicate" onClick={add}>
          {t("New style from this")}
        </Button>
        {users === 0 && show.textStyles.length > 1 ? (
          <Button
            variant="sm"
            icon="trash"
            onClick={() => {
              change((d) => ({ ...d, textStyles: d.textStyles.filter((x) => x.id !== s.id) }));
              onPick(show.textStyles.find((x) => x.id !== s.id)!.id);
            }}
          >
            {t("Delete the style")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
