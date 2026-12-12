import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { useT, type TFunc } from "@theatre-suite/core";
import { FoldButton, FoldRail, RibbonShell } from "../common/Fold";
import { nameColumn } from "./css";
import { Button, Icon, StatusBar, type IconName } from "@theatre-suite/ui";
import type { EditorView } from "prosemirror-view";
import { useDoc } from "../store/doc";
import { useUi, type FormatTab } from "../store/ui";
import { useSettings } from "../store/settings";
import { useScript, Check, Seg } from "../compose/dialogs/common";
import { RB, RGroup, Sep } from "../compose/Ribbon";
import { CAT_ICONS } from "../compose/Popups";
import type { DocData, Numbering } from "../model/types";
import { DEFAULT_LISTS, PAGE_SIZES, PRESETS, withMirror, type Align, type Caps, type CatStyle, type FirstStyle, type FormatModel, type HeaderField, type ListLayout, type PageSize, type SceneWord, type StyleKey, type TextStyle } from "./model";
import { partLabel } from "../model/numbering";
import { FontSelect } from "../common/FontSelect";
import { ColorPicker } from "../common/ColorPicker";
import { applyModel, baseModel, differsFromBase, resetFormat, setCatStyle, setStyle, updateFormat } from "./formatActions";

/* ------------------------------------------------------------------ */
/* Elements                                                             */
/* ------------------------------------------------------------------ */

/** Parts of the page that are not a text style: they open their section with no style column. */
const PAGE_KEYS = ["page", "rules"];

const ELEMENT_GROUPS: { label: string; items: { key: string; label: string; icon: IconName }[] }[] = [
  {
    label: "Page",
    items: [
      { key: "page", label: "Paper size and margins", icon: "margins" },
      { key: "header", label: "Header and footer", icon: "header" },
      { key: "rules", label: "Typesetting rules", icon: "sparkle" },
    ],
  },
  {
    label: "Speeches",
    items: [
      { key: "speaker", label: "Character name", icon: "user" },
      { key: "speech", label: "Speech", icon: "speech" },
      { key: "inline", label: "Direction in a speech", icon: "parens" },
      { key: "direction", label: "Stage direction", icon: "italic" },
      { key: "number", label: "Line numbers", icon: "listNum" },
    ],
  },
  {
    label: "Structure",
    items: [
      { key: "act", label: "Act", icon: "frame" },
      { key: "tableau", label: "Tableau", icon: "frame" },
      { key: "scene", label: "Scene", icon: "door" },
      { key: "place", label: "Place and time", icon: "set" },
    ],
  },
  {
    label: "Title page and lists",
    items: [
      { key: "title", label: "Title", icon: "title" },
      { key: "subtitle", label: "Subtitle", icon: "type" },
      { key: "credits", label: "Credits", icon: "users" },
      { key: "section", label: "Section title", icon: "header" },
      { key: "list", label: "Lists and indexes", icon: "list" },
      { key: "body", label: "Free text", icon: "pilcrow" },
    ],
  },
];

const ALL_ELEMENTS = ELEMENT_GROUPS.flatMap((g) => g.items);

function elementLabel(t: TFunc, key: string, data: DocData): string {
  if (key.startsWith("cat:")) {
    const c = data.categories.find((x) => x.id === key.slice(4));
    return c ? c.name : key.slice(4);
  }
  const e = ALL_ELEMENTS.find((x) => x.key === key);
  return e ? t(e.label) : key;
}


const HEADER_FIELDS: { value: HeaderField; label: string }[] = [
  { value: "none", label: "Nothing" },
  { value: "title", label: "Title" },
  { value: "actScene", label: "Act and scene" },
  { value: "page", label: "Page number" },
  { value: "pageOfTotal", label: "Page of total" },
  { value: "version", label: "Version" },
  { value: "characters", label: "Characters on the page" },
];

/* ------------------------------------------------------------------ */
/* Small controls                                                       */
/* ------------------------------------------------------------------ */

/** Number field that commits on blur or Enter; arrows change it by `step`. */
function Num({ value, onCommit, step = 0.5, min = 0, max = 400, unit, label, width = 64 }: { value: number; onCommit: (v: number) => void; step?: number; min?: number; max?: number; unit?: string; label: string; width?: number }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = (text: string) => {
    const n = parseFloat(text.replace(",", "."));
    if (Number.isFinite(n)) {
      const v = Math.min(max, Math.max(min, Math.round(n * 100) / 100));
      if (v !== value) onCommit(v);
      setDraft(String(v));
    } else setDraft(String(value));
  };
  return (
    <span className="bd-num">
      <input
        className="ts-input"
        aria-label={label}
        title={label}
        style={{ width }}
        value={draft}
        inputMode="decimal"
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.value);
          else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const v = Math.min(max, Math.max(min, Math.round((value + (e.key === "ArrowUp" ? step : -step)) * 100) / 100));
            onCommit(v);
          }
        }}
      />
      {unit ? <span className="bd-num__unit">{unit}</span> : null}
    </span>
  );
}

function Row({ label, children, flashKey }: { label: string; children: ReactNode; flashKey?: string }) {
  const flash = useUi((s) => s.flash);
  return (
    <div className={`bd-irow${flashKey && flash === flashKey ? " bd-flash" : ""}`}>
      <span className="bd-irow__label">{label}</span>
      <div className="bd-irow__ctl">{children}</div>
    </div>
  );
}

function Toggle({ on, onChange, icon, label }: { on: boolean; onChange: (v: boolean) => void; icon: IconName; label: string }) {
  return <Button iconOnly icon={icon} on={on} aria-pressed={on} aria-label={label} title={label} onClick={() => onChange(!on)} />;
}

function Select<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <select className="ts-input bd-select" aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A colour swatch that opens the full palette. */
function ColorMenu({ value, onPick, label }: { value: string; onPick: (c: string) => void; label: string }) {
  const [open, setOpen] = useState<{ left: number; top: number } | null>(null);
  return (
    <>
      <button
        type="button"
        className="bd-color-btn"
        aria-label={label}
        title={value}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setOpen(open ? null : { left: Math.min(r.left, window.innerWidth - 250), top: Math.min(r.bottom + 4, window.innerHeight - 330) });
        }}
      >
        <span className="bd-color-btn__sw" style={{ background: value }} />
        <span className="mono" style={{ fontSize: 11 }}>
          {value}
        </span>
      </button>
      {open ? (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 59 }} onMouseDown={() => setOpen(null)} />
          <div className="bd-menu" style={{ position: "fixed", zIndex: 60, ...open }}>
            <ColorPicker
              value={value}
              onPick={(c) => {
                if (c) onPick(c);
                setOpen(null);
              }}
            />
          </div>
        </>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Samples (Shakespeare, styled with the real stylesheet)               */
