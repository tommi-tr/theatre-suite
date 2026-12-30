import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePostgres } from "./postgres-for-tests";
import { MemoryStore, NeonStore, type Store } from "./store";
import { actorsSecret, hash, matches, parseToken, randomText } from "./tokens";
import { addPerson, createSession, deleteSession, editPerson, expiryDay, newLink, readSession, removePerson, saveSession, status, type Context } from "./rehearsals";
import { nameKey, text } from "./validate";
import { emptyDoc, hasUnpublished, type ActorView, type OrganiserView, type SessionDoc } from "../lib/prove/model";

const NOW = Date.parse("2027-01-10T12:00:00Z");
let now = NOW;
let store: Store;
let ctx: Context;
let ips = 0;

const postgres = process.env.POSTGRES_TEST_URL;

beforeEach(() => {
  now = NOW;
  store = postgres ? new NeonStore(usePostgres(postgres)) : new MemoryStore(() => now);
  // With the real Postgres the counters live between one test and the next.
  ctx = { store, ip: `10.0.${process.pid % 250}.${++ips}-${Date.now()}`, now: () => now };
});

type Run = (r: Request, c: Context) => Promise<Response>;
async function call(run: Run, method: string, token: string | null, body?: unknown, c = ctx) {
  const headers: Record<string, string> = {};
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await run(new Request("https://suite.test/api", { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), c);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status, headers: res.headers, body: (await res.json()) as any };
}

const date = (id: string, day: string, status: "open" | "confirmed" | "cancelled" = "open") => ({ id, day, time: "21:00", minutes: 150, place: "Sala", note: "", status });
function doc(extra: Partial<SessionDoc> = {}): SessionDoc {
  return {
    ...emptyDoc("it"),
    title: "La locandiera",
    organiser: "Tina",
    dates: [date("date01", "2027-01-12"), date("date02", "2027-01-14")],
    characters: [{ id: "char01", name: "Mirandolina", bardoId: "" }, { id: "char02", name: "Cavaliere", bardoId: "" }],
    scenes: [{ id: "scene1", name: "Scena 1", act: "Atto I", needed: ["char01", "char02"], welcome: [], minutes: 30, times: 1, bardoId: "" }],
    ...extra,
  };
}
async function session(extra: Partial<SessionDoc> = {}) {
  const r = await call(createSession, "POST", null, { doc: doc(extra) });
  expect(r.status).toBe(201);
  return r.body as { token: string; actorsToken: string };
}
const join = async (actors: string, name: string) => (await call(addPerson, "POST", actors, { name })).body as { token: string; view: ActorView };
const organiser = async (token: string) => (await call(readSession, "GET", token)).body.view as OrganiserView;
const actor = async (token: string) => (await call(readSession, "GET", token)).body.view as ActorView;

describe("links", () => {
  it("have at least 128 bits of chance and a fixed shape", () => {
    expect(22 * Math.log2(62)).toBeGreaterThan(128);
    const many = new Set(Array.from({ length: 500 }, () => randomText(22)));
    expect(many.size).toBe(500);
    expect(parseToken(`o${"a".repeat(12)}${"b".repeat(22)}`)).toEqual({ kind: "o", sid: "a".repeat(12), secret: "b".repeat(22) });
    expect(parseToken(`p${"a".repeat(12)}${"c".repeat(10)}${"b".repeat(22)}`)).toMatchObject({ kind: "p", pid: "c".repeat(10) });
    for (const t of [null, "", "o", `x${"a".repeat(34)}`, `o${"a".repeat(33)}`, `o${"a".repeat(35)}`, `o${"a".repeat(33)}-`]) expect(parseToken(t)).toBeNull();
  });

  it("the actors secret comes from the organiser's one and changes at every turn", () => {
    expect(actorsSecret("abc", 0)).toMatch(/^[A-Za-z0-9]{22}$/);
    expect(actorsSecret("abc", 0)).toBe(actorsSecret("abc", 0));
    expect(actorsSecret("abc", 1)).not.toBe(actorsSecret("abc", 0));
    expect(matches("x", hash("x"))).toBe(true);
    expect(matches("x", hash("y"))).toBe(false);
    expect(matches("x", "")).toBe(false);
  });

  it("only their hashes are stored", async () => {
    const { token, actorsToken } = await session();
    const { token: mine } = await join(actorsToken, "Anna");
    const raw = [...(await store.read(`prove:s:${token.slice(1, 13)}`))!.values()].map((f) => f.value).join();
    for (const t of [token, actorsToken, mine]) expect(raw).not.toContain(t.slice(-22));
  });
});

