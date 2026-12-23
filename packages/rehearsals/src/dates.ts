import type { Lang, RehearsalDate } from "./types";

/* Days are `YYYY-MM-DD` strings and the arithmetic uses UTC, so the time zone of the device never
 * changes a date. */

export const WEEKDAYS: Record<Lang, readonly string[]> = {
  it: ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export const MONTHS: Record<Lang, readonly string[]> = {
  it: ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

const pad = (n: number, size = 2) => String(n).padStart(size, "0");

function parts(day: string): [number, number, number] {
  const [y, m, d] = day.split("-").map(Number);
  return [y, m, d];
}

function fromUtc(t: Date): string {
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Is it a real calendar day (30 February is not), between 2000 and 2199? */
export function isDay(day: string): boolean {
  if (!/^(20|21)\d{2}-\d{2}-\d{2}$/.test(day)) return false;
  const [y, m, d] = parts(day);
  return fromUtc(new Date(Date.UTC(y, m - 1, d))) === day;
}

export const isTime = (time: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(day: string): number {
  const [y, m, d] = parts(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = parts(day);
  return fromUtc(new Date(Date.UTC(y, m - 1, d + n)));
}

/** Local day of a Date object. */
export function todayKey(now = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "lunedì 4 novembre" · "Monday 4 November" */
export function dayLabel(day: string, lang: Lang): string {
  const [, m, d] = parts(day);
  return `${WEEKDAYS[lang][weekdayOf(day)]} ${d} ${MONTHS[lang][m - 1]}`;
}

/** "lun 4 nov" · "Mon 4 Nov" */
export function dayShort(day: string, lang: Lang): string {
  const [, m, d] = parts(day);
  return `${WEEKDAYS[lang][weekdayOf(day)].slice(0, 3)} ${d} ${MONTHS[lang][m - 1].slice(0, 3)}`;
}

/** "novembre 2026" */
export function monthLabel(day: string, lang: Lang): string {
  const [y, m] = parts(day);
  return `${MONTHS[lang][m - 1]} ${y}`;
}

const toMinutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** End time; after midnight it starts again from 00:00. */
export function endTime(time: string, minutes: number): string {
  const t = (toMinutes(time) + minutes) % (24 * 60);
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

/** Length between two times; an end earlier than the start is on the following day. */
export function minutesBetween(start: string, end: string): number {
  const d = toMinutes(end) - toMinutes(start);
  return d > 0 ? d : d + 24 * 60;
}

/** "21:00–23:30" */
export const timeRange = (d: Pick<RehearsalDate, "time" | "minutes">): string => `${d.time}–${endTime(d.time, d.minutes)}`;

/** "2 h", "1 h 30", "45 min" */
export function durationLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${pad(m)}` : `${h} h`;
}

export function sortDates<T extends Pick<RehearsalDate, "day" | "time">>(dates: readonly T[]): T[] {
  return [...dates].sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
}

/** "Enrico, Stefania e Paolo" */
export function joinNames(names: string[], lang: Lang): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${lang === "it" ? "e" : "and"} ${names[names.length - 1]}`;
}
