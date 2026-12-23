import { describe, expect, it } from "vitest";
import { calledFor, cycleRole, dropCharacter, fitOn, missingPeople, shortNames, totalsFor } from "./cast";
import { fitText, inviteMessage, myScenes, planEvents, planMessage, problemText, reminderMessage } from "./messages";
import { itemsOn, planProblems, proposePlan, reasonFor } from "./plan";
import { googleCalendarUrl, icsCalendar } from "./ics";
import type { Board, Person, Reply } from "./types";

const TODAY = "2026-11-10";
const REPLY: Record<string, Reply> = { y: "yes", m: "maybe", n: "no" };

/** y/m/n/- per date, one string per person p1… */
function board(rows: string[], extra: Partial<Board> = {}): Board {
  const roles = [["c1"], ["c2"], ["c3"], ["c3"], ["c4"]];
  const names = ["Giulia Ferri", "Enrico Sala", "Giovanni Rota", "Giovanni Bassi", "Luca Fadda"];
  const people: Person[] = names.map((name, i) => ({
    id: `p${i + 1}`,
    name,
    roles: roles[i],
    answers: Object.fromEntries([...(rows[i] ?? "")].flatMap((c, j) => (c === "-" ? [] : [[`d${j}`, { state: REPLY[c], note: "" }]]))),
  }));
  const date = (id: string, day: string, time: string, minutes: number, place = "") => ({ id, day, time, minutes, place, note: "", status: "open" as const });
  const scene = (id: string, name: string, needed: string[], times: number, minutes: number) => ({ id, name, act: "", needed, welcome: [], times, minutes, bardoId: "" });
  return {
    dates: [date("d0", "2026-11-05", "18:00", 120), date("d1", "2026-11-11", "18:00", 120, "Sala"), date("d2", "2026-11-13", "18:00", 60), date("d3", "2026-11-15", "16:00", 120)],
    characters: ["Mirandolina", "Cavaliere", "Marchese", "Fabrizio"].map((name, i) => ({ id: `c${i + 1}`, name, bardoId: "" })),
    scenes: [scene("s1", "Scena 1", ["c1", "c2"], 2, 60), scene("s2", "Scena 2", ["c1", "c3"], 1, 60), scene("s3", "Scena 3", ["c4"], 1, 30)],
    plan: [],
    allowMaybe: false,
    people,
    ...extra,
  };
}

const at = (plan: Board["plan"]) => plan.map((p) => `${p.dateId}:${p.sceneId}`).sort();

describe("who is needed", () => {
  it("two people who share a character: one is enough", () => {
    const b = board(["yyyy", "yyyy", "nnnn", "yyyy"]);
    expect(fitOn(b.scenes[1], "d1", b.people).state).toBe("full");
    expect(calledFor([b.scenes[1]], "d1", b.people).needed).toEqual(["p1", "p4"]);
  });

  it("tells apart maybes, noes, missing answers and characters nobody plays", () => {
    const b = board(["mmmm", "nnnn", "", ""]);
    expect(fitOn(b.scenes[0], "d1", b.people)).toMatchObject({ state: "no", maybe: ["p1"], absent: ["p2"] });
    expect(fitOn(b.scenes[1], "d1", b.people)).toMatchObject({ state: "no", silent: ["p3", "p4"] });
    b.people = b.people.filter((p) => p.id !== "p5");
    expect(fitOn(b.scenes[2], "d1", b.people)).toMatchObject({ state: "no", uncast: ["c4"] });
    const c = board(["mmmm", "yyyy"]);
    expect(fitOn(c.scenes[0], "d1", c.people).state).toBe("maybe");
  });

  it("a welcome character never blocks a scene", () => {
    const b = board(["yyyy", "nnnn"]);
    b.scenes[0] = cycleRole(b.scenes[0], "c2");
    expect(b.scenes[0]).toMatchObject({ needed: ["c1"], welcome: ["c2"] });
    expect(fitOn(b.scenes[0], "d1", b.people).state).toBe("full");
    expect(calledFor([b.scenes[0]], "d1", b.people)).toEqual({ needed: ["p1"], welcome: ["p2"] });
    expect(cycleRole(cycleRole(b.scenes[0], "c2"), "c2").needed).toEqual(["c1", "c2"]);
  });

  it("a removed character disappears from the scenes", () => {
    const b = dropCharacter(board([]), "c1");
    expect(b.characters.map((c) => c.id)).toEqual(["c2", "c3", "c4"]);
    expect(b.scenes[0].needed).toEqual(["c2"]);
  });

  it("counts, missing answers and short names", () => {
    const b = board(["yyyy", "nm--", "yyyy", "yyyy", "yyyy"]);
    expect(totalsFor(b.people, "d2")).toEqual({ yes: 4, maybe: 0, no: 0, none: 1 });
    expect(missingPeople(b, TODAY).map((m) => [m.person.id, m.dates])).toEqual([["p2", 2]]);
    const names = shortNames(b.people);
    expect([names.get("p1"), names.get("p3")]).toEqual(["Giulia", "Giovanni Rota"]);
  });
});