describe("who may do what", () => {
  it("each link opens only its own view", async () => {
    const { token, actorsToken } = await session({ note: "Portate il copione" });
    expect(await organiser(token)).toMatchObject({ role: "organiser", rev: 1, actorsToken, people: [], published: null, expires: "2027-03-15" });
    const { token: mine, view } = await join(actorsToken, "Anna Bini");
    expect(view).toMatchObject({ role: "actor", title: "La locandiera", note: "Portate il copione", me: { name: "Anna Bini", roles: [], answers: {} }, names: [], others: null });
    expect(JSON.stringify(view)).not.toContain("rev");
    expect((await actor(actorsToken)).me).toBeNull();
    // An actor, with either link, cannot use what belongs to the organiser.
    for (const t of [actorsToken, mine]) {
      expect((await call(saveSession, "PUT", t, { rev: 1, doc: doc() })).status).toBe(403);
      expect((await call(deleteSession, "DELETE", t)).status).toBe(403);
      expect((await call(newLink, "POST", t, { actors: true })).status).toBe(403);
    }
    expect((await call(editPerson, "PATCH", actorsToken, { person: view.me!.id, name: "X" })).status).toBe(403);
    expect((await call(removePerson, "DELETE", actorsToken, { person: view.me!.id })).status).toBe(403);
    expect((await call(addPerson, "POST", mine, { name: "Altro" })).status).toBe(403);
  });

  it("a personal link changes only its own person, whatever it asks", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    const b = await join(actorsToken, "Bruno");
    await call(editPerson, "PATCH", a.token, { person: b.view.me!.id, name: "Anna B", answers: { date01: { state: "yes", note: "" } } });
    const people = (await organiser(token)).people;
    expect(people.map((p) => [p.name, Object.keys(p.answers).length])).toEqual([["Anna B", 1], ["Bruno", 0]]);
    // The secret of one with the name of another does not open.
    const mixed = `p${a.token.slice(1, 13)}${b.view.me!.id}${a.token.slice(-22)}`;
    expect((await call(readSession, "GET", mixed)).status).toBe(404);
  });

  it("a wrong link and a deleted session give the same answer", async () => {
    const { token } = await session();
    const wrong = await call(readSession, "GET", `${token.slice(0, 13)}${"x".repeat(22)}`);
    const ghost = await call(readSession, "GET", `o${"y".repeat(12)}${"x".repeat(22)}`);
    const none = await call(readSession, "GET", null);
    for (const r of [wrong, ghost, none]) expect([r.status, r.body]).toEqual([404, { error: "not_found" }]);
  });

  it("answers are never cached and carry the right headers", async () => {
    const { token } = await session();
    const r = await call(readSession, "GET", token);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    expect(r.headers.get("x-robots-tag")).toBe("noindex");
  });
});

