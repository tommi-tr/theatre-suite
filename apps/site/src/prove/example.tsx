import { render } from "preact";
import { useState } from "preact/hooks";
import { addDays, todayKey, weekdayOf, type Answer, type Lang, type Person, type RehearsalDate, type Scene } from "@theatre-suite/rehearsals";
import { emptyDoc, newId, snapshot, type ActorDate, type ActorView, type OrganiserView, type PersonPatch, type Published, type SessionDoc } from "../lib/prove/model";
import { Actor } from "./actor";
import { answerHere, ApiProblem } from "./client";
import { Organiser } from "./organiser";
import { OrganiserStore } from "./organiser-store";
import { strings } from "./strings";
import { Segmented } from "./ui";

/*
 * The example: a crowded session with ten made-up people. The pages are the real ones; only the
 * server is replaced by this file, in the memory of the page. Reloading starts again.
 */

const pick = (lang: Lang, it: string, en: string) => (lang === "it" ? it : en);

/** Ten people: eight characters of La locandiera and two of the crew, with an answer for each date. */
const PEOPLE: Array<[it: string, en: string, cast: boolean, answers: string]> = [
  ["Mirandolina", "Mirandolina", true, "yyynyyymyynyyy"],
  ["Cavaliere", "Knight", true, "yynyyymyyynyyy"],
  ["Marchese", "Marquis", true, "nyyyymynyyyyyn"],
  ["Conte", "Count", true, "yyymnyyyyynyyy"],
  ["Fabrizio", "Fabrizio", true, "yynyyyyymyyyny"],
  ["Ortensia", "Ortensia", true, "myynyynyyyymyy"],
  ["Dejanira", "Dejanira", true, "yyynyynyyymyyy"],
  ["Servitore", "Servant", true, "nyymyyyyny"],
  ["Nino (luci)", "Nino (lights)", false, "nyynnynyynnyyy"],
  ["Pina (suggeritrice)", "Pina (prompter)", false, ""],
];
const NOTES: Array<[person: number, date: number, it: string, en: string]> = [
  [0, 7, "Finisco di lavorare alle 21, forse arrivo tardi", "I finish work at 9, I may be late"],
  [2, 5, "Dipende dai turni", "It depends on my shifts"],
  [4, 8, "Solo la prima ora", "Only the first hour"],
];
const SCENES: Array<[it: string, en: string, act: string, needed: number[], welcome: number[]]> = [
  ["Il Marchese e il Conte", "The Marquis and the Count", "I", [2, 3], [4]],
  ["Il Cavaliere si lamenta", "The Knight complains", "I", [1, 2, 3], []],
  ["La padrona di casa", "The mistress of the inn", "I", [0, 1, 2, 3], [4]],
  ["Le due comiche", "The two actresses", "I", [3, 5, 6], [4]],
  ["Il pranzo", "The dinner", "II", [0, 1, 7], []],
  ["Il vino di Borgogna", "The Burgundy wine", "II", [0, 1, 2, 7], []],
  ["Lo svenimento", "The fainting", "II", [0, 1], [7]],
  ["Il ferro da stiro", "The iron", "III", [0, 1, 4], [7]],
  ["Finale", "Finale", "III", [0, 1, 2, 3, 4], [5, 6, 7]],
];

function build(lang: Lang): { doc: SessionDoc; people: Person[] } {
  const today = todayKey();
  const place = pick(lang, "Sala prove", "Rehearsal room");
  const dates: RehearsalDate[] = [];
  // Tuesdays and Thursdays in the evening, some Saturdays in the afternoon.
  for (let day = addDays(today, 3); dates.length < 14; day = addDays(day, 1)) {
    const w = weekdayOf(day);
    if (w === 2 || w === 4) dates.push({ id: newId(), day, time: "21:00", minutes: 120, place, note: "", status: "open" });
    else if (w === 6 && dates.length % 3 === 2) dates.push({ id: newId(), day, time: "15:00", minutes: 240, place: pick(lang, "Teatro", "Theatre"), note: "", status: "open" });
  }
  const characters = PEOPLE.filter((p) => p[2]).map((p) => ({ id: newId(), name: pick(lang, p[0], p[1]), bardoId: "" }));
  const scenes: Scene[] = SCENES.map(([it, en, act, needed, welcome]) => ({
    id: newId(),
    name: pick(lang, it, en),
    act: `${pick(lang, "Atto", "Act")} ${act}`,
    needed: needed.map((i) => characters[i].id),
    welcome: welcome.map((i) => characters[i].id),
    minutes: 60,
    times: 1,
    bardoId: "",
  }));
  const people = PEOPLE.map(([it, en, cast, marks], i): Person => {
    const answers: Record<string, Answer> = {};
    [...marks].forEach((m, d) => {
      const note = NOTES.find((n) => n[0] === i && n[1] === d);
      answers[dates[d].id] = { state: m === "y" ? "yes" : m === "m" ? "maybe" : "no", note: note ? pick(lang, note[2], note[3]) : "" };
    });
    return { id: newId(), name: pick(lang, it, en), roles: cast ? [characters[i].id] : [], answers };
  });
  const doc: SessionDoc = { ...emptyDoc(lang), title: pick(lang, "La locandiera", "The Mistress of the Inn"), organiser: "Livia", note: pick(lang, "Portate il copione e scarpe comode.", "Bring your script and comfortable shoes."), deadline: addDays(today, 7), showAnswers: true, dates, characters, scenes };
  return { doc, people };
}