describe("proposed plan", () => {
  const all = ["yyyy", "yyyy", "yyyy", "----", "yyyy"];

  it("puts every scene where its cast is complete, as often as wanted, within the time", () => {
    // d1 (120 min): s1 (behind by 2) then s2 → full. d2 (60): s1 again. d3: s3.
    expect(at(proposePlan(board(all), TODAY))).toEqual(["d1:s1", "d1:s2", "d2:s1", "d3:s3"]);
  });

  it("is the same every time, and never touches the original", () => {
    const b = board(all);
    const copy = structuredClone(b);
    expect(proposePlan(b, TODAY)).toEqual(proposePlan(b, TODAY));
    expect(b).toEqual(copy);
  });

  it("never calls someone who said no, or who has not answered", () => {
    expect(at(proposePlan(board(["yyyy", "ynyy", "yyyy", "----", "yyyy"]), TODAY))).not.toContain("d1:s1");
    expect(at(proposePlan(board(["yyyy", "y-yy", "yyyy", "----", "yyyy"]), TODAY))).not.toContain("d1:s1");
  });

  it("keeps locked scenes, past dates and confirmed dates; ignores cancelled ones", () => {
    const b = board(all, {
      plan: [
        { dateId: "d0", sceneId: "s1", locked: false },
        { dateId: "d3", sceneId: "s2", locked: true },
        { dateId: "d1", sceneId: "s3", locked: false },
      ],
    });
    const plan = at(proposePlan(b, TODAY));
    expect(plan).toContain("d0:s1");
    expect(plan).toContain("d3:s2");
    expect(plan.filter((x) => x.endsWith(":s2"))).toHaveLength(1);
    b.dates[1].status = "confirmed";
    expect(at(proposePlan(b, TODAY))).toContain("d1:s3");
    b.dates[1].status = "cancelled";
    expect(at(proposePlan(b, TODAY)).some((x) => x.startsWith("d1"))).toBe(false);
  });

  it("uses maybes only if allowed, and only for what sure answers cannot cover", () => {
    const b = board(["yyyy", "nmmy", "yyyy", "----", "yyyy"]);
    b.scenes[0].times = 1;
    expect(at(proposePlan(b, TODAY))).toContain("d3:s1");
    b.allowMaybe = true;
    expect(at(proposePlan(b, TODAY))).toContain("d3:s1");
    const c = board(["yyyy", "nmmm", "yyyy", "----", "yyyy"]);
    expect(at(proposePlan(c, TODAY)).some((x) => x.endsWith(":s1"))).toBe(false);
    c.allowMaybe = true;
    const plan = proposePlan(c, TODAY);
    expect(at(plan).some((x) => x.endsWith(":s1"))).toBe(true);
    expect(reasonFor(c, plan.find((p) => p.sceneId === "s1")!, TODAY)?.fit).toMatchObject({ state: "maybe", maybe: ["p2"] });
  });

  it("knows when a date is the only possible one", () => {
    const b = board(["yyyy", "ynny", "yyyy", "----", "yyyy"]);
    expect(reasonFor(b, { dateId: "d3", sceneId: "s1", locked: false }, TODAY)?.onlyDate).toBe(true);
    expect(reasonFor(b, { dateId: "d3", sceneId: "s2", locked: false }, TODAY)?.onlyDate).toBe(false);
  });
});

describe("what needs attention", () => {
  const texts = (b: Board, lang: "it" | "en" = "it") => planProblems(b, TODAY).map((p) => problemText(p, b, lang));

  it("explains why a scene is not in the plan", () => {
    const b = board(["yyyy", "ynnn", "yyyy", "----", "yyyy"]);
    b.plan = proposePlan(b, TODAY);
    expect(texts(b)).toEqual(["Scena 1 non è nel piano: Enrico manca in tutte le date."]);
    expect(texts(b, "en")).toEqual(["Scena 1 is not in the plan: Enrico is missing on every date."]);
    b.people = b.people.filter((p) => p.id !== "p2");
    expect(texts(b)).toEqual(["Scena 1 non è nel piano: nessuno ha ancora scelto Cavaliere."]);
  });

  it("other reasons: only maybes, never together, too long, no characters", () => {
    const kinds = (b: Board) => planProblems(b, TODAY).filter((p) => "sceneId" in p && p.sceneId === "s1").map((p) => p.kind);
    expect(kinds(board(["yyyy", "mmmm"]))).toEqual(["only-maybe"]);
    expect(kinds(board(["yyyn", "ynny"]))).toEqual(["never-together"]);
    const long = board(["yyyy", "yyyy"]);
    long.scenes[0].minutes = 500;
    expect(kinds(long)).toEqual(["too-long"]);
    const empty = board(["yyyy", "yyyy"]);
    empty.scenes[0].needed = [];
    expect(kinds(empty)).toEqual(["empty"]);
  });

  it("warns about people called on a day they cannot, and about too many minutes", () => {
    const b = board(["yyyy", "yynm", "yyyy", "yyyy", "yyyy"], {
      plan: [
        { dateId: "d2", sceneId: "s1", locked: true },
        { dateId: "d2", sceneId: "s2", locked: true },
      ],
    });
    expect(texts(b).slice(0, 2)).toEqual(["Ven 13 nov, Scena 1: Enrico ha detto no.", "Ven 13 nov: le scene chiedono 2 h, la prova dura 1 h."]);
  });

  it("puts a fit into words", () => {
    const b = board(["m", "n", "", ""]);
    expect(fitText(fitOn(b.scenes[0], "d0", b.people), b, "it")).toBe("Enrico non c'è · forse Giulia");
    expect(fitText(fitOn(b.scenes[1], "d0", b.people), b, "it")).toBe("Giovanni Rota e Giovanni Bassi non hanno risposto · forse Giulia");
  });
});

