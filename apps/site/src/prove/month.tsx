import { useState } from "preact/hooks";
import { addDays, capital, dayLabel, monthLabel, WEEKDAYS, weekdayOf, type Lang } from "@theatre-suite/rehearsals";
import type { Strings } from "./strings";
import { IconButton, tableFocus, tableKeys } from "./ui";

// Monday first in Italy and in Britain.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** The first day of the month `by` months after the one of `day`. */
function monthStart(day: string, by = 0): string {
  const [y, m] = day.split("-").map(Number);
  const n = y * 12 + (m - 1) + by;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}-01`;
}

/** A month to tap: one day, or all its Tuesdays with a tap on "tue". In the last days of a month it opens on the next one. */
export function MonthPicker({ t, lang, today, picked, busy, onPick }: { t: Strings; lang: Lang; today: string; picked: Set<string>; busy: Set<string>; onPick: (days: Set<string>) => void }) {
  const [month, setMonth] = useState(() => monthStart(addDays(today, 6)));
  const lead = (weekdayOf(month) + 6) % 7;
  const days: string[] = [];
  for (let d = month; d.slice(0, 7) === month.slice(0, 7); d = addDays(d, 1)) days.push(d);
  const cells: Array<string | null> = [...Array<null>(lead).fill(null), ...days];
  const rows = Array.from({ length: Math.ceil(cells.length / 7) }, (_, r) => Array.from({ length: 7 }, (_, c) => cells[r * 7 + c] ?? null));
  const start = days.find((d) => d >= today);
  const name = monthLabel(month, lang);

  const toggle = (list: string[]) => {
    const next = new Set(picked);
    const all = list.every((d) => next.has(d));
    for (const d of list) all ? next.delete(d) : next.add(d);
    onPick(next);
  };

  return (
    <div class="pv-cal">
      <div class="pv-cal__head">
        <IconButton icon="prev" label={t.dPrev} disabled={month <= monthStart(today)} onClick={() => setMonth(monthStart(month, -1))} />
        <b aria-live="polite">{capital(name)}</b>
        <IconButton icon="next" label={t.dNext} onClick={() => setMonth(monthStart(month, 1))} />
      </div>
      <table onKeyDown={tableKeys} onFocusCapture={tableFocus} aria-label={capital(name)}>
        <thead>
          <tr>
            {WEEK.map((w) => {
              const list = days.filter((d) => d >= today && weekdayOf(d) === w);
              return (
                <th key={w} scope="col">
                  <button type="button" disabled={!list.length} aria-label={t.dAllOf(WEEKDAYS[lang][w], name)} title={t.dAllOf(WEEKDAYS[lang][w], name)} onClick={() => toggle(list)}>
                    {WEEKDAYS[lang][w].slice(0, 3)}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={`${month}-${r}`}>
              {row.map((d, c) => (
                <td key={c}>
                  {d && (
                    <button type="button" data-cell={`${r},${c}`} data-day={d} tabIndex={d === start ? 0 : -1} disabled={d < today} aria-pressed={picked.has(d)} aria-current={d === today ? "date" : undefined} aria-label={`${dayLabel(d, lang)}${busy.has(d) ? `, ${t.dHas}` : ""}`} onClick={() => toggle([d])}>
                      {Number(d.slice(8))}
                      {busy.has(d) && <i />}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