/* ------------------------------------------------------------------ */

const SAMPLE = {
  it: {
    act: "Atto primo",
    actTitle: "Elsinore",
    scene: "Scena seconda",
    sceneTitle: "La corte",
    place: "Una sala del castello",
    king: "Re",
    hamlet: "Amleto",
    queen: "Regina",
    dir1: "Squilli di tromba. Entrano il Re, la Regina, Amleto, Polonio e il seguito.",
    l1: "E ora, nipote Amleto, e figlio mio…",
    l2a: "Un po' più che nipote, e meno che figlio.",
    l2b: "a parte",
    l3a: "Buon Amleto, togliti di dosso quel colore di notte, e guarda la Danimarca con occhio amico. Non cercare per sempre, con le palpebre abbassate, il tuo nobile padre nella ",
    l3obj: "polvere",
    l3b: ".",
    title: "Amleto",
    subtitle: "principe di Danimarca",
    credits: "di William Shakespeare",
    section: "Personaggi",
    list: ["Claudio, re di Danimarca", "Amleto, figlio del defunto re"],
    tableau: "Quadro primo",
  },
  en: {
    act: "Act One",
    actTitle: "Elsinore",
    scene: "Scene Two",
    sceneTitle: "The court",
    place: "A room of state in the castle",
    king: "King",
    hamlet: "Hamlet",
    queen: "Queen",
    dir1: "Flourish. Enter the King, the Queen, Hamlet, Polonius and attendants.",
    l1: "But now, my cousin Hamlet, and my son—",
    l2a: "A little more than kin, and less than kind.",
    l2b: "aside",
    l3a: "Good Hamlet, cast thy nighted colour off, and let thine eye look like a friend on Denmark. Do not for ever with thy vailed lids seek for thy noble father in the ",
    l3obj: "dust",
    l3b: ".",
    title: "Hamlet",
    subtitle: "Prince of Denmark",
    credits: "by William Shakespeare",
    section: "Characters",
    list: ["Claudius, King of Denmark", "Hamlet, son to the late King"],
    tableau: "Tableau One",
  },
};

/** Clicking an element of a sample selects it in the inspector. */
function useElementPicker() {
  const sel = useUi((s) => s.formatElement);
  const pick = (e: MouseEvent) => {
    const ui = useUi.getState();
    const target = e.target as HTMLElement;
    const el = target.closest("[data-el]") as HTMLElement | null;
    if (el?.dataset.el) {
      e.stopPropagation();
      ui.setFormatElement(el.dataset.el);
      return;
    }
    // The empty space between a name and its speech: show where it is set.
    if (target.closest(".b-speech")) {
      e.stopPropagation();
      ui.setFormatElement("speaker");
      ui.flashControl("gap");
      return;
    }
    // The space to the left of a stage direction: its indent.
    for (const d of Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(".b-dir"))) {
      const r = d.getBoundingClientRect();
      if (e.clientY >= r.top && e.clientY <= r.bottom && e.clientX < r.left) {
        e.stopPropagation();
        ui.setFormatElement("direction");
        ui.flashControl("dirIndent");
        return;
      }
    }
  };
  const on = (k: string) => (sel === k ? " is-on" : "");
  return { pick, on };
}

/** Headings of the examples, numbered as in the script. */
function sampleLabels(data: DocData) {
  const p = data.format.partition;
  return {
    act: partLabel("act", 1, p.numbering, data.lang),
    tableau: partLabel("tableau", 1, p.numbering, data.lang),
    scene: partLabel("scene", 2, p.sceneNumbering ?? p.numbering, data.lang, p.sceneWord ?? "full"),
  };
}

function SpeechSample({ data }: { data: DocData }) {
  const s = { ...SAMPLE[data.lang], ...sampleLabels(data) };
  const { pick, on } = useElementPicker();
  const nums = data.format.options.lineNumbers;
  return (
    <div className="bd-sample b-doc" onClick={pick}>
      <div className="b-scene b-part">
        <div className={`b-scene-h${on("scene")}`} data-el="scene">
          {s.scene}
        </div>
        <div className={`b-place${on("place")}`} data-el="place">
          {s.place}
        </div>
      </div>
      <p className={`b-dir${on("direction")}`} data-el="direction">
        {s.dir1}
      </p>
      <div className="b-speech" data-num={nums ? "1" : undefined}>
        <span className={`b-speaker${on("speaker")}`} data-el="speaker">
          {s.king}
        </span>
        <div className={`b-speech-text${on("speech")}`} data-el="speech">
          {s.l1}
        </div>
      </div>
      <div className="b-speech" data-num={nums ? "2" : undefined}>
        <span className={`b-speaker${on("speaker")}`} data-el="speaker">
          {s.hamlet}
        </span>
        <div className={`b-speech-text${on("speech")}`} data-el="speech">
          <span className={`b-inl${on("inline")}`} data-el="inline">
            ({s.l2b})
          </span>{" "}
          {s.l2a}
        </div>
      </div>
      <div className="b-speech" data-num={nums ? "3" : undefined}>
        <span className={`b-speaker${on("speaker")}`} data-el="speaker">
          {s.queen}
        </span>
        <div className={`b-speech-text${on("speech")}`} data-el="speech">
          {s.l3a}
          <span className={`b-cat${on("cat:oggetto")}`} data-cat="oggetto" data-el="cat:oggetto">
            {s.l3obj}
          </span>
          {s.l3b}
        </div>
      </div>
    </div>
  );
}

function PartitionSample({ data }: { data: DocData }) {
  const s = { ...SAMPLE[data.lang], ...sampleLabels(data) };
  const { pick, on } = useElementPicker();
  return (
    <div className="bd-sample b-doc" onClick={pick}>
      <div className="b-act b-part" style={{ marginTop: 0 }}>
        <div className={`b-act-h${on("act")}`} data-el="act">
          {s.act}
        </div>
        <div className="b-part-title">{s.actTitle}</div>
      </div>
      <div className="b-tableau b-part">
        <div className={`b-tableau-h${on("tableau")}`} data-el="tableau">
          {s.tableau}
        </div>
      </div>
      <div className="b-scene b-part" style={{ marginBottom: 0 }}>
        <div className={`b-scene-h${on("scene")}`} data-el="scene">
          {s.scene}
        </div>
        {data.format.partition.sceneTitle !== false ? <div className="b-part-title b-scene-title">{s.sceneTitle}</div> : null}
        <div className={`b-place${on("place")}`} data-el="place">
          {s.place}
        </div>
      </div>
    </div>
  );
}

