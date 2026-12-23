import { capital, dayLabel, dayShort, durationLabel, joinNames, sortDates, timeRange } from "./dates";
import { calledFor, missingPeople, shortNames, type SceneFit } from "./cast";
import { itemsOn, type Problem } from "./plan";
import type { CalendarEvent } from "./ics";
import type { Board, Lang, Person, PlanItem, RehearsalDate, Scene } from "./types";

/* Texts ready to paste in the company chat, and the explanations of the plan. Italian and English. */

const bySceneId = (scenes: readonly Scene[]) => new Map(scenes.map((s) => [s.id, s]));

const scenesOf = (items: readonly PlanItem[], scenes: Map<string, Scene>): Scene[] => items.map((p) => scenes.get(p.sceneId)).filter((s): s is Scene => !!s);

export interface Invite {
  title: string;
  organiser: string;
  deadline: string;
  link: string;
  dates: number;
}

export function inviteMessage(i: Invite, lang: Lang): string {
  const by = i.deadline ? dayLabel(i.deadline, lang) : "";
  return lang === "it"
    ? [
        `Prove di «${i.title}»: segniamo quando ci siamo.`,
        `Aprite il link, scrivete il vostro nome, scegliete i vostri personaggi e toccate Sì, Forse o No per ogni data${i.dates > 1 ? ` (sono ${i.dates})` : ""}. Ci vogliono due minuti.`,
        i.link,
        by ? `Rispondete entro ${by}. Grazie! ${i.organiser}` : `Grazie! ${i.organiser}`,
      ].join("\n\n")
    : [
        `Rehearsals of “${i.title}”: let's mark when we can come.`,
        `Open the link, write your name, choose your characters and tap Yes, Maybe or No for every date${i.dates > 1 ? ` (there are ${i.dates})` : ""}. It takes two minutes.`,
        i.link,
        by ? `Please answer by ${by}. Thank you! ${i.organiser}` : `Thank you! ${i.organiser}`,
      ].join("\n\n");
}

/** Reminder for those who have not answered; "" when nobody is missing. */
export function reminderMessage(board: Pick<Board, "dates" | "people">, i: Pick<Invite, "title" | "deadline" | "link">, today: string, lang: Lang): string {
  const missing = missingPeople(board, today).map((m) => m.person);
  if (!missing.length) return "";
  const names = shortNames(board.people);
  const who = joinNames(missing.map((p) => names.get(p.id) ?? p.name), lang);
  const by = i.deadline && i.deadline >= today ? dayLabel(i.deadline, lang) : "";
  return lang === "it"
    ? [`Prove di «${i.title}»: ${missing.length === 1 ? "manca ancora la risposta" : "mancano ancora le risposte"} di ${who}.`, `Basta aprire il link e toccare Sì, Forse o No${by ? `, entro ${by}` : ""}:`, i.link].join("\n")
    : [`Rehearsals of “${i.title}”: still waiting for ${who}.`, `Just open the link and tap Yes, Maybe or No${by ? `, by ${by}` : ""}:`, i.link].join("\n");
}