describe("messages and calendar", () => {
  const ready = () => {
    const b = board(["yyyy", "yyyy", "yyyy", "nnnn", "yyyy"], { plan: [{ dateId: "d1", sceneId: "s1", locked: false }, { dateId: "d2", sceneId: "s3", locked: false }] });
    b.dates[1].status = "confirmed";
    b.dates[3].status = "cancelled";
    return b;
  };
  const info = { title: "La locandiera", organiser: "Tina", deadline: "2026-11-20", link: "https://x.test/prove/#a", dates: 4 };

  it("invites, reminds and tells the plan", () => {
    expect(inviteMessage(info, "it")).toContain("Rispondete entro venerdì 20 novembre. Grazie! Tina");
    expect(inviteMessage({ ...info, deadline: "" }, "en")).toContain("Thank you! Tina");
    const b = ready();
    expect(reminderMessage(b, info, TODAY, "it")).toBe("");
    b.people[1].answers = {};
    expect(reminderMessage(b, info, TODAY, "it")).toContain("manca ancora la risposta di Enrico");
    const text = planMessage(b, info, TODAY, "it");
    expect(text).toContain("*Mercoledì 11 novembre*, 18:00–20:00, Sala\nScena 1\nCi vediamo con: Giulia, Enrico");
    expect(text).toContain("Annullata: domenica 15 novembre");
    expect(text).not.toContain("13 novembre");
  });

  it("a person sees only the scenes they are called for", () => {
    const b = ready();
    expect(myScenes({ id: "p1" }, "d1", b.plan, b.scenes, b.people).needed.map((s) => s.id)).toEqual(["s1"]);
    expect(myScenes({ id: "p5" }, "d1", b.plan, b.scenes, b.people).needed).toEqual([]);
  });

  it("writes a calendar other programs can read", () => {
    const events = planEvents(ready(), "Amore, morte; e così via", "it");
    expect(events).toHaveLength(1);
    const ics = icsCalendar("Prove", [{ ...events[0], time: "22:30", minutes: 120, description: "è".repeat(100) }], new Date("2026-11-10T10:00:00Z"));
    expect(ics).toContain("DTSTART:20261111T223000\r\nDTEND:20261112T003000");
    expect(ics).toContain("SUMMARY:Prova · Amore\\, morte\\; e così via");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(googleCalendarUrl(events[0], "Europe/Rome")).toContain("dates=20261111T180000%2F20261111T200000");
  });
});

describe("what the organiser reads", () => {
  it("lists the scenes of a date in the order of the show, and says who has never answered", () => {
    const scene = (id: string, needed: string[]) => ({ id, name: id, act: "", needed, welcome: [], minutes: 30, times: 1, bardoId: "" });
    const board: Board = {
      dates: [{ id: "d", day: "2027-01-05", time: "21:00", minutes: 120, place: "", note: "", status: "open" }],
      characters: [{ id: "a", name: "A", bardoId: "" }, { id: "b", name: "B", bardoId: "" }],
      scenes: [scene("one", ["a"]), scene("two", ["a"]), scene("three", ["b"])],
      plan: [{ dateId: "d", sceneId: "two", locked: false }, { dateId: "d", sceneId: "one", locked: true }],
      people: [
        { id: "p", name: "Ada", roles: ["a"], answers: { d: { state: "yes", note: "" } } },
        { id: "q", name: "Ugo", roles: ["b"], answers: {} },
      ],
      allowMaybe: false,
    };
    expect(itemsOn(board, "d").map((i) => i.sceneId)).toEqual(["one", "two"]);
    expect(planProblems(board, "2027-01-01")).toEqual([{ kind: "never-answered", sceneId: "three", placed: 0, people: ["q"] }]);
  });
});
