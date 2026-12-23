/** Calendar files (`.ics`, RFC 5545) for phones and computer calendars. Times are local ("floating"). */

export interface CalendarEvent {
  uid: string;
  day: string;
  time: string;
  minutes: number;
  title: string;
  place: string;
  description: string;
  cancelled?: boolean;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 bytes continue on the next one, starting with a space; a letter is never cut in two. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 74) {
      out.push(cur);
      cur = "";
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** Start and end as `YYYYMMDDTHHMMSS`. */
export function eventTimes(e: Pick<CalendarEvent, "day" | "time" | "minutes">): { start: string; end: string } {
  const [y, m, d] = e.day.split("-").map(Number);
  const [hh, mm] = e.time.split(":").map(Number);
  const stamp = (extra: number) => new Date(Date.UTC(y, m - 1, d, hh, mm + extra)).toISOString().slice(0, 19).replace(/[-:]/g, "");
  return { start: stamp(0), end: stamp(Math.max(1, e.minutes)) };
}

export function icsCalendar(name: string, events: readonly CalendarEvent[], now = new Date()): string {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Theatre Suite//Prove//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    const { start, end } = eventTimes(e);
    // The sequence grows with time: importing the file again updates the events instead of doubling them.
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@prove.theatresuite`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(now.getTime() / 60000) - 29000000}`, `DTSTART:${start}`, `DTEND:${end}`);
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    lines.push(`STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** "Add to Google Calendar" address for one event: opens only if the person clicks it. */
export function googleCalendarUrl(e: CalendarEvent, timeZone: string): string {
  const { start, end } = eventTimes(e);
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${start}/${end}`, details: e.description, location: e.place, ctz: timeZone });
  return `https://calendar.google.com/calendar/render?${q}`;
}
