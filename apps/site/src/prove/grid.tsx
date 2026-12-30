import { capital, dayLabel, dayShort, monthLabel, shortNames, timeRange, type Lang, type RehearsalDate, type Reply } from "@theatre-suite/rehearsals";
import type { Strings } from "./strings";
import { Icon, tableFocus, tableKeys } from "./ui";

export interface GridPerson {
  id: string;
  name: string;
  answers: Record<string, { state: Reply; note?: string }>;
}

interface Props {
  t: Strings;
  lang: Lang;
  dates: RehearsalDate[];
  people: GridPerson[];
  onPerson?: (id: string) => void;
  onCell?: (person: string, date: string) => void;
  /** The scenes that can be rehearsed on each date, if there are scenes. */
  scenes?: { of: (date: string) => { full: number; maybe: number; all: number }; open: string; onOpen: (date: string) => void };
}

/**
 * Everything at a glance: a person on every row, a date on every column, and at the top how many can
 * come. The dates with the most "yes" stand out.
 */
export function AnswerGrid({ t, lang, dates, people, onPerson, onCell, scenes }: Props) {
  const names = shortNames(people);
  const count = (date: string, state: Reply) => people.filter((p) => p.answers[date]?.state === state).length;
  const yes = dates.map((d) => (d.status === "cancelled" ? 0 : count(d.id, "yes")));
  const top = Math.max(1, ...yes);
  const best = (i: number) => (yes[i] === top ? "is-best" : "");
  const off = (d: RehearsalDate) => (d.status === "cancelled" ? "is-cancelled" : "");
  const months: Array<{ name: string; n: number }> = [];
  const first = new Set<number>();
  dates.forEach((d, i) => {
    const name = monthLabel(d.day, lang);
    if (months.at(-1)?.name === name) months.at(-1)!.n += 1;
    else {
      months.push({ name, n: 1 });
      if (i) first.add(i);
    }
  });
  const cls = (i: number, d: RehearsalDate) => `${best(i)} ${off(d)} ${first.has(i) ? "is-month" : ""}`;

  return (
    <div class="pv-scroll pv-scroll--grid" tabIndex={-1}>
      <table class="pv-grid" onKeyDown={tableKeys} onFocusCapture={tableFocus}>
        <thead>
          <tr class="pv-grid__months">
            <td class="pv-stick" />
            {months.map((m, i) => (
              <th key={m.name} scope="colgroup" colSpan={m.n} class={i ? "is-month" : ""}>
                <span>{capital(m.name)}</span>
              </th>
            ))}
          </tr>
          <tr class="pv-grid__days">
            <td class="pv-stick" />
            {dates.map((d, i) => {
              const [wd, n] = dayShort(d.day, lang).split(" ");
              return (
                <th key={d.id} scope="col" class={cls(i, d)} title={[capital(dayLabel(d.day, lang)), timeRange(d), d.place, d.note, d.status !== "open" && t[d.status], yes[i] === top && t.aBest].filter(Boolean).join(" · ")}>
                  <span class="pv-sr">
                    {dayLabel(d.day, lang)}, {timeRange(d)}
                    {d.status !== "open" && `, ${t[d.status]}`}
                  </span>
                  <span aria-hidden="true">
                    <small>{wd}</small>
                    <b>{n}</b>
                    <small class="mono">{d.time}</small>
                  </span>
                  {d.status !== "open" && <i class={`pv-dot pv-dot--${d.status}`} />}
                </th>
              );
            })}
          </tr>
          <tr class="pv-grid__sum">
            <th scope="row" class="pv-stick">
              {t.aPresent}
            </th>
            {dates.map((d, i) => {
              const maybe = count(d.id, "maybe");
              return (
                <td key={d.id} class={cls(i, d)} aria-label={`${yes[i]} ${t.yes}, ${maybe} ${t.maybe}, ${count(d.id, "no")} ${t.no}`}>
                  <b>{count(d.id, "yes")}</b>
                  {maybe > 0 && <small>+{maybe}</small>}
                </td>
              );
            })}
          </tr>
          {scenes && (
            <tr class="pv-grid__sum">
              <th scope="row" class="pv-stick">
                {t.aScenes}
              </th>
              {dates.map((d, i) => {
                const s = scenes.of(d.id);
                const open = scenes.open === d.id;
                return (
                  <td key={d.id} class={cls(i, d)}>
                    <button type="button" class="pv-more" aria-expanded={open} aria-label={`${dayLabel(d.day, lang)}: ${t.aScenes} ${t.aScenesOf(s.full, s.all)}${s.maybe ? `, ${t.aWithMaybe(s.maybe)}` : ""}. ${open ? t.aHide : t.aShow}`} onClick={() => scenes.onOpen(open ? "" : d.id)}>
                      {s.full}/{s.all}
                    </button>
                  </td>
                );
              })}
            </tr>
          )}
        </thead>
        <tbody>
          {people.map((p, r) => (
            <tr key={p.id}>
              <th scope="row" class="pv-stick pv-grid__p">
                {onPerson ? (
                  <button type="button" onClick={() => onPerson(p.id)} title={p.name}>
                    {names.get(p.id)}
                  </button>
                ) : (
                  <span title={p.name}>{names.get(p.id)}</span>
                )}
              </th>
              {dates.map((d, i) => {
                const a = p.answers[d.id];
                const state = a?.state ?? "none";
                const text = `${p.name}, ${dayLabel(d.day, lang)}: ${t[state]}${a?.note ? `, ${t.aHasNote}: ${a.note}` : ""}`;
                const inside = (
                  <>
                    <Icon name={state} size={16} weight={2.8} />
                    {a?.note && <i class="pv-cell__note" />}
                  </>
                );
                return (
                  <td key={d.id} class={cls(i, d)}>
                    {onCell ? (
                      <button type="button" class={`pv-cell pv-cell--${state}`} data-cell={`${r},${i}`} tabIndex={r === 0 && i === 0 ? 0 : -1} title={text} aria-label={text} onClick={() => onCell(p.id, d.id)}>
                        {inside}
                      </button>
                    ) : (
                      <span class={`pv-cell pv-cell--${state}`} role="img" title={text} aria-label={text}>
                        {inside}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