describe("what is accepted", () => {
  const refuse = async (change: Partial<Record<keyof SessionDoc, unknown>>, field: string) => {
    const r = await call(createSession, "POST", null, { doc: { ...doc(), ...change } }, { ...ctx, ip: `v${++ips}-${Date.now()}` });
    expect([r.status, r.body]).toEqual([400, { error: "bad_request", field }]);
  };

  it("refuses what does not make sense, saying where", async () => {
    await refuse({ title: "  " }, "title");
    await refuse({ title: "x".repeat(101) }, "title");
    await refuse({ organiser: undefined }, "organiser");
    await refuse({ deadline: "2027-02-30" }, "deadline");
    await refuse({ dates: "no" }, "dates");
    await refuse({ dates: [{ ...date("date01", "2027-13-01") }] }, "dates.day");
    await refuse({ dates: [{ ...date("date01", "2027-01-01"), time: "25:00" }] }, "dates.time");
    await refuse({ dates: [{ ...date("date01", "2027-01-01"), minutes: 1e9 }] }, "dates.minutes");
    await refuse({ dates: [date("date01", "2027-01-01"), date("date01", "2027-01-02")] }, "dates.id");
    await refuse({ dates: [date("__proto__", "2027-01-01")] }, "dates.id");
    await refuse({ dates: Array.from({ length: 151 }, (_, i) => date(`d${String(i).padStart(6, "0")}`, "2027-01-01")) }, "dates");
    await refuse({ characters: [{ id: "char01", name: "" }] }, "characters.name");
    await refuse({ scenes: [{ id: "scene1", name: "x", needed: [], welcome: [], minutes: 1.5, times: 1 }] }, "scenes.minutes");
  });

  it("refuses bodies that are too big, not JSON, or of another kind", async () => {
    const send = (body: string, type = "application/json") => createSession(new Request("https://x.test", { method: "POST", body, headers: { "Content-Type": type } }), ctx);
    expect((await send("{")).status).toBe(400);
    expect((await send("[]")).status).toBe(400);
    expect((await send("{}", "text/plain")).status).toBe(415);
    expect((await send(JSON.stringify({ doc: { title: "x".repeat(500_000) } }))).status).toBe(413);
    // A length that lies does not help.
    const lying = new Request("https://x.test", { method: "POST", headers: { "Content-Type": "application/json" }, body: new Blob(["x".repeat(500_000)]).stream(), duplex: "half" } as RequestInit);
    expect((await createSession(lying, ctx)).status).toBe(413);
  });

  it("keeps the text as text and removes the invisible tricks", () => {
    expect(text("  Anna \u202Eil\u0000 re\n ", "x", 50)).toBe("Anna il re");
    expect(text("a\r\n\n\n\nb\tc", "x", 50, { lines: true })).toBe("a\n\nb c");
    expect(text("<b>Anna</b>", "x", 50)).toBe("<b>Anna</b>");
    expect(text("\uD800x", "x", 50)).toBe("\uFFFDx");
    expect(nameKey("  Niccolò  D'Éste ")).toBe(nameKey("niccolo d este"));
  });

  it("drops references to things that are no longer there", async () => {
    const { token } = await session({ plan: [{ dateId: "date01", sceneId: "scene1", locked: true }, { dateId: "date01", sceneId: "scene1", locked: false }, { dateId: "gone99", sceneId: "scene1", locked: false }] });
    expect((await organiser(token)).doc.plan).toEqual([{ dateId: "date01", sceneId: "scene1", locked: true }]);
  });
});

