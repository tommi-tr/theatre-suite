/** Checks on what arrives from outside: unknown fields are dropped, wrong ones refused with their name. */
import { isDay, isTime, type Answer, type Character, type PlanItem, type RehearsalDate, type Scene } from "@theatre-suite/rehearsals";
import { ApiError } from "./http";
import { ID, LIMITS, type PersonPatch, type SessionDoc } from "../lib/prove/model";

type Obj = Record<string, unknown>;

const bad = (field: string): never => {
  throw new ApiError(400, "bad_request", { field });
};

/** Text without control characters; `lines` keeps the line breaks. */
export function text(v: unknown, field: string, max: number, { required = false, lines = false } = {}): string {
  if (v === undefined || v === null) return required ? bad(field) : "";
  if (typeof v !== "string") return bad(field);
  if (v.length > max * 4) return bad(field);
  let t = v.toWellFormed().normalize("NFC");
  // Control characters, and the invisible ones that reverse the direction of the text.
  t = lines ? t.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n") : t.replace(/\s+/g, " ");
  t = t.replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "").trim();
  if (t.length > max) return bad(field);
  if (required && !t) return bad(field);
  return t;
}

function list(v: unknown, field: string, max: number): Obj[] {
  if (!Array.isArray(v) || v.length > max) return bad(field);
  for (const x of v) if (!x || typeof x !== "object" || Array.isArray(x)) bad(field);
  return v as Obj[];
}

function id(v: unknown, field: string): string {
  return typeof v === "string" && ID.test(v) && v !== "constructor" ? v : bad(field);
}

function ids(v: unknown, field: string, max: number, known: Set<string>): string[] {
  if (!Array.isArray(v) || v.length > max) return bad(field);
  // References to things that are no longer there are dropped, not refused: another device may have just removed them.
  return [...new Set(v.map((x) => id(x, field)))].filter((x) => known.has(x));
}

function int(v: unknown, field: string, min: number, max: number): number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : bad(field);
}

function unique<T extends { id: string }>(items: T[], field: string): T[] {
  if (new Set(items.map((i) => i.id)).size !== items.length) bad(field);
  return items;
}

export function sessionDoc(raw: unknown): SessionDoc {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("doc");
  const r = raw as Obj;
  const dates = unique(
    list(r.dates, "dates", LIMITS.dates).map((d): RehearsalDate => {
      if (typeof d.day !== "string" || !isDay(d.day)) return bad("dates.day");
      if (typeof d.time !== "string" || !isTime(d.time)) return bad("dates.time");
      if (d.status !== "open" && d.status !== "confirmed" && d.status !== "cancelled") return bad("dates.status");
      return {
        id: id(d.id, "dates.id"),
        day: d.day,
        time: d.time,
        minutes: int(d.minutes, "dates.minutes", 5, 1440),
        place: text(d.place, "dates.place", LIMITS.place),
        note: text(d.note, "dates.note", LIMITS.dateNote),
        status: d.status,
      };
    }),
    "dates.id",
  );
  const characters = unique(
    list(r.characters, "characters", LIMITS.characters).map(
      (c): Character => ({ id: id(c.id, "characters.id"), name: text(c.name, "characters.name", LIMITS.characterName, { required: true }), bardoId: text(c.bardoId, "characters.bardoId", 100) }),
    ),
    "characters.id",
  );
  const cast = new Set(characters.map((c) => c.id));
  const scenes = unique(
    list(r.scenes, "scenes", LIMITS.scenes).map((s): Scene => {
      const needed = ids(s.needed, "scenes.needed", LIMITS.characters, cast);
      return {
        id: id(s.id, "scenes.id"),
        name: text(s.name, "scenes.name", LIMITS.sceneName, { required: true }),
        act: text(s.act, "scenes.act", LIMITS.act),
        needed,
        welcome: ids(s.welcome, "scenes.welcome", LIMITS.characters, cast).filter((c) => !needed.includes(c)),
        minutes: int(s.minutes, "scenes.minutes", 5, 600),
        times: int(s.times, "scenes.times", 1, 20),
        bardoId: text(s.bardoId, "scenes.bardoId", 100),
      };
    }),
    "scenes.id",
  );
  const dateIds = new Set(dates.map((d) => d.id));
  const sceneIds = new Set(scenes.map((s) => s.id));
  const seen = new Set<string>();
  const plan = list(r.plan, "plan", LIMITS.plan)
    .map((p): PlanItem => ({ dateId: id(p.dateId, "plan.dateId"), sceneId: id(p.sceneId, "plan.sceneId"), locked: p.locked === true }))
    .filter((p) => {
      const key = `${p.dateId}|${p.sceneId}`;
      if (!dateIds.has(p.dateId) || !sceneIds.has(p.sceneId) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const deadline = r.deadline ?? "";
  if (typeof deadline !== "string" || (deadline && !isDay(deadline))) return bad("deadline");
  return {
    lang: r.lang === "en" ? "en" : "it",
    title: text(r.title, "title", LIMITS.title, { required: true }),
    organiser: text(r.organiser, "organiser", LIMITS.organiser, { required: true }),
    note: text(r.note, "note", LIMITS.note, { lines: true }),
    deadline,
    showAnswers: r.showAnswers === true,
    allowMaybe: r.allowMaybe === true,
    dates,
    characters,
    scenes,
    plan,
  };
}

export function personPatch(raw: Obj): PersonPatch {
  const out: PersonPatch = {};
  if (raw.name !== undefined) out.name = text(raw.name, "name", LIMITS.name, { required: true });
  if (raw.roles !== undefined) {
    if (!Array.isArray(raw.roles) || raw.roles.length > LIMITS.roles) bad("roles");
    out.roles = [...new Set((raw.roles as unknown[]).map((x) => id(x, "roles")))];
  }
  if (raw.answers !== undefined) {
    if (!raw.answers || typeof raw.answers !== "object" || Array.isArray(raw.answers)) bad("answers");
    const entries = Object.entries(raw.answers as Obj);
    if (entries.length > LIMITS.dates) bad("answers");
    out.answers = Object.fromEntries(
      entries.map(([dateId, a]): [string, Answer | null] => {
        id(dateId, "answers");
        if (a === null) return [dateId, null];
        const x = a as Obj;
        if (typeof a !== "object" || (x.state !== "yes" && x.state !== "maybe" && x.state !== "no")) return bad("answers.state");
        return [dateId, { state: x.state, note: text(x.note, "answers.note", LIMITS.answerNote) }];
      }),
    );
  }
  return out;
}

/** Two names that a person would read as the same: capitals, accents and spaces do not count. */
export const nameKey = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() || name.trim();
