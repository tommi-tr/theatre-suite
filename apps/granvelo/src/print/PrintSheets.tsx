import type { ReactNode } from "react";
import type { Lang, TFunc } from "@theatre-suite/core";
import { fmtNum } from "../lib/format";
import type { Stage } from "../model/types";
import { PlotDrawing } from "../plot/PlotDrawing";
import { PlotSymbol } from "../plot/glyphs";
import type { PlotLayout } from "../plot/layout";
import type { ListData, ListRow } from "./printData";

/**
 * The electricians' sheets, on white paper: the light plot (the same drawing of the screen, in ink) and the list of
 * lights. They take everything as props (no stores, no context), so the same markup is shown in the preview and handed to
 * the printer. Nothing needs colour: types are told apart by their symbol, a light not used is dashed.
 */

export type Paper = "a4" | "a3";
/** On A3 the list goes next to the drawing, up to this many lines (lights and places). */
const BESIDE_MAX = 46;
export const listFitsBeside = (list: ListData): boolean => list.lights + list.groups.length * 1.4 <= BESIDE_MAX;

function Head({ title, what, date, children }: { title: string; what: string; date: string; children?: ReactNode }) {
  return (
    <header className="gv-sheet__head">
      <h1>{title.trim() || "—"}</h1>
      <span className="gv-sheet__what">{what}</span>
      {children}
      <span className="gv-sheet__date">{date}</span>
    </header>
  );
}

const count = (t: TFunc, list: ListData) => `${list.lights === 1 ? t("1 light") : t("{n} lights", { n: list.lights })}${list.unused > 0 ? ` · ${list.unused === 1 ? t("1 not used") : t("{n} not used", { n: list.unused })}` : ""}`;

export function PlotSheet({ t, lang, title, date, plot, stage, aim, paper, list }: { t: TFunc; lang: Lang; title: string; date: string; plot: PlotLayout; stage: Stage; aim: boolean; paper: Paper; list?: ListData }) {
  const n = (v: number) => fmtNum(v, lang, 2);
  const { box: b } = plot;
  return (
    <section className={`gv-sheet gv-sheet--plot gv-sheet--${paper}`} aria-label={t("Light plot")}>
      <Head title={title} what={t("Light plot")} date={date}>
        <span className="gv-sheet__note">{t("Stage {w} × {d} m, {h} m high", { w: n(stage.width), d: n(stage.depth), h: n(stage.height) })}</span>
      </Head>
      <div className="gv-sheet__body">
        <svg className="gv-sheet__plot" viewBox={`${b.x0} ${b.y0} ${b.x1 - b.x0} ${b.y1 - b.y0}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={t("Light plot")}>
          <PlotDrawing t={t} plot={plot} aim={aim} />
        </svg>
        {list ? (
          <aside className="gv-sheet__beside">
            <h2>{t("List of lights")}</h2>
            <table className="gv-sheet__table gv-sheet__table--tight">
              {list.groups.map((g) => (
                <tbody key={g.key}>
                  <tr className="gv-sheet__group">
                    <th colSpan={4}>{g.title}</th>
                  </tr>
                  {g.rows.map((r) => (
                    <tr key={r.id} className={r.unused ? "is-unused" : undefined}>
                      <td className="is-num">{r.number}</td>
                      <td className="is-sym">
                        <PlotSymbol glyph={r.glyph} size={15} />
                      </td>
                      <td>{r.name}</td>
                      <td className="is-num is-dmx">{r.range}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </aside>
        ) : null}
      </div>
      <footer className="gv-sheet__key" aria-label={t("Key")}>
        {plot.legend.map((e) => (
          <span key={e.name}>
            <PlotSymbol glyph={e.glyph} size={17} /> {e.name} × {e.count}
          </span>
        ))}
        {plot.marks.floor ? (
          <span>
            <svg width="14" height="14" aria-hidden="true">
              <path d="M2 9h10" stroke="var(--gp-ink-3)" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            {t("on the floor")}
          </span>
        ) : null}
        {plot.lights.some((l) => l.unused) ? (
          <span>
            <svg width="20" height="14" aria-hidden="true">
              <path d="M2 7h16" stroke="var(--gp-ink-2)" strokeWidth="1.4" strokeDasharray="3 2.6" />
            </svg>
            {t("not used")}
          </span>
        ) : null}
        <span className="gv-sheet__hint">{t("Above each light its number, below its DMX channels.")}</span>
      </footer>
    </section>
  );
}

/** The list of lights, grouped by position. */
export function ListSheet({ t, title, date, list }: { t: TFunc; title: string; date: string; list: ListData }) {
  const cells = (r: ListRow) => (
    <tr key={r.id} className={r.unused ? "is-unused" : undefined}>
      <td className="is-num">{r.number}</td>
      <td className="is-sym">
        <PlotSymbol glyph={r.glyph} size={17} />
      </td>
      <td>
        {r.name}
        {r.unused ? <em>{t("not used")}</em> : null}
      </td>
      <td>{r.type}</td>
      <td className="is-num">{r.channels}</td>
      <td className="is-num is-dmx">{r.range}</td>
      <td>{r.position}</td>
    </tr>
  );
  return (
    <section className="gv-sheet gv-sheet--list" aria-label={t("List of lights")}>
      <Head title={title} what={t("List of lights")} date={date}>
        <span className="gv-sheet__note">{count(t, list)}</span>
      </Head>
      <table className="gv-sheet__table">
        <thead>
          <tr>
            <th className="is-num">{t("No.")}</th>
            <th />
            <th>{t("Name")}</th>
            <th>{t("Type")}</th>
            <th className="is-num">{t("Channels")}</th>
            <th className="is-num">DMX</th>
            <th>{t("Position")}</th>
          </tr>
        </thead>
        {list.groups.map((g) => (
          <tbody key={g.key}>
            <tr className="gv-sheet__group">
              <th colSpan={7}>
                {g.title}
                {g.detail ? <span> · {g.detail}</span> : null}
              </th>
            </tr>
            {g.rows.map(cells)}
          </tbody>
        ))}
      </table>
    </section>
  );
}
