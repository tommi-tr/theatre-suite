import { useState } from "preact/hooks";
import { addDays, capital, dayLabel, dayShort, durationLabel, endTime, isDay, isTime, minutesBetween, monthLabel, seriesDates, sortDates, timeRange, totalsFor, WEEKDAYS, type RehearsalDate } from "@theatre-suite/rehearsals";
import { LIMITS, newId } from "../lib/prove/model";
import type { TabProps } from "./organiser";
import { Button, Dialog, Empty, Field, IconButton, Mark, Segmented } from "./ui";

/** Tab 1: the dates that could work. */
export function Dates(p: TabProps) {
  const { t, lang, today, view, board, store, toast } = p;
  const [edit, setEdit] = useState<RehearsalDate | null>(null);
  const [showPast, setShowPast] = useState(false);
  const dates = sortDates(view.doc.dates);
  const past = dates.filter((d) => d.day < today);
  const coming = dates.filter((d) => d.day >= today);

  const remove = (d: RehearsalDate) => {
    const plan = view.doc.plan.filter((x) => x.dateId === d.id);
    store.change((doc) => ({ ...doc, dates: doc.dates.filter((x) => x.id !== d.id), plan: doc.plan.filter((x) => x.dateId !== d.id) }));
    toast({ text: t.dRemoved, undo: () => store.change((doc) => (doc.dates.some((x) => x.id === d.id) ? doc : { ...doc, dates: [...doc.dates, d], plan: [...doc.plan, ...plan] })) });
  };

  const row = (d: RehearsalDate) => {
    const n = totalsFor(board.people, d.id);
    const published = view.published?.dates.some((x) => x.id === d.id && x.status === "confirmed");
    return (
      <li key={d.id} class={`pv-date ${d.status === "cancelled" ? "is-cancelled" : ""}`}>
        <DayBlock day={d.day} lang={lang} />
        <div class="pv-date__main">
          <div class="pv-date__when">
            <span class="mono">{timeRange(d)}</span>
            {d.status !== "open" && <span class={`pv-badge pv-badge--${d.status}`}>{t[d.status]}</span>}
          </div>
          <div class="pv-date__where">{[d.place, d.note].filter(Boolean).join(" · ") || durationLabel(d.minutes)}</div>
        </div>
        {board.people.length > 0 && (
          <div class="pv-tally">
            {(["yes", "maybe", "no"] as const).map((s) => (
              <span key={s} class={n[s] ? "" : "is-zero"}>
                <Mark t={t} state={s} size={14} />
                <span class="mono">{n[s]}</span>
              </span>
            ))}
          </div>
        )}
        <div class="pv-date__do">
          <IconButton icon="pencil" label={`${t.edit}: ${dayLabel(d.day, lang)}`} onClick={() => setEdit(d)} />
          {/* A rehearsal the actors have already seen is cancelled in the plan, not made to disappear. */}
          {!published && <IconButton icon="trash" label={`${t.remove}: ${dayLabel(d.day, lang)}`} onClick={() => remove(d)} />}
        </div>
      </li>
    );
  };

  const months: Array<[string, RehearsalDate[]]> = [];
  for (const d of coming) {
    const m = monthLabel(d.day, lang);
    if (months.at(-1)?.[0] === m) months.at(-1)![1].push(d);
    else months.push([m, [d]]);
  }

  return (
    <div class="pv-split">
      <div class="pv-split__main">
        {dates.length === 0 && <Empty title={t.dEmptyTitle} text={t.dEmptyText} />}
        {past.length > 0 && (
          <div class="pv-past">
            <button type="button" class="pv-textbtn" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
              {t.dPast(past.length)}
            </button>
            {showPast && <ul class="pv-dates">{past.map(row)}</ul>}
          </div>
        )}
        {months.map(([m, list]) => (
          <section key={m}>
            <h2 class="pv-month">{m}</h2>
            <ul class="pv-dates">{list.map(row)}</ul>
          </section>
        ))}
      </div>
      <AddDates {...p} />
      {edit && <EditDate {...p} date={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

export function DayBlock({ day, lang }: { day: string; lang: "it" | "en" }) {
  const [wd, n, m] = dayShort(day, lang).split(" ");
  return (
    <div class="pv-day">
      <span class="pv-sr">{dayLabel(day, lang)}</span>
      <span class="pv-day__w mono" aria-hidden="true">
        {wd}
      </span>
      <span class="pv-day__n" aria-hidden="true">
        {n}
      </span>
      <span class="pv-day__m mono" aria-hidden="true">
        {m}
      </span>
    </div>
  );
}

function AddDates({ t, lang, today, view, store, toast }: TabProps) {
  const last = sortDates(view.doc.dates).at(-1);
  const [mode, setMode] = useState<"one" | "many">("one");
  const [day, setDay] = useState(() => addDays(last && last.day > today ? last.day : today, 1));
  const [until, setUntil] = useState(() => addDays(today, 60));
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [start, setStart] = useState(last?.time ?? "21:00");
  const [end, setEnd] = useState(last ? endTime(last.time, last.minutes) : "23:00");
  const [place, setPlace] = useState(last?.place ?? "");
  const [note, setNote] = useState("");

  const valid = isDay(day) && isTime(start) && isTime(end) && start !== end;
  const already = view.doc.dates.some((d) => d.day === day && d.time === start);
  const series = mode === "many" && valid ? seriesDates({ weekdays, from: day, until, start, end, place, note }, view.doc.dates) : [];
  const room = LIMITS.dates - view.doc.dates.length;
  const list = mode === "one" ? (valid && !already ? [{ day, time: start, minutes: minutesBetween(start, end), place: place.trim(), note: note.trim() }] : []) : series;
  const tooMany = list.length > room;
  // Monday first in Italy and in Britain.
  const week = [1, 2, 3, 4, 5, 6, 0];

  const add = (e: Event) => {
    e.preventDefault();
    if (!list.length || tooMany) return;
    const fresh = list.map((d) => ({ ...d, id: newId(), status: "open" as const }));
    store.change((doc) => ({ ...doc, dates: [...doc.dates, ...fresh] }));
    toast({ text: t.dAdded(fresh.length), undo: () => store.change((doc) => ({ ...doc, dates: doc.dates.filter((d) => !fresh.some((f) => f.id === d.id)) })) });
    if (mode === "one") setDay(addDays(day, 1));
    setNote("");
  };

  return (
    <form class="pv-card pv-split__side" onSubmit={add} aria-labelledby="add-dates">
      <h2 id="add-dates" class="pv-card__t">
        {t.dAddTitle}
      </h2>
      <Segmented
        label={t.dAddTitle}
        value={mode}
        onChange={setMode}
        options={[
          { value: "one", label: t.dOne },
          { value: "many", label: t.dMany },
        ]}
      />
      {mode === "many" && (
        <fieldset class="pv-week">
          <legend class="pv-label">{t.dWeekdays}</legend>
          <div>
            {week.map((w) => (
              <label key={w}>
                <input type="checkbox" checked={weekdays.includes(w)} onChange={() => setWeekdays(weekdays.includes(w) ? weekdays.filter((x) => x !== w) : [...weekdays, w])} />
                <span aria-hidden="true">{WEEKDAYS[lang][w].slice(0, 3)}</span>
                <span class="pv-sr">{WEEKDAYS[lang][w]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div class="pv-two">
        <Field label={mode === "one" ? t.dDay : t.dFrom} hint={mode === "one" && isDay(day) ? capital(dayLabel(day, lang)) : undefined} class={mode === "one" ? "pv-two__all" : ""}>
          {(id) => <input id={id} type="date" required class="pv-input" min={today} value={day} onInput={(e) => setDay(e.currentTarget.value)} />}
        </Field>
        {mode === "many" && <Field label={t.dUntil}>{(id) => <input id={id} type="date" required class="pv-input" min={day} value={until} onInput={(e) => setUntil(e.currentTarget.value)} />}</Field>}
        <Field label={t.dStart}>{(id) => <input id={id} type="time" required class="pv-input" value={start} onInput={(e) => setStart(e.currentTarget.value)} />}</Field>
        <Field label={t.dEnd}>{(id) => <input id={id} type="time" required class="pv-input" value={end} onInput={(e) => setEnd(e.currentTarget.value)} />}</Field>
      </div>
      <Field label={`${t.dPlace} (${t.optional})`}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.place} value={place} placeholder={t.dPlacePh} onInput={(e) => setPlace(e.currentTarget.value)} />}</Field>
      <Field label={`${t.dNote} (${t.optional})`}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.dateNote} value={note} placeholder={t.dNotePh} onInput={(e) => setNote(e.currentTarget.value)} />}</Field>
      {mode === "one" && valid && already && <p class="pv-hint">{t.dAlready}</p>}
      {mode === "many" && !list.length && <p class="pv-hint">{t.dNoneInSeries}</p>}
      {tooMany && <p class="pv-error">{t.dMax(LIMITS.dates)}</p>}
      <Button type="submit" look="dark" icon="plus" class="pv-wide" disabled={!list.length || tooMany}>
        {mode === "one" ? t.dAddOne : list.length ? t.dAddMany(list.length) : t.dAddTitle}
      </Button>
    </form>
  );
}

function EditDate({ t, lang, view, board, store, date, onClose }: TabProps & { date: RehearsalDate; onClose: () => void }) {
  const [day, setDay] = useState(date.day);
  const [start, setStart] = useState(date.time);
  const [end, setEnd] = useState(endTime(date.time, date.minutes));
  const [place, setPlace] = useState(date.place);
  const [note, setNote] = useState(date.note);
  const ok = isDay(day) && isTime(start) && isTime(end) && start !== end;
  const moved = day !== date.day || start !== date.time;
  const answered = board.people.some((p) => p.answers[date.id]);
  const clash = view.doc.dates.some((d) => d.id !== date.id && d.day === day && d.time === start);
  return (
    <Dialog
      t={t}
      title={`${t.dEditTitle}: ${dayShort(date.day, lang)}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button
            look="dark"
            disabled={!ok || clash}
            onClick={() => {
              store.change((doc) => ({ ...doc, dates: doc.dates.map((d) => (d.id === date.id ? { ...d, day, time: start, minutes: minutesBetween(start, end), place: place.trim(), note: note.trim() } : d)) }));
              onClose();
            }}
          >
            {t.save}
          </Button>
        </>
      }
    >
      <div class="pv-two">
        <Field label={t.dDay} hint={isDay(day) ? capital(dayLabel(day, lang)) : undefined} class="pv-two__all">
          {(id) => <input id={id} type="date" class="pv-input" value={day} onInput={(e) => setDay(e.currentTarget.value)} />}
        </Field>
        <Field label={t.dStart}>{(id) => <input id={id} type="time" class="pv-input" value={start} onInput={(e) => setStart(e.currentTarget.value)} />}</Field>
        <Field label={t.dEnd}>{(id) => <input id={id} type="time" class="pv-input" value={end} onInput={(e) => setEnd(e.currentTarget.value)} />}</Field>
      </div>
      <Field label={`${t.dPlace} (${t.optional})`}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.place} value={place} onInput={(e) => setPlace(e.currentTarget.value)} />}</Field>
      <Field label={`${t.dNote} (${t.optional})`}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.dateNote} value={note} onInput={(e) => setNote(e.currentTarget.value)} />}</Field>
      {clash && <p class="pv-error">{t.dAlready}</p>}
      {moved && answered && <p class="callout callout--warn">{t.dChangedWarn}</p>}
    </Dialog>
  );
}