describe("names", () => {
  it("nobody takes the name of someone else, not even in the same instant", async () => {
    const { token, actorsToken } = await session();
    const all = await Promise.all(["Giulia Ferri", "giulia  ferri", "GIULIA FERRI"].map((name) => call(addPerson, "POST", actorsToken, { name })));
    expect(all.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(all.find((r) => r.status === 409)!.body).toEqual({ error: "name_taken", claimed: true });
    expect((await organiser(token)).people).toHaveLength(1);
  });

  it("a name prepared by the organiser can be picked once", async () => {
    const { token, actorsToken } = await session();
    const added = await call(addPerson, "POST", token, { name: "Marta" });
    expect(added.body).toMatchObject({ person: expect.any(String), view: { role: "organiser", people: [{ name: "Marta", claimed: false }] } });
    const person = added.body.person;
    await call(editPerson, "PATCH", token, { person, roles: ["char01"], answers: { date01: { state: "maybe", note: "" } } });
    expect((await actor(actorsToken)).names).toEqual([{ id: person, name: "Marta", roles: ["char01"] }]);
    // Writing it by hand tells to pick it from the list.
    expect((await call(addPerson, "POST", actorsToken, { name: "marta" })).body).toEqual({ error: "name_taken", claimed: false });
    const claimed = await call(addPerson, "POST", actorsToken, { person });
    expect(claimed.body.view.me).toMatchObject({ name: "Marta", roles: ["char01"], answers: { date01: { state: "maybe" } } });
    expect((await call(addPerson, "POST", actorsToken, { person })).status).toBe(409);
    expect((await actor(actorsToken)).names).toEqual([]);
  });

  it("changing name frees the old one", async () => {
    const { actorsToken } = await session();
    const { token } = await join(actorsToken, "Luca");
    await join(actorsToken, "Pia");
    expect((await call(editPerson, "PATCH", token, { name: "Pia" })).status).toBe(409);
    expect((await call(editPerson, "PATCH", token, { name: "LUCA" })).status).toBe(200);
    expect((await call(editPerson, "PATCH", token, { name: "Luca Neri" })).status).toBe(200);
    expect((await call(addPerson, "POST", actorsToken, { name: "Luca" })).status).toBe(201);
  });
});

describe("many people at once", () => {
  it("answers given together are all kept", async () => {
    const { token, actorsToken } = await session();
    const cast = await Promise.all(Array.from({ length: 12 }, (_, i) => join(actorsToken, `Attore ${i}`)));
    await Promise.all(cast.flatMap((a) => [call(editPerson, "PATCH", a.token, { answers: { date01: { state: "yes", note: "" } } }), call(editPerson, "PATCH", a.token, { answers: { date02: { state: "no", note: "lavoro" } } })]));
    const people = (await organiser(token)).people;
    expect(people).toHaveLength(12);
    for (const p of people) expect(p.answers).toEqual({ date01: { state: "yes", note: "" }, date02: { state: "no", note: "lavoro" } });
  });

  it("the organiser corrects the characters while the actor answers", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    const id = a.view.me!.id;
    await Promise.all([
      call(editPerson, "PATCH", token, { person: id, roles: ["char02"] }),
      call(editPerson, "PATCH", a.token, { answers: { date01: { state: "yes", note: "" } } }),
      call(editPerson, "PATCH", a.token, { answers: { date02: { state: "maybe", note: "" } } }),
    ]);
    expect((await actor(a.token)).me).toMatchObject({ roles: ["char02"], answers: { date01: { state: "yes" }, date02: { state: "maybe" } } });
  });

  it("answers do not move the organiser's revision; two devices of the organiser do", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    await call(editPerson, "PATCH", a.token, { answers: { date01: { state: "yes", note: "" } } });
    const first = await call(saveSession, "PUT", token, { rev: 1, doc: doc({ title: "Uno" }) });
    expect([first.status, first.body.view.rev]).toEqual([200, 2]);
    expect(first.body.view.people[0].answers.date01.state).toBe("yes");
    const second = await call(saveSession, "PUT", token, { rev: 1, doc: doc({ title: "Due" }) });
    expect([second.status, second.body.error, second.body.view.doc.title, second.body.view.rev]).toEqual([409, "conflict", "Uno", 2]);
    const both = await Promise.all(["Tre", "Quattro"].map((title) => call(saveSession, "PUT", token, { rev: 2, doc: doc({ title }) })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});

describe("plan", () => {
  it("the actors see dates at once, decisions only when published", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    const b = await join(actorsToken, "Bruno");
    await call(editPerson, "PATCH", a.token, { roles: ["char01"], answers: { date01: { state: "yes", note: "arrivo tardi" } } });
    const draft = doc({ dates: [date("date01", "2027-01-12", "confirmed"), date("date02", "2027-01-14", "cancelled"), date("date03", "2027-01-19")], plan: [{ dateId: "date01", sceneId: "scene1", locked: false }] });
    const saved = (await call(saveSession, "PUT", token, { rev: 1, doc: draft })).body.view as OrganiserView;
    expect((await actor(a.token)).dates.map((d) => d.status)).toEqual(["open", "open", "open"]);
    expect(hasUnpublished(saved.doc, saved.people, saved.published, "2027-01-10")).toBe(true);

    const out = (await call(saveSession, "PUT", token, { rev: 2, doc: draft, publish: true })).body.view as OrganiserView;
    expect(hasUnpublished(out.doc, out.people, out.published, "2027-01-10")).toBe(false);
    const seen = await actor(a.token);
    expect(seen.published).toBe(new Date(NOW).toISOString());
    expect(seen.dates.map((d) => [d.id, d.status, d.scenes.map((s) => s.mine)])).toEqual([["date01", "confirmed", ["needed"]], ["date02", "cancelled", []], ["date03", "open", []]]);
    expect((await actor(b.token)).dates[0].scenes).toEqual([{ name: "Scena 1", act: "Atto I", mine: "" }]);

    // A later draft does not reach them: the confirmed rehearsal keeps its day and time.
    const moved = { ...draft, dates: [{ ...draft.dates[0], time: "18:00" }, ...draft.dates.slice(1)] };
    const again = (await call(saveSession, "PUT", token, { rev: 3, doc: moved })).body.view as OrganiserView;
    expect((await actor(a.token)).dates[0].time).toBe("21:00");
    expect(hasUnpublished(again.doc, again.people, again.published, "2027-01-10")).toBe(true);
  });

  it("the others' answers are visible only if the organiser wants, and never their notes", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    const b = await join(actorsToken, "Bruno");
    await call(editPerson, "PATCH", a.token, { answers: { date01: { state: "no", note: "visita medica" } } });
    expect((await actor(b.token)).others).toBeNull();
    await call(saveSession, "PUT", token, { rev: 1, doc: doc({ showAnswers: true }) });
    const view = await actor(b.token);
    expect(view.others).toEqual([{ name: "Anna", answers: { date01: "no" } }]);
    expect(JSON.stringify(view)).not.toContain("medica");
    // Whoever has only the link, without a name, sees nobody.
    const outside = await actor(actorsToken);
    expect([outside.others, JSON.stringify(outside).includes("Anna")]).toEqual([null, false]);
  });

  it("removed dates and characters leave the answers", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    await call(editPerson, "PATCH", a.token, { roles: ["char01", "ghost1"], answers: { date01: { state: "yes", note: "" }, ghost1: { state: "yes", note: "" } } });
    expect((await actor(a.token)).me).toMatchObject({ roles: ["char01"], answers: { date01: { state: "yes" } } });
    await call(saveSession, "PUT", token, { rev: 1, doc: doc({ dates: [date("date02", "2027-01-14")], characters: [], scenes: [] }) });
    expect((await actor(a.token)).me).toMatchObject({ roles: [], answers: {} });
  });
});