const ORGANISER = "demo-organiser";
const ACTORS = "demo-actors";
/** Who the visitor chose to be, kept when the view changes and comes back. */
let visitor = ACTORS;

/** The same answers the server gives, for the few calls these pages make. */
function backend(lang: Lang) {
  let { doc, people } = build(lang);
  let published: Published | null = null;
  let rev = 1;
  const expires = addDays(doc.dates.at(-1)!.day, 60);
  const personOf = (token: string) => (token.startsWith("demo-p:") ? token.slice(7) : "");

  const organiser = (): OrganiserView => ({ role: "organiser", rev, doc, published, people: people.map((p) => ({ ...p, claimed: true })), actorsToken: ACTORS, expires });
  const actor = (pid: string): ActorView => {
    const decided = new Map(published?.dates.map((d) => [d.id, d]));
    const dates = doc.dates.map((d): ActorDate => {
      const p = decided.get(d.id);
      return p ? { ...p, scenes: p.scenes.map((s) => ({ name: s.name, act: s.act, mine: s.needed.includes(pid) ? "needed" : s.welcome.includes(pid) ? "welcome" : "" })) } : { ...d, status: "open", scenes: [] };
    });
    const others = people.filter((p) => p.id !== pid);
    return {
      role: "actor",
      sid: "example",
      lang,
      title: doc.title,
      organiser: doc.organiser,
      note: doc.note,
      deadline: doc.deadline,
      dates: dates.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)),
      characters: doc.characters.map((c) => ({ id: c.id, name: c.name, taken: others.some((p) => p.roles.includes(c.id)) })),
      me: people.find((p) => p.id === pid) ?? null,
      names: [],
      others: doc.showAnswers ? others.map((p) => ({ name: p.name, answers: Object.fromEntries(Object.entries(p.answers).map(([d, a]) => [d, a.state])) })) : null,
      published: published?.at ?? "",
      expires,
    };
  };
  const free = (name: string, but = "") => {
    if (people.some((p) => p.id !== but && p.name.toLowerCase() === name.toLowerCase())) throw new ApiProblem(409, "name_taken", { claimed: true });
  };

  return (what: string, method: string, token: string, body: unknown): unknown => {
    const b = (body ?? {}) as PersonPatch & { person?: string; doc?: SessionDoc; publish?: boolean };
    const mine = token === ORGANISER;
    const view = (pid = personOf(token)) => ({ view: mine ? organiser() : actor(pid) });
    if (what === "links") return { ...view(), token: ACTORS };
    if (what === "session") {
      if (method === "PUT") {
        doc = b.doc!;
        if (b.publish) published = snapshot(doc, people, new Date().toISOString());
        rev += 1;
      }
      // Deleting starts the example again.
      if (method === "DELETE") ({ doc, people } = build(lang)), (published = null);
      return view();
    }
    const pid = mine ? (b.person ?? "") : personOf(token);
    if (method === "POST") {
      free(b.name ?? "");
      const id = newId();
      people = [...people, { id, name: b.name ?? "", roles: [], answers: {} }];
      if (!mine) visitor = `demo-p:${id}`;
      return { ...view(id), person: id, token: `demo-p:${id}` };
    }
    if (method === "DELETE" && !mine) visitor = ACTORS;
    if (method === "DELETE") people = people.filter((p) => p.id !== pid);
    if (method === "PATCH") {
      if (b.name) free(b.name, pid);
      people = people.map((p) => {
        if (p.id !== pid) return p;
        const answers = Object.fromEntries(Object.entries({ ...p.answers, ...b.answers }).filter((e): e is [string, Answer] => !!e[1]));
        return { ...p, name: b.name ?? p.name, roles: b.roles ?? p.roles, answers };
      });
    }
    return view();
  };
}

function Example({ lang }: { lang: Lang }) {
  const t = strings(lang);
  const [as, setAs] = useState<"organiser" | "actor">("organiser");
  return (
    <>
      <div class="wrap pv-example">
        <p>{t.xText}</p>
        <Segmented
          label={t.xAs}
          value={as}
          onChange={setAs}
          options={[
            { value: "organiser", label: t.xOrganiser },
            { value: "actor", label: t.xActor },
          ]}
        />
      </div>
      {as === "organiser" ? <Organiser key="o" lang={lang} store={new OrganiserStore(ORGANISER)} /> : <Actor key="a" lang={lang} link={visitor} />}
    </>
  );
}

export function mount(el: HTMLElement, lang: Lang): void {
  answerHere(backend(lang));
  el.replaceChildren();
  render(<Example lang={lang} />, el);
}