/** The confirmed rehearsals to come, one paragraph each. */
export function planMessage(board: Board, i: Pick<Invite, "title" | "link">, today: string, lang: Lang): string {
  const it = lang === "it";
  const scenes = bySceneId(board.scenes);
  const names = shortNames(board.people);
  const name = (id: string) => names.get(id) ?? "?";
  const lines: string[] = [];
  const cancelled: string[] = [];
  for (const d of sortDates(board.dates)) {
    if (d.day < today) continue;
    if (d.status === "cancelled") cancelled.push(dayLabel(d.day, lang));
    if (d.status !== "confirmed") continue;
    const list = scenesOf(itemsOn(board, d.id), scenes);
    const call = calledFor(list, d.id, board.people);
    const row = [`*${capital(dayLabel(d.day, lang))}*, ${timeRange(d)}${d.place ? `, ${d.place}` : ""}`];
    if (list.length) row.push(list.map((s) => s.name).join("; "));
    if (call.needed.length) row.push(`${it ? "Ci vediamo con" : "Called"}: ${call.needed.map(name).join(", ")}`);
    if (call.welcome.length) row.push(`${it ? "Se vogliono" : "Welcome"}: ${call.welcome.map(name).join(", ")}`);
    lines.push(row.join("\n"));
  }
  if (!lines.length && !cancelled.length) return "";
  const head = it ? `Prove di «${i.title}», date confermate:` : `Rehearsals of “${i.title}”, confirmed dates:`;
  const out = lines.length ? [head, ...lines] : [it ? `Prove di «${i.title}»:` : `Rehearsals of “${i.title}”:`];
  if (cancelled.length) out.push(`${it ? (cancelled.length === 1 ? "Annullata" : "Annullate") : "Cancelled"}: ${cancelled.join(", ")}`);
  out.push(`${it ? "Ognuno trova le sue scene, e il calendario, qui" : "Everyone finds their scenes, and the calendar, here"}:\n${i.link}`);
  return out.join("\n\n");
}

/** Calendar event of a date. `mine` = only the scenes of one person. */
export function calendarEvent(d: RehearsalDate, scenes: readonly Pick<Scene, "name">[], title: string, lang: Lang, extra = ""): CalendarEvent {
  const it = lang === "it";
  const names = scenes.map((s) => s.name);
  return {
    uid: d.id,
    day: d.day,
    time: d.time,
    minutes: d.minutes,
    title: it ? `Prova · ${title}` : `Rehearsal · ${title}`,
    place: d.place,
    description: [names.length ? `${it ? "Scene" : "Scenes"}: ${names.join("; ")}` : "", d.note, extra].filter(Boolean).join("\n"),
    cancelled: d.status === "cancelled",
  };
}

/** Calendar of the whole plan, for the organiser: confirmed dates only. */
export function planEvents(board: Board, title: string, lang: Lang): CalendarEvent[] {
  const scenes = bySceneId(board.scenes);
  const names = shortNames(board.people);
  return sortDates(board.dates)
    .filter((d) => d.status === "confirmed")
    .map((d) => {
      const list = scenesOf(itemsOn(board, d.id), scenes);
      const who = calledFor(list, d.id, board.people).needed.map((id) => names.get(id) ?? "?");
      return calendarEvent(d, list, title, lang, who.length ? `${lang === "it" ? "Convocati" : "Called"}: ${who.join(", ")}` : "");
    });
}

/* ---------------- Explanations ---------------- */

/** "forse Luca · manca la risposta di Anna"; "" when everyone needed said yes. */
export function fitText(fit: SceneFit, board: Pick<Board, "people" | "characters">, lang: Lang): string {
  const it = lang === "it";
  const names = shortNames(board.people);
  const list = (ids: string[]) => joinNames(ids.map((id) => names.get(id) ?? "?"), lang);
  const roles = (ids: string[]) => joinNames(ids.map((id) => board.characters.find((c) => c.id === id)?.name ?? "?"), lang);
  const out: string[] = [];
  if (fit.empty) out.push(it ? "non ha personaggi" : "it has no characters");
  if (fit.absent.length) out.push(it ? `${list(fit.absent)} non ${fit.absent.length > 1 ? "ci sono" : "c'è"}` : `${list(fit.absent)} cannot come`);
  if (fit.silent.length) out.push(it ? `${list(fit.silent)} non ${fit.silent.length > 1 ? "hanno" : "ha"} risposto` : `${list(fit.silent)} ${fit.silent.length > 1 ? "have" : "has"} not answered`);
  if (fit.uncast.length) out.push(it ? `nessuno fa ${roles(fit.uncast)}` : `nobody plays ${roles(fit.uncast)}`);
  if (fit.maybe.length) out.push(it ? `forse ${list(fit.maybe)}` : `${list(fit.maybe)} maybe`);
  return out.join(" · ");
}