describe("links given again", () => {
  it("a new personal link closes the old one", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    const r = await call(newLink, "POST", token, { person: a.view.me!.id });
    expect((await call(readSession, "GET", a.token)).status).toBe(404);
    expect((await actor(r.body.token)).me?.name).toBe("Anna");
  });

  it("a new actors link closes the old one; who has answered goes on", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    const r = await call(newLink, "POST", token, { actors: true });
    expect(r.body.token).not.toBe(actorsToken);
    expect(r.body.view.actorsToken).toBe(r.body.token);
    expect((await call(readSession, "GET", actorsToken)).status).toBe(404);
    expect((await call(readSession, "GET", r.body.token)).status).toBe(200);
    expect((await call(readSession, "GET", a.token)).status).toBe(200);
  });
});

describe("deleting", () => {
  it("an actor deletes their answers: nothing of them is left", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna Bini");
    await call(editPerson, "PATCH", a.token, { answers: { date01: { state: "yes", note: "segreto" } } });
    expect((await call(removePerson, "DELETE", a.token, {})).body).toEqual({ deleted: true });
    expect((await call(readSession, "GET", a.token)).status).toBe(404);
    const raw = JSON.stringify([...(await store.read(`prove:s:${token.slice(1, 13)}`))!]);
    expect(raw.toLowerCase()).not.toMatch(/anna|segreto/);
    expect((await join(actorsToken, "Anna Bini")).view.me?.name).toBe("Anna Bini");
  });

  it("the organiser removes a person, then everything", async () => {
    const { token, actorsToken } = await session();
    const a = await join(actorsToken, "Anna");
    expect((await call(removePerson, "DELETE", token, { person: a.view.me!.id })).body.view.people).toEqual([]);
    expect((await call(removePerson, "DELETE", token, { person: a.view.me!.id })).status).toBe(404);
    expect((await call(deleteSession, "DELETE", token)).body).toEqual({ deleted: true });
    for (const t of [token, actorsToken]) expect((await call(readSession, "GET", t)).status).toBe(404);
  });

  it("the day of the end: 60 days after the last date", () => {
    expect(expiryDay({ dates: [] }, "2027-01-10T12:00:00Z")).toBe("2027-03-11");
    expect(expiryDay({ dates: [date("date01", "2027-06-01"), date("date02", "2027-05-01")] }, "2027-01-10T12:00:00Z")).toBe("2027-07-31");
    expect(expiryDay({ dates: [date("date01", "2020-01-01")] }, "2027-01-10T12:00:00Z")).toBe("2027-03-11");
  });

  it.skipIf(!!postgres)("then it disappears by itself; a new date moves the end", async () => {
    const { token } = await session();
    now = Date.parse("2027-03-15T20:00:00Z");
    expect((await call(readSession, "GET", token)).status).toBe(200);
    await call(saveSession, "PUT", token, { rev: 1, doc: doc({ dates: [date("date01", "2027-04-01")] }) });
    now = Date.parse("2027-03-17T00:00:00Z");
    expect((await call(readSession, "GET", token)).status).toBe(200);
    now = Date.parse("2027-06-01T00:00:01Z");
    expect((await call(readSession, "GET", token)).status).toBe(404);
  });
});

