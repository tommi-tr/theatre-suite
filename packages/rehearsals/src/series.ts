import { addDays, isDay, isTime, minutesBetween, weekdayOf } from "./dates";
import type { RehearsalDate } from "./types";

export interface Series {
  /** Days of the week, 0 = Sunday … 6 = Saturday. */
  weekdays: number[];
  from: string;
  until: string;
  start: string;
  end: string;
  place: string;
  note: string;
}

export type NewDate = Omit<RehearsalDate, "id" | "status">;

/** Longest stretch a series may cover: one year and a half. */
export const SERIES_MAX_DAYS = 550;

/**
 * The dates of a series ("every Tuesday and Thursday 21:00–23:30 until 15 March"), without the ones
 * that are already there (same day and same time).
 */
export function seriesDates(s: Series, existing: readonly Pick<RehearsalDate, "day" | "time">[] = []): NewDate[] {
  if (!isDay(s.from) || !isDay(s.until) || !isTime(s.start) || !isTime(s.end) || s.until < s.from) return [];
  const have = new Set(existing.map((d) => `${d.day} ${d.time}`));
  const out: NewDate[] = [];
  const minutes = minutesBetween(s.start, s.end);
  for (let day = s.from, i = 0; day <= s.until && i < SERIES_MAX_DAYS; day = addDays(day, 1), i++) {
    if (!s.weekdays.includes(weekdayOf(day)) || have.has(`${day} ${s.start}`)) continue;
    out.push({ day, time: s.start, minutes, place: s.place.trim(), note: s.note.trim() });
  }
  return out;
}