export function problemText(p: Problem, board: Board, lang: Lang): string {
  const it = lang === "it";
  const names = shortNames(board.people);
  const people = (ids: string[]) => joinNames(ids.map((id) => names.get(id) ?? "?"), lang);
  const scene = "sceneId" in p ? (board.scenes.find((s) => s.id === p.sceneId)?.name ?? "?") : "";
  const day = "dateId" in p ? dayShort(board.dates.find((d) => d.id === p.dateId)?.day ?? "2000-01-01", lang) : "";
  switch (p.kind) {
    case "absent":
      return it ? `${capital(day)}, ${scene}: ${people(p.people)} ${p.people.length > 1 ? "hanno detto no" : "ha detto no"}.` : `${day}, ${scene}: ${people(p.people)} said no.`;
    case "silent":
      return it ? `${capital(day)}, ${scene}: ${people(p.people)} ${p.people.length > 1 ? "non hanno" : "non ha"} ancora risposto.` : `${day}, ${scene}: ${people(p.people)} ${p.people.length > 1 ? "have" : "has"} not answered yet.`;
    case "overtime":
      return it ? `${capital(day)}: le scene chiedono ${durationLabel(p.used)}, la prova dura ${durationLabel(p.max)}.` : `${day}: the scenes need ${durationLabel(p.used)}, the rehearsal lasts ${durationLabel(p.max)}.`;
  }
  const head = p.placed ? (it ? `${scene}: ${p.placed} ${p.placed === 1 ? "prova" : "prove"} su ${board.scenes.find((s) => s.id === p.sceneId)?.times}, ` : `${scene}: ${p.placed} of ${board.scenes.find((s) => s.id === p.sceneId)?.times} rehearsals, `) : it ? `${scene} non è nel piano: ` : `${scene} is not in the plan: `;
  const why = {
    "no-dates": () => (it ? "non ci sono altre date." : "there are no other dates."),
    empty: () => (it ? "non ha personaggi." : "it has no characters."),
    "too-long": () => (it ? "dura più delle prove in cui il cast è al completo." : "it is longer than the rehearsals with a full cast."),
    "no-room": () => (it ? "c'è almeno una data con il cast al completo, basta aggiungerla." : "there is a date with a full cast, you can add it."),
    "never-together": () => (it ? "il cast non è mai al completo nella stessa data." : "the cast is never complete on the same date."),
    "only-maybe": () => (it ? "il cast è al completo solo contando i «forse»." : "the cast is complete only counting the maybes."),
    "always-missing": () => {
      const ids = (p as { people: string[] }).people;
      return it ? `${people(ids)} ${ids.length > 1 ? "mancano" : "manca"} in tutte le date.` : `${people(ids)} ${ids.length > 1 ? "are" : "is"} missing on every date.`;
    },
    "never-answered": () => {
      const ids = (p as { people: string[] }).people;
      return it ? `${people(ids)} ${ids.length > 1 ? "non hanno" : "non ha"} ancora risposto.` : `${people(ids)} ${ids.length > 1 ? "have" : "has"} not answered yet.`;
    },
    uncast: () => {
      const who = joinNames((p as { characters: string[] }).characters.map((id) => board.characters.find((c) => c.id === id)?.name ?? "?"), lang);
      return it ? `nessuno ha ancora scelto ${who}.` : `nobody has chosen ${who} yet.`;
    },
  }[p.kind]();
  return head + why;
}

/** The scenes one person is called for on a date, among those published. */
export function myScenes(person: Pick<Person, "id">, dateId: string, items: readonly PlanItem[], scenes: readonly Scene[], people: readonly Person[]): { needed: Scene[]; welcome: Scene[] } {
  const list = scenesOf(items.filter((p) => p.dateId === dateId), bySceneId(scenes));
  const out: { needed: Scene[]; welcome: Scene[] } = { needed: [], welcome: [] };
  for (const s of list) {
    const c = calledFor([s], dateId, people);
    if (c.needed.includes(person.id)) out.needed.push(s);
    else if (c.welcome.includes(person.id)) out.welcome.push(s);
  }
  return out;
}