describe("limits and service", () => {
  it("too many new sessions from the same address", async () => {
    const codes = [];
    for (let i = 0; i < 17; i++) codes.push((await call(createSession, "POST", null, { doc: doc() })).status);
    expect(codes.slice(0, 15).every((c) => c === 201)).toBe(true);
    expect(codes.slice(15)).toEqual([429, 429]);
    expect((await call(createSession, "POST", null, { doc: doc() }, { ...ctx, ip: `other-${Date.now()}` })).status).toBe(201);
  });

  it("not too many people in a session", async () => {
    const { token } = await session();
    for (let i = 0; i < 80; i++) await call(addPerson, "POST", token, { name: `P ${i}` });
    const r = await call(addPerson, "POST", token, { name: "Uno di troppo" });
    expect([r.status, r.body.error]).toEqual([409, "full"]);
  });

  it("without storage it says it is not active", async () => {
    const off = { ...ctx, store: null };
    expect(await status(off).json()).toEqual({ active: false });
    expect(await status(ctx).json()).toEqual({ active: true });
    const r = await call(createSession, "POST", null, { doc: doc() }, off);
    expect([r.status, r.body]).toEqual([503, { error: "inactive" }]);
  });

  it("a broken storage gives a calm error and nothing in the log about who asked", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { token } = await session();
    const broken = { ...ctx, store: { ...new MemoryStore(), read: () => Promise.reject(new Error(token)) } as unknown as Store };
    const r = await call(readSession, "GET", token, undefined, broken);
    expect([r.status, r.body]).toEqual([503, { error: "error" }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain(token.slice(-22));
    log.mockRestore();
  });
});