function TitleSample({ data }: { data: DocData }) {
  const s = SAMPLE[data.lang];
  const { pick, on } = useElementPicker();
  return (
    <div className="bd-sample b-doc" onClick={pick}>
      <div className={`b-t-title${on("title")}`} data-el="title">
        {data.meta.title || s.title}
      </div>
      <div className={`b-t-subtitle${on("subtitle")}`} data-el="subtitle">
        {data.meta.subtitle || s.subtitle}
      </div>
      <div className={`b-t-credits${on("credits")}`} data-el="credits">
        {data.meta.authors ? `${data.lang === "it" ? "di" : "by"} ${data.meta.authors}` : s.credits}
      </div>
      <h2 className={`b-auto-h${on("section")}`} data-el="section" style={{ marginTop: 18 }}>
        {s.section}
      </h2>
      <div className="b-auto-list b-auto-chars">
        {s.list.map((l) => (
          <p key={l} className={`b-li${on("list")}`} data-el="list">
            <span className="b-li-name b-char">{l.split(",")[0]}</span>
            <span className="b-li-desc">
              <span className="b-li-sep">{data.format.lists?.separator ?? ", "}</span>
              {l.split(",")[1].trim()}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** Page with its two margin zones (documentation pages and script pages). */
function PageSample({ f }: { f: FormatModel }) {
  const size = PAGE_SIZES[f.page.size] ?? PAGE_SIZES.A4;
  const k = 120 / size.w;
  const box = (m: { top: number; bottom: number; inner: number; outer: number }, dashed: string) => (
    <div className="bd-mini-page__box" style={{ left: m.inner * k, right: m.outer * k, top: m.top * k, bottom: m.bottom * k, borderStyle: dashed }} />
  );
  const swap = (m: { top: number; bottom: number; inner: number; outer: number }) => ({ ...m, inner: m.outer, outer: m.inner });
  const page = (left: boolean) => (
    <div className="bd-mini-page" style={{ height: size.h * k }}>
      {box(left ? swap(f.page.script) : f.page.script, "solid")}
      {box(left ? swap(f.page.doc) : f.page.doc, "dashed")}
    </div>
  );
  // Two-sided: a left-hand and a right-hand page side by side, like an open book.
  if (f.page.mirror)
    return (
      <div style={{ display: "flex", gap: 2 }}>
        {page(true)}
        {page(false)}
      </div>
    );
  return page(false);
}

/* ------------------------------------------------------------------ */
/* Inspector                                                            */
/* ------------------------------------------------------------------ */

function autoDirIndent(data: DocData): number {
  const { col, gap } = nameColumn(data.format, data);
  const pos = data.format.speech.namePos;
  return pos === "left" ? col + gap : pos === "above" ? 12 : 8;
}

function Inspector({ view, data }: { view: EditorView; data: DocData }) {
  const t = useT();
  const key = useUi((s) => s.formatElement);
  const custom = t("Customised");
  const isCat = key.startsWith("cat:");
  const folded = useUi((s) => s.hidden.inspector);
  if (PAGE_KEYS.includes(key)) return null;
  const elementPart: Part = isCat
    ? (f) => ({ cats: { [key.slice(4)]: f.cats[key.slice(4)] } })
    : key === "speaker"
      ? (f) => ({ speech: f.speech, styles: pickStyles(f, ["speaker"]) as FormatModel["styles"] })
      : key === "direction"
        ? (f) => ({ speech: { ...data.format.speech, dirIndent: f.speech.dirIndent ?? null }, styles: pickStyles(f, ["direction"]) as FormatModel["styles"] })
        : (f) => ({ styles: pickStyles(f, [key as StyleKey]) as FormatModel["styles"] });
  const head = (
    <>
      <div className="bd-format__head bd-panel-head" style={{ padding: "12px 10px 0 14px" }}>
        <span>
          {t("Style of")} · <span style={{ color: "var(--text)", textTransform: "none", letterSpacing: 0, fontSize: 13 }}>{elementLabel(t, key, data)}</span>
        </span>
        <FoldButton panel="inspector" side="left" />
      </div>
      <div style={{ padding: "6px 14px 0" }}>
        <ResetButton view={view} f={data.format} part={elementPart} label={t("Restore the style of the model")} />
      </div>
    </>
  );
  if (folded) return <FoldRail panel="inspector" side="left" label={t("Style")} />;
  if (isCat) {
    const id = key.slice(4);
    const c: CatStyle = data.format.cats[id] ?? { caps: "normal" as Caps, italic: false, bold: false };
    const set = (p: Partial<CatStyle>) => setCatStyle(view, id, p, custom);
    const first: FirstStyle | null = c.first ?? null;
    const setFirst = (p: Partial<FirstStyle>) => set({ first: { ...(first ?? { caps: "upper", italic: false, bold: false, underline: false }), ...p } });
    return (
      <aside className="bd-inspector" aria-label={t("Style")}>
        {head}
        <div className="bd-inspector__body">
          <div className="bd-help" style={{ marginTop: 0 }}>
            {t("How the words marked with this category are printed in the text.")}
          </div>
          <Row label={t("Letters")}>
            <Seg<Caps> label={t("Letters")} value={c.caps} onChange={(v) => set({ caps: v })} options={[{ value: "normal", label: "Aa" }, { value: "small", label: t("Small caps") }, { value: "upper", label: "AA" }]} />
          </Row>
          <Row label={t("Emphasis")}>
            <div style={{ display: "flex", gap: 4 }}>
              <Toggle icon="bold" on={c.bold} onChange={(v) => set({ bold: v })} label={t("Bold")} />
              <Toggle icon="italic" on={c.italic} onChange={(v) => set({ italic: v })} label={t("Italic")} />
              <Toggle icon="underline" on={!!c.underline} onChange={(v) => set({ underline: v })} label={t("Underline")} />
            </div>
          </Row>
          <div className="bd-section-title">{t("The first time it is named")}</div>
          <Check checked={!!first} onChange={(v) => set({ first: v ? { caps: "upper", italic: false, bold: false, underline: false } : null })}>
            {t("A different style the first time, in stage directions and in speeches")}
          </Check>
          {first ? (
            <>
              <Row label={t("Letters")}>
                <Seg<Caps> label={t("Letters")} value={first.caps} onChange={(v) => setFirst({ caps: v })} options={[{ value: "normal", label: "Aa" }, { value: "small", label: t("Small caps") }, { value: "upper", label: "AA" }]} />
              </Row>
              <Row label={t("Emphasis")}>
                <div style={{ display: "flex", gap: 4 }}>
                  <Toggle icon="bold" on={first.bold} onChange={(v) => setFirst({ bold: v })} label={t("Bold")} />
                  <Toggle icon="italic" on={first.italic} onChange={(v) => setFirst({ italic: v })} label={t("Italic")} />
                  <Toggle icon="underline" on={first.underline} onChange={(v) => setFirst({ underline: v })} label={t("Underline")} />
                </div>
              </Row>
              <div className="bd-help" style={{ marginTop: 0 }}>
                {t("It applies to the first marked mention of each entry in the script. Words are marked with the categories (Ctrl 1…6) or by choosing a suggestion while typing.")}
              </div>
            </>
          ) : null}
        </div>
      </aside>
    );
  }
  const sk = key as StyleKey;
  const s: TextStyle = data.format.styles[sk] ?? data.format.styles.speech;
  const set = (p: Partial<TextStyle>) => setStyle(view, sk, p, custom);
  return (
    <aside className="bd-inspector" aria-label={t("Style")}>
      {head}
      <div className="bd-inspector__body">
        <Row label={t("Typeface")}>
          <FontSelect label={t("Typeface")} value={s.font} onChange={(v) => set({ font: v })} style={{ flex: 1, minWidth: 0 }} />
        </Row>
        <Row label={t("Size")}>
          <Num label={t("Size")} value={s.size} unit="pt" min={6} max={72} onCommit={(v) => set({ size: v })} />
          <span style={{ flex: 1 }} />
          <Toggle icon="bold" on={s.bold} onChange={(v) => set({ bold: v })} label={t("Bold")} />
          <Toggle icon="italic" on={s.italic} onChange={(v) => set({ italic: v })} label={t("Italic")} />
        </Row>
        <Row label={t("Letters")}>
          <Seg<Caps> label={t("Letters")} value={s.caps} onChange={(v) => set({ caps: v })} options={[{ value: "normal", label: "Aa" }, { value: "small", label: t("Small caps") }, { value: "upper", label: "AA" }]} />
        </Row>
        <Row label={t("Letter spacing")}>
          <Num label={t("Letter spacing")} value={s.tracking} step={10} min={-50} max={400} unit="‰" onCommit={(v) => set({ tracking: v })} />
        </Row>
        <Row label={t("Alignment")}>
          <div style={{ display: "flex", gap: 2 }}>
            {(
              [
                ["left", "alignL", "Left"],
                ["center", "alignC", "Centre"],
                ["right", "alignR", "Right"],
                ["justify", "justify", "Justified"],
              ] as [Align, IconName, string][]
            ).map(([v, icon, l]) => (
              <Toggle key={v} icon={icon} on={s.align === v} onChange={() => set({ align: v })} label={t(l)} />
            ))}
          </div>
        </Row>
        {sk !== "speaker" || data.format.speech.namePos === "above" ? (
          <>
            <Row label={t("Space before")}>
              <Num label={t("Space before")} value={s.before} unit="pt" step={1} max={120} onCommit={(v) => set({ before: v })} />
            </Row>
            <Row label={t("Space after")}>
              <Num label={t("Space after")} value={s.after} unit="pt" step={1} max={120} onCommit={(v) => set({ after: v })} />
            </Row>
          </>
        ) : (
          <div className="bd-help" style={{ marginTop: 0 }}>
            {t("With the name on the side, the spacing between speeches is set in the style “Speech”.")}
          </div>
        )}
        <Row label={t("Line spacing")}>
          <Num label={t("Line spacing")} value={s.lineHeight} step={0.05} min={0.8} max={3} onCommit={(v) => set({ lineHeight: v })} />
        </Row>
        <Row label={t("Colour")}>
          <ColorMenu value={s.color} onPick={(c) => set({ color: c })} label={t("Colour")} />
        </Row>
        {sk === "inline" ? (
          <div className="bd-help" style={{ marginTop: 0 }}>
            {t("The size of directions inside a speech is their own: it does not follow the size of the speech.")}
          </div>
        ) : null}
        {sk === "direction" ? (
          <>
            <div className="bd-section-title">{t("Position")}</div>
            <Row label={t("Indent from the margin")} flashKey="dirIndent">
              <Num label={t("Indent from the margin")} value={Math.round((data.format.speech.dirIndent ?? autoDirIndent(data)) * 10) / 10} unit="mm" step={1} min={0} max={90} onCommit={(v) => updateFormat(view, (f) => ({ ...f, speech: { ...f.speech, dirIndent: v } }), custom)} />
              <Button variant="sm" disabled={data.format.speech.dirIndent == null} onClick={() => updateFormat(view, (f) => ({ ...f, speech: { ...f.speech, dirIndent: null } }), custom)}>
                {t("Automatic")}
              </Button>
            </Row>
          </>
        ) : null}
        {sk === "speaker" ? (
          <>
            <div className="bd-section-title">{t("Character names")}</div>
            <Seg
              label={t("Name position")}
              value={data.format.speech.namePos}
              onChange={(v) => updateFormat(view, (f) => ({ ...f, speech: { ...f.speech, namePos: v } }), custom)}
              options={[
                { value: "left", label: t("Left") },
                { value: "above", label: t("Above") },
                { value: "inline", label: t("In the line") },
              ]}
            />
            {data.format.speech.namePos === "left" ? (
              <>
                <Row label={t("Text indent")}>
                  <Num label={t("Text indent")} value={data.format.speech.indent} unit="mm" step={1} min={10} max={90} onCommit={(v) => updateFormat(view, (f) => ({ ...f, speech: { ...f.speech, indent: v } }), custom)} />
                </Row>
                <Check checked={data.format.speech.autoIndent} onChange={(v) => updateFormat(view, (f) => ({ ...f, speech: { ...f.speech, autoIndent: v } }), custom)}>
                  {t("Widen to the longest name")}
                </Check>
                <Row label={t("Space between name and text")} flashKey="gap">
                  <Num label={t("Space between name and text")} value={data.format.speech.gap} unit="mm" step={0.5} min={0} max={40} onCommit={(v) => updateFormat(view, (f) => ({ ...f, speech: { ...f.speech, gap: v } }), custom)} />
                </Row>
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Ribbon                                                               */
/* ------------------------------------------------------------------ */

function baseName(f: FormatModel): string {
  const userModels = useSettings.getState().settings.userModels;
  return PRESETS.find((p) => p.id === f.base)?.make().name ?? userModels.find((u) => u.base === f.base)?.name ?? f.name;
}

function FormatRibbon({ view, data }: { view: EditorView; data: DocData }) {
  const t = useT();
  const f = data.format;
  const custom = t("Customised");
  const up = (fn: (f: FormatModel) => FormatModel) => updateFormat(view, fn, custom);
  return (
    <div className="bd-ribbon" role="toolbar" aria-label={t("Format tools")}>
      <RGroup label={t("Model")}>
        <button type="button" className="bd-model-btn" onClick={() => useUi.getState().openDialog("models")} title={t("Choose a model, or save this format as a model")}>
          <Icon name="layers" size={22} />
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span className="bd-model-btn__name">{f.custom ? t("Customised") : f.name}</span>
            <span className="bd-model-btn__sub">{f.custom ? t("from {name}", { name: baseName(f) }) : t("Change model…")}</span>
          </span>
          <Icon name="chevDown" size={12} />
        </button>
      </RGroup>
      <Sep />
      <RGroup label={t("Page")} rows>
        <div className="bd-rgroup__row">
          {(Object.keys(PAGE_SIZES) as PageSize[]).map((p) => (
            <RB key={p} icon="file" pressed={f.page.size === p} onClick={() => up((x) => ({ ...x, page: { ...x.page, size: p } }))}>
              {p}
            </RB>
          ))}
        </div>
        <div className="bd-rgroup__row">
          <RB icon="margins" pressed={f.page.mirror} onClick={() => up((x) => withMirror(x, !x.page.mirror))} title={t("Left-hand and right-hand pages mirror each other: margins, header and footer, as in a book")}>
            {t("Two-sided")}
          </RB>
        </div>
      </RGroup>
      <Sep />
      <RGroup label={t("Names")} rows>
        <div className="bd-rgroup__row">
          <RB icon="alignL" pressed={f.speech.namePos === "left"} onClick={() => up((x) => ({ ...x, speech: { ...x.speech, namePos: "left" } }))}>
            {t("Left")}
          </RB>
          <RB icon="header" pressed={f.speech.namePos === "above"} onClick={() => up((x) => ({ ...x, speech: { ...x.speech, namePos: "above" } }))}>
            {t("Above")}
          </RB>
        </div>
        <div className="bd-rgroup__row">
          <RB icon="speech" pressed={f.speech.namePos === "inline"} onClick={() => up((x) => ({ ...x, speech: { ...x.speech, namePos: "inline" } }))}>
            {t("In the line")}
          </RB>
        </div>
      </RGroup>
      <Sep />
      <RGroup label={t("Numbering")} rows>
        <div className="bd-rgroup__row">
          {(
            [
              ["words", data.lang === "it" ? "primo" : "One"],
              ["roman", "I"],
              ["arabic", "1"],
            ] as [Numbering, string][]
          ).map(([v, l]) => (
            <RB key={v} icon="listNum" pressed={f.partition.numbering === v && (f.partition.sceneNumbering ?? v) === v} onClick={() => up((x) => ({ ...x, partition: { ...x.partition, numbering: v, sceneNumbering: null } }))}>
              {l}
            </RB>
          ))}
        </div>
        <div className="bd-rgroup__row">
          <RB icon="listNum" pressed={f.options.lineNumbers} onClick={() => up((x) => ({ ...x, options: { ...x.options, lineNumbers: !x.options.lineNumbers } }))}>
            {t("Speech numbers")}
          </RB>
        </div>
      </RGroup>
      <Sep />
      <RGroup label={t("Pages")} rows>
        <div className="bd-rgroup__row">
          <RB icon="pageBreak" pressed={f.partition.actNewPage} onClick={() => up((x) => ({ ...x, partition: { ...x.partition, actNewPage: !x.partition.actNewPage } }))}>
            {t("Act on a new page")}
          </RB>
        </div>
        <div className="bd-rgroup__row">
          <RB icon="pageBreak" pressed={f.partition.sceneNewPage} onClick={() => up((x) => ({ ...x, partition: { ...x.partition, sceneNewPage: !x.partition.sceneNewPage } }))}>
            {t("Scene on a new page")}
          </RB>
        </div>
      </RGroup>
      <Sep />
      <RGroup label={t("Watermark")} rows>
        <div className="bd-rgroup__row">
          <input
            className="ts-input"
            style={{ width: 130, height: 26 }}
            placeholder={t("e.g. DRAFT")}
            defaultValue={f.watermark}
            key={f.watermark}
            aria-label={t("Watermark")}
            onBlur={(e) => {
              const v = e.currentTarget.value.trim();
              if (v !== f.watermark) {
                const d = view.state.doc.attrs.data as DocData;
                view.dispatch(view.state.tr.setDocAttribute("data", { ...d, format: { ...d.format, watermark: v } }));
              }
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </div>
        <div className="bd-rgroup__row">
          <span className="ts-muted" style={{ fontSize: 11 }}>
            {t("Written across every page")}
          </span>
        </div>
      </RGroup>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cards                                                                */
/* ------------------------------------------------------------------ */

/** Which part of the format a reset button puts back as in the model. */
type Part = (f: FormatModel) => Partial<FormatModel>;

const pickStyles = (f: FormatModel, keys: StyleKey[]) => Object.fromEntries(keys.map((k) => [k, f.styles[k]]));

/** What each section of Formatta resets ("Ripristina predefiniti"). */
const TAB_PARTS: Record<FormatTab, Part> = {
  speeches: (f) => ({ speech: f.speech, cats: f.cats, styles: pickStyles(f, ["speaker", "speech", "inline", "direction", "number"]) as FormatModel["styles"] }),
  parts: (f) => ({ partition: { ...f.partition, keepLines: 0 }, styles: pickStyles(f, ["act", "tableau", "scene", "place"]) as FormatModel["styles"] }),
  title: (f) => ({ lists: f.lists, styles: pickStyles(f, ["title", "subtitle", "credits", "section", "list", "body"]) as FormatModel["styles"] }),
  page: (f) => ({ page: f.page }),
  header: (f) => ({ header: f.header, footer: f.footer, styles: pickStyles(f, ["header"]) as FormatModel["styles"] }),
  rules: (f) => ({ options: f.options, partition: { keepLines: f.partition.keepLines } as FormatModel["partition"] }),
};

/** Copies a part of `from` into `into` (styles and partition key by key, so the rest is kept). */
function mergePart(into: FormatModel, from: FormatModel, part: Part): FormatModel {
  const p = part(from);
  const next: FormatModel = { ...into };
  for (const [k, v] of Object.entries(p) as [keyof FormatModel, unknown][]) {
    if (k === "styles") next.styles = { ...into.styles, ...(v as FormatModel["styles"]) };
    else if (k === "partition") {
      const pv = { ...(v as FormatModel["partition"]) } as Partial<FormatModel["partition"]>;
      // keepLines belongs to the rules section: the acts and scenes section leaves it alone.
      if (part === TAB_PARTS.parts) delete pv.keepLines;
      next.partition = { ...into.partition, ...pv };
    } else (next as unknown as Record<string, unknown>)[k] = structuredClone(v);
  }
  return next;
}

/** "Ripristina predefiniti": puts a part of the format back as in the model it started from. */
function ResetButton({ view, f, part, label }: { view: EditorView; f: FormatModel; part: Part; label?: string }) {
  const t = useT();
  const userModels = useSettings((s) => s.settings.userModels);
  const changed = differsFromBase(f, userModels, part);
  const base = baseModel(f, userModels);
  return (
    <Button
      variant="sm"
      disabled={!changed}
      title={changed ? t("Back to the values of the model “{name}”", { name: base.name }) : t("Already as in the model “{name}”", { name: base.name })}
      onClick={() => resetFormat(view, userModels, (cur, b) => mergePart(cur, b, part), t("Customised"))}
    >
      <Icon name="undo" size={13} />
      {label ?? t("Restore defaults")}
    </Button>
  );
}

function Card({ title, sub, icon, wide, children, reset }: { title: string; sub?: string; icon: IconName; wide?: boolean; children: ReactNode; reset?: ReactNode }) {
  return (
    <section className={`bd-card${wide ? " bd-card--wide" : ""}`}>
      <div className="bd-card__head">
        <span className="bd-card__title">
          <Icon name={icon} size={14} />
          {title}
        </span>
        {sub ? <span className="bd-card__sub">{sub}</span> : null}
        {reset}
      </div>
      {children}
    </section>
  );
}

function MarginsEditor({ view, f, zone, label }: { view: EditorView; f: FormatModel; zone: "doc" | "script"; label: string }) {
  const t = useT();
  const m = f.page[zone];
  const set = (k: keyof typeof m, v: number) => updateFormat(view, (x) => ({ ...x, page: { ...x.page, [zone]: { ...x.page[zone], [k]: v } } }), t("Customised"));
  const inner = f.page.mirror ? t("Inner") : t("Left");
  const outer = f.page.mirror ? t("Outer") : t("Right");
  return (
    <div>
      <div className="bd-flabel">{label}</div>
      <div className="bd-margins">
        <Row label={t("Top")}>
          <Num label={t("Top")} value={m.top} unit="mm" step={1} max={80} width={52} onCommit={(v) => set("top", v)} />
        </Row>
        <Row label={t("Bottom")}>
          <Num label={t("Bottom")} value={m.bottom} unit="mm" step={1} max={80} width={52} onCommit={(v) => set("bottom", v)} />
        </Row>
        <Row label={inner}>
          <Num label={inner} value={m.inner} unit="mm" step={1} max={80} width={52} onCommit={(v) => set("inner", v)} />
        </Row>
        <Row label={outer}>
          <Num label={outer} value={m.outer} unit="mm" step={1} max={80} width={52} onCommit={(v) => set("outer", v)} />
        </Row>
      </div>
    </div>
  );
}

function HeaderEditor({ view, f, which }: { view: EditorView; f: FormatModel; which: "header" | "footer" }) {
  const t = useT();
  const hf = f[which];
  const opts = HEADER_FIELDS.map((o) => ({ value: o.value, label: t(o.label) }));
  const set = (k: "left" | "center" | "right", v: HeaderField) => updateFormat(view, (x) => ({ ...x, [which]: { ...x[which], [k]: v } }), t("Customised"));
  return (
    <div>
      <div className="bd-flabel">{which === "header" ? t("Header") : t("Footer")}</div>
      <div className="bd-hf-row">
        <Select label={f.page.mirror ? t("Inner") : t("Left")} value={hf.left} options={opts} onChange={(v) => set("left", v)} />
        <Select label={t("Centre")} value={hf.center} options={opts} onChange={(v) => set("center", v)} />
        <Select label={f.page.mirror ? t("Outer") : t("Right")} value={hf.right} options={opts} onChange={(v) => set("right", v)} />
      </div>
    </div>
  );
}

/** Numbering of acts and scenes, and what the scene heading shows. */
function PartsCard({ view, data }: { view: EditorView; data: DocData }) {
  const t = useT();
  const f = data.format;
  const p = f.partition;
  const up = (patch: Partial<FormatModel["partition"]>) => updateFormat(view, (x) => ({ ...x, partition: { ...x.partition, ...patch } }), t("Customised"));
  const numOpts = (kind: "act" | "scene", word: SceneWord = "full") =>
    (["words", "roman", "arabic"] as Numbering[]).map((v) => ({ value: v, label: partLabel(kind, 7, v, data.lang, word) }));
  const sceneNum = p.sceneNumbering ?? p.numbering;
  const word = p.sceneWord ?? "full";
  return (
    <div className="bd-rules" style={{ marginTop: 14 }}>
      <Row label={t("Acts")}>
        <Seg<Numbering> label={t("Numbering of acts")} value={p.numbering} onChange={(v) => up({ numbering: v })} options={numOpts("act")} />
      </Row>
      <Row label={t("Scenes")}>
        <Seg<Numbering> label={t("Numbering of scenes")} value={sceneNum} onChange={(v) => up({ sceneNumbering: v })} options={numOpts("scene", word)} />
      </Row>
      <Row label={t("Scene word")}>
        <Seg<SceneWord>
          label={t("Scene word")}
          value={word}
          onChange={(v) => up({ sceneWord: v })}
          options={(["full", "short", "none"] as SceneWord[]).map((v) => ({ value: v, label: partLabel("scene", 7, sceneNum, data.lang, v) }))}
        />
      </Row>
      <Check checked={p.sceneTitle !== false} onChange={(v) => up({ sceneTitle: v })}>
        {t("Print the title of the scene under its heading")}
      </Check>
      <Check checked={p.sceneResetPerAct} onChange={(v) => up({ sceneResetPerAct: v })}>
        {t("Scenes start again from one in every act")}
      </Check>
    </div>
  );
}

/** How lists are laid out: name and description in a line, or in two columns like speeches. */
function ListsCard({ view, f }: { view: EditorView; f: FormatModel }) {
  const t = useT();
  const l: ListLayout = { ...DEFAULT_LISTS, ...(f.lists ?? {}) };
  const up = (patch: Partial<ListLayout>) => updateFormat(view, (x) => ({ ...x, lists: { ...DEFAULT_LISTS, ...(x.lists ?? {}), ...patch } }), t("Customised"));
  const st = f.styles.list;
  return (
    <div className="bd-rules" style={{ marginTop: 14 }}>
      <div className="bd-section-title" style={{ marginTop: 0 }}>
        {t("Lists")}
      </div>
      <Row label={t("Layout")}>
        <Seg<ListLayout["layout"]>
          label={t("Layout")}
          value={l.layout}
          onChange={(v) => up({ layout: v })}
          options={[
            { value: "inline", label: t("Name, description") },
            { value: "columns", label: t("In columns, like speeches") },
          ]}
        />
      </Row>
      {l.layout === "columns" ? (
        <Row label={t("Name column")}>
          <Num label={t("Name column")} value={l.column} unit="mm" step={1} min={0} max={100} onCommit={(v) => up({ column: v })} />
          <Button variant="sm" disabled={!l.column} onClick={() => up({ column: 0 })}>
            {t("Automatic")}
          </Button>
        </Row>
      ) : (
        <Row label={t("Between name and description")}>
          <input className="ts-input" style={{ width: 70 }} value={l.separator} aria-label={t("Between name and description")} onChange={(e) => up({ separator: e.currentTarget.value })} />
        </Row>
      )}
      <Row label={t("Indent from the margin")}>
        <Num label={t("Indent from the margin")} value={l.indent} unit="mm" step={1} min={0} max={100} onCommit={(v) => up({ indent: v })} />
      </Row>
      <Row label={t("Space between entries")}>
        <Num label={t("Space between entries")} value={st.after} unit="pt" step={1} max={40} onCommit={(v) => setStyle(view, "list", { after: v }, t("Customised"))} />
      </Row>
      <Row label={t("Space before groups")}>
        <Num label={t("Space before groups")} value={st.before} unit="pt" step={1} max={60} onCommit={(v) => setStyle(view, "list", { before: v }, t("Customised"))} />
      </Row>
      <Row label={t("Line spacing")}>
        <Num label={t("Line spacing")} value={st.lineHeight} step={0.05} min={0.8} max={3} onCommit={(v) => setStyle(view, "list", { lineHeight: v }, t("Customised"))} />
      </Row>
    </div>
  );
}

function RulesCard({ view, f }: { view: EditorView; f: FormatModel }) {
  const t = useT();
  const up = (fn: (f: FormatModel) => FormatModel) => updateFormat(view, fn, t("Customised"));
  const opt = (k: keyof FormatModel["options"], label: string) => (
    <Check checked={!!f.options[k]} onChange={(v) => up((x) => ({ ...x, options: { ...x.options, [k]: v } }))}>
      {label}
    </Check>
  );
  return (
    <div className="bd-rules">
      {opt("widows", t("No single lines at the top or bottom of a page"))}
      {opt("continued", t("A speech split over two pages repeats the name"))}
      {opt("keepDirection", t("A stage direction stays with the speech that follows"))}
      {opt("hyphenate", t("Hyphenate long words"))}
      {opt("smartPunctuation", t("Typographic quotes and dashes while typing"))}
      <Row label={t("Lines kept after a heading")}>
        <Num label={t("Lines kept after a heading")} value={f.partition.keepLines} step={1} min={1} max={8} width={48} onCommit={(v) => up((x) => ({ ...x, partition: { ...x.partition, keepLines: Math.round(v) } }))} />
      </Row>
      {f.options.lineNumbers ? (
        <Row label={t("Number every")}>
          <Seg
            label={t("Number every")}
            value={String(f.options.lineNumbersEvery) as "1" | "5" | "10"}
            onChange={(v) => up((x) => ({ ...x, options: { ...x.options, lineNumbersEvery: Number(v) as 1 | 5 | 10 } }))}
            options={[
              { value: "1", label: "1" },
              { value: "5", label: "5" },
              { value: "10", label: "10" },
            ]}
          />
        </Row>
      ) : null}
    </div>
  );
}

/** Puts the whole format back as in its model; the watermark of the script is kept. */
function RestoreAll({ view, f }: { view: EditorView; f: FormatModel }) {
  const t = useT();
  const userModels = useSettings((s) => s.settings.userModels);
  const base = baseModel(f, userModels);
  return (
    <Button variant="sm" title={t("Back to the model “{name}”, as it is", { name: base.name })} onClick={() => applyModel(view, base)}>
      <Icon name="undo" size={13} />
      {t("Restore the whole model")}
    </Button>
  );
}

/* ------------------------------------------------------------------ */
/* Phase                                                                */
/* ------------------------------------------------------------------ */

const TABS: { key: FormatTab; label: string; icon: IconName }[] = [
  { key: "speeches", label: "Speeches", icon: "speech" },
  { key: "parts", label: "Acts and scenes", icon: "frame" },
  { key: "title", label: "Title page and lists", icon: "title" },
  { key: "page", label: "Page and margins", icon: "margins" },
  { key: "header", label: "Header and footer", icon: "header" },
  { key: "rules", label: "Typesetting rules", icon: "sparkle" },
];

/** The section of Formatta where an element is shown. */
function tabOf(key: string): FormatTab {
  if (key.startsWith("cat:")) return "speeches";
  if (["act", "tableau", "scene", "place"].includes(key)) return "parts";
  if (["title", "subtitle", "credits", "section", "list", "body"].includes(key)) return "title";
  if (key === "header") return "header";
  if (key === "page") return "page";
  if (key === "rules") return "rules";
  return "speeches";
}

export function FormatPhase() {
  const t = useT();
  const { view, data } = useScript();
  const sel = useUi((s) => s.formatElement);
  const tab = useUi((s) => s.formatTab);
  const navHidden = useUi((s) => s.hidden.formatNav);
  const pages = useDoc((s) => s.pages);
  if (!view || !data) return null;
  const f = data.format;
  const size = PAGE_SIZES[f.page.size] ?? PAGE_SIZES.A4;
  const catIcon = (icon: string): IconName => (CAT_ICONS as Record<string, IconName>)[icon] ?? "tags";
  const pickElement = (key: string) => {
    const ui = useUi.getState();
    ui.setFormatElement(key);
    ui.setFormatTab(tabOf(key));
  };
  /** A section tab selects an element of that section, so the list on the left always shows where you are. */
  const pickTab = (tab: FormatTab) => {
    const ui = useUi.getState();
    ui.setFormatTab(tab);
    if (tabOf(sel) === tab) return;
    const first = { speeches: "speaker", parts: "act", title: "title", page: "page", header: "header", rules: "rules" }[tab];
    ui.setFormatElement(first);
  };
  return (
    <>
      <RibbonShell>
        <FormatRibbon view={view} data={data} />
      </RibbonShell>
      <div className="bd-format">
        {navHidden ? (
          <FoldRail panel="formatNav" side="left" label={t("Elements")} />
        ) : (
          <nav className="bd-format__elements" aria-label={t("Elements")}>
            <div className="bd-panel-head" style={{ padding: "4px 4px 0 8px" }}>
              <span className="bd-format__head" style={{ padding: 0 }}>
                {t("Elements")}
              </span>
              <FoldButton panel="formatNav" side="left" />
            </div>
            {ELEMENT_GROUPS.map((g) => (
              <div key={g.label}>
                <div className="bd-format__head">{t(g.label)}</div>
                {g.items.map((e) => (
                  <button key={e.key} type="button" className="bd-tree-item" aria-current={sel === e.key} onClick={() => pickElement(e.key)}>
                    <Icon name={e.icon} size={14} />
                    <span className="bd-tree-item__label">{t(e.label)}</span>
                  </button>
                ))}
              </div>
            ))}
            <div className="bd-format__head">{t("Categories in the text")}</div>
            {data.categories.map((c) => (
              <button key={c.id} type="button" className="bd-tree-item" aria-current={sel === `cat:${c.id}`} onClick={() => pickElement(`cat:${c.id}`)}>
                <Icon name={catIcon(c.icon)} size={14} />
                <span className="bd-tree-item__label">{c.name}</span>
              </button>
            ))}
          </nav>
        )}
        <Inspector view={view} data={data} />
        <main className="bd-format__main">
          <div className="bd-format-tabs" role="tablist" aria-label={t("Sections")}>
            {TABS.map((x) => (
              <button key={x.key} type="button" role="tab" className="bd-format-tab" aria-selected={tab === x.key} onClick={() => pickTab(x.key)}>
                <Icon name={x.icon} size={14} />
                {t(x.label)}
              </button>
            ))}
          </div>
          <div className="bd-format__grid bd-format__grid--one">
            {tab === "speeches" ? (
              <Card wide icon="speech" title={t("Speeches")} sub={t("Click any part of the example to change its style")} reset={<ResetButton view={view} f={f} part={TAB_PARTS.speeches} />}>
                <SpeechSample data={data} />
              </Card>
            ) : null}
            {tab === "parts" ? (
              <Card wide icon="frame" title={t("Acts and scenes")} sub={t("Click any part of the example to change its style")} reset={<ResetButton view={view} f={f} part={TAB_PARTS.parts} />}>
                <PartitionSample data={data} />
                <PartsCard view={view} data={data} />
              </Card>
            ) : null}
            {tab === "title" ? (
              <Card wide icon="title" title={t("Title page and lists")} sub={t("Click any part of the example to change its style")} reset={<ResetButton view={view} f={f} part={TAB_PARTS.title} />}>
                <TitleSample data={data} />
                <ListsCard view={view} f={f} />
              </Card>
            ) : null}
            {tab === "page" ? (
              <Card wide icon="margins" title={t("Page and margins")} sub={`${f.page.size} · ${size.w} × ${size.h} mm`} reset={<ResetButton view={view} f={f} part={TAB_PARTS.page} />}>
                <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                  <PageSample f={f} />
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 0 }}>
                    <Check checked={f.page.mirror} onChange={(v) => updateFormat(view, (x) => withMirror(x, v), t("Customised"))}>
                      {t("Two-sided, for printing on both sides: left-hand pages mirror right-hand ones (inner and outer margins, header and footer), as in a book")}
                    </Check>
                    <MarginsEditor view={view} f={f} zone="script" label={t("Script pages")} />
                    <MarginsEditor view={view} f={f} zone="doc" label={t("Title page and lists (dashed)")} />
                  </div>
                </div>
              </Card>
            ) : null}
            {tab === "header" ? (
              <Card wide icon="header" title={t("Header and footer")} sub={pages && !pages.continuous ? t("{n} pages", { n: pages.pages.length }) : undefined} reset={<ResetButton view={view} f={f} part={TAB_PARTS.header} />}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {f.page.mirror ? <div className="bd-help" style={{ marginTop: 0 }}>{t("Two-sided pages: on left-hand pages the inner and outer fields swap sides, as in a book.")}</div> : null}
                  <HeaderEditor view={view} f={f} which="header" />
                  <Check checked={f.header.onDocPages} onChange={(v) => updateFormat(view, (x) => ({ ...x, header: { ...x.header, onDocPages: v } }), t("Customised"))}>
                    {t("Also on the title page and lists")}
                  </Check>
                  <HeaderEditor view={view} f={f} which="footer" />
                  <Check checked={f.footer.onFirstPage} onChange={(v) => updateFormat(view, (x) => ({ ...x, footer: { ...x.footer, onFirstPage: v } }), t("Customised"))}>
                    {t("Also on the first page")}
                  </Check>
                </div>
              </Card>
            ) : null}
            {tab === "rules" ? (
              <Card wide icon="sparkle" title={t("Typesetting rules")} sub={t("Bardo applies them while you write")} reset={<ResetButton view={view} f={f} part={TAB_PARTS.rules} />}>
                <RulesCard view={view} f={f} />
              </Card>
            ) : null}
          </div>
        </main>
      </div>
      <StatusBar>
        <div className="bd-status" style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
          <Icon name="layers" size={13} />
          <span>{f.custom ? `${t("Customised")} · ${t("from {name}", { name: baseName(f) })}` : f.name}</span>
          <span className="bd-status__sep" />
          <span>{pages && !pages.continuous ? t("{n} pages", { n: pages.pages.length }) : t("Continuous view")}</span>
          <span style={{ flex: 1 }} />
          <span className="ts-muted">{t("Changes apply to the whole script. Ctrl Z undoes them.")}</span>
          {f.custom ? <RestoreAll view={view} f={f} /> : null}
        </div>
      </StatusBar>
    </>
  );
}
