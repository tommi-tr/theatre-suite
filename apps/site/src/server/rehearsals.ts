/**
 * The online rehearsals, on the server side. Every function receives what it needs (storage, clock,
 * address of the caller), so the tests can run it without a server.
 */
import { createHmac } from "node:crypto";
import { addDays, type Person } from "@theatre-suite/rehearsals";
import { ApiError, failure, json, readJson } from "./http";
import { StoreError, type Field, type Store } from "./store";
import { actorsSecret, hash, matches, newPid, newSecret, newSid, tokenOf, type Token } from "./tokens";
import { nameKey, personPatch, sessionDoc, text } from "./validate";
import { ID, KEEP_DAYS, LIMITS, snapshot, type ActorDate, type ActorView, type OrganiserView, type PersonPatch, type Published, type SessionDoc } from "../lib/prove/model";

export interface Context {
  store: Store | null;
  /** Address of the caller: used only to count requests, never stored as it is. */
  ip: string;
  now?: () => number;
}

interface Meta {
  v: 1;
  created: string;
  /** Hashes of the two secrets, and how many times the actors link was changed. */
  organiser: string;
  actors: string;
  turn: number;
  doc: SessionDoc;
  published: Published | null;
}

interface PersonRecord extends Person {
  /** Hashes of the personal secrets (one per link given out, the newest last). */
  keys: string[];
}

interface Session {
  sid: string;
  rev: number;
  meta: Meta;
  people: Array<{ rev: number; person: PersonRecord }>;
  fields: Map<string, Field>;
}

const MAX_DOC = 400_000;
const MAX_PERSON = 60_000;
const DAY = 86400;

const sessionKey = (sid: string) => `prove:s:${sid}`;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The day a session disappears: 60 days after its last date (or after its creation, if later). */
export function expiryDay(doc: Pick<SessionDoc, "dates">, created: string): string {
  const last = doc.dates.reduce((max, d) => (d.day > max ? d.day : max), created.slice(0, 10));
  return addDays(last, KEEP_DAYS);
}

const expireAt = (doc: SessionDoc, created: string): number => Date.parse(`${expiryDay(doc, created)}T00:00:00Z`) / 1000 + DAY;

/* ---------------- Limits ---------------- */

/** The address of the caller becomes a code that cannot be turned back, and the nightly cleaning erases it. */
function callerKey(ctx: Context): string {
  const salt = process.env.DATABASE_URL || "local";
  return createHmac("sha256", salt).update(ctx.ip).digest("hex").slice(0, 24);
}

async function limit(ctx: Context, store: Store, what: string, max: number, seconds: number): Promise<void> {
  // Many actors may be behind the same Wi-Fi of the theatre: the numbers are generous on purpose.
  if ((await store.hit(`prove:l:${what}:${callerKey(ctx)}`, seconds)) > max) throw new ApiError(429, "too_many", {}, { "Retry-After": String(seconds) });
}

/** Reads are counted in the memory of this instance only: they are frequent and cost nothing to count here. */
const reads = new Map<string, { n: number; until: number }>();
function limitReads(ctx: Context, now: number): void {
  if (reads.size > 5000) reads.clear();
  const r = reads.get(ctx.ip);
  if (!r || r.until < now) reads.set(ctx.ip, { n: 1, until: now + 60_000 });
  else if (++r.n > 300) throw new ApiError(429, "too_many", {}, { "Retry-After": "60" });
}

/* ---------------- Reading ---------------- */

async function load(store: Store, sid: string): Promise<Session | null> {
  const fields = await store.read(sessionKey(sid));
  const m = fields?.get("meta");
  if (!fields || !m) return null;
  const people = [...fields].filter(([k]) => k.startsWith("p:")).map(([, f]) => ({ rev: f.rev, person: JSON.parse(f.value) as PersonRecord }));
  people.sort((a, b) => a.person.name.localeCompare(b.person.name, "it", { sensitivity: "base" }));
  return { sid, rev: m.rev, meta: JSON.parse(m.value) as Meta, people, fields };
}

function hashesFor(s: Session, token: Token): string[] {
  if (token.kind === "p") return s.people.find((p) => p.person.id === token.pid)?.person.keys ?? [];
  return [token.kind === "o" ? s.meta.organiser : s.meta.actors];
}

/** The session a token opens. A wrong link and a deleted session give the same answer on purpose. */
async function open(store: Store, token: Token | null, kinds: Array<Token["kind"]>): Promise<{ s: Session; token: Token }> {
  const no = new ApiError(404, "not_found");
  if (!token) throw no;
  const s = await load(store, token.sid);
  const stored = s ? hashesFor(s, token) : [];
  // Without a session the comparison is made anyway, so the time does not tell the two cases apart.
  const ok = (stored.length ? stored : [hash("nothing")]).map((h) => matches(token.secret, h)).some(Boolean);
  if (!s || !ok || !stored.length) throw no;
  if (!kinds.includes(token.kind)) throw new ApiError(403, "not_allowed");
  return { s, token };
}

const known = (answers: Person["answers"], dates: Set<string>) => Object.fromEntries(Object.entries(answers).filter(([d]) => dates.has(d)));

/** A person without what refers to dates and characters that are no longer there. */
function clean(p: Person, doc: SessionDoc): Person {
  const dates = new Set(doc.dates.map((d) => d.id));
  const cast = new Set(doc.characters.map((c) => c.id));
  return { id: p.id, name: p.name, roles: p.roles.filter((r) => cast.has(r)), answers: known(p.answers, dates) };
}

function organiserView(s: Session, token: Token): OrganiserView {
  return {
    role: "organiser",
    rev: s.rev,
    doc: s.meta.doc,
    published: s.meta.published,
    people: s.people.map(({ person }) => ({ ...clean(person, s.meta.doc), claimed: person.keys.length > 0 })),
    actorsToken: `a${s.sid}${actorsSecret(token.secret, s.meta.turn)}`,
    expires: expiryDay(s.meta.doc, s.meta.created),
  };
}

function actorView(s: Session, pid: string | null): ActorView {
  const { doc, published } = s.meta;
  const me = s.people.find((p) => p.person.id === pid)?.person ?? null;
  const decided = new Map((published?.dates ?? []).map((d) => [d.id, d]));
  const dates: ActorDate[] = doc.dates.filter((d) => !decided.has(d.id)).map((d) => ({ ...d, status: "open" as const, scenes: [] }));
  for (const d of decided.values()) {
    dates.push({
      ...d,
      scenes: d.scenes.map((x) => ({ name: x.name, act: x.act, mine: pid && x.needed.includes(pid) ? ("needed" as const) : pid && x.welcome.includes(pid) ? ("welcome" as const) : ("" as const) })),
    });
  }
  dates.sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  const others = s.people.filter((p) => p.person.id !== pid);
  const taken = new Set(others.flatMap((p) => p.person.roles));
  return {
    role: "actor",
    sid: s.sid,
    lang: doc.lang,
    title: doc.title,
    organiser: doc.organiser,
    note: doc.note,
    deadline: doc.deadline,
    dates,
    characters: doc.characters.map((c) => ({ id: c.id, name: c.name, taken: taken.has(c.id) })),
    me: me ? clean(me, doc) : null,
    names: me ? [] : others.filter((p) => !p.person.keys.length).map((p) => ({ id: p.person.id, name: p.person.name, roles: clean(p.person, doc).roles })),
    // Names and yes/maybe/no, never the notes: those are for the organiser.
    others: doc.showAnswers && me ? others.map((p) => ({ name: p.person.name, answers: Object.fromEntries(Object.entries(clean(p.person, doc).answers).map(([d, a]) => [d, a.state])) })) : null,
    published: published?.at ?? "",
    expires: expiryDay(doc, s.meta.created),
  };
}

const viewFor = (s: Session, token: Token) => (token.kind === "o" ? organiserView(s, token) : actorView(s, token.kind === "p" ? token.pid : null));

/* ---------------- Writing ---------------- */

/** Reads, changes and writes; if someone else wrote in between, starts again from the fresh data. */
async function change<T>(step: () => Promise<T | "again">): Promise<T> {
  for (let i = 0; i < 8; i++) {
    const r = await step();
    if (r !== "again") return r;
    await new Promise((ok) => setTimeout(ok, 5 + Math.random() * 40 * i));
  }
  throw new ApiError(409, "busy");
}

function applyPatch(p: PersonRecord, patch: PersonPatch, doc: SessionDoc): PersonRecord {
  const cast = new Set(doc.characters.map((c) => c.id));
  const dates = new Set(doc.dates.map((d) => d.id));
  const answers: Person["answers"] = known(p.answers, dates);
  for (const [d, a] of Object.entries(patch.answers ?? {})) {
    if (!dates.has(d)) continue;
    if (a) answers[d] = a;
    else delete answers[d];
  }
  return { ...p, name: patch.name ?? p.name, roles: (patch.roles ?? p.roles).filter((r) => cast.has(r)), answers };
}

/** Writes a person. The name has its own field, so two people cannot take the same one, not even in the same instant. */
async function savePerson(store: Store, s: Session, before: { rev: number; person: PersonRecord } | null, person: PersonRecord): Promise<"ok" | "again"> {
  const field = `p:${person.id}`;
  const value = JSON.stringify(person);
  if (value.length > MAX_PERSON) throw new ApiError(413, "too_large");
  const key = `n:${nameKey(person.name)}`;
  const check: Record<string, number> = { [field]: before?.rev ?? 0 };
  const set: Record<string, string> = { [field]: value };
  const del: string[] = [];
  const oldKey = before ? `n:${nameKey(before.person.name)}` : "";
  if (key !== oldKey) {
    const owner = s.fields.get(key);
    if (owner) {
      const claimed = (s.people.find((p) => p.person.id === owner.value)?.person.keys.length ?? 0) > 0;
      throw new ApiError(409, "name_taken", { claimed });
    }
    check[key] = 0;
    set[key] = person.id;
    if (oldKey) del.push(oldKey);
  }
  const r = await store.write(sessionKey(s.sid), { check, set, del });
  if (r === "missing") throw new ApiError(404, "not_found");
  return r === "ok" ? "ok" : "again";
}

async function saveMeta(store: Store, s: Session, meta: Meta): Promise<"ok" | "again"> {
  const r = await store.write(sessionKey(s.sid), { check: { meta: s.rev }, set: { meta: JSON.stringify(meta) }, expireAt: expireAt(meta.doc, meta.created) });
  if (r === "missing") throw new ApiError(404, "not_found");
  return r === "ok" ? "ok" : "again";
}

async function fresh(store: Store, token: Token, status = 200, extra: Record<string, unknown> = {}): Promise<Response> {
  const s = await load(store, token.sid);
  if (!s) throw new ApiError(404, "not_found");
  return json({ ...extra, view: viewFor(s, token) }, status);
}

/* ---------------- The addresses ---------------- */

type Handler = (request: Request, ctx: Context, store: Store, now: number) => Promise<Response>;

/** Common frame: storage missing, limits, errors. Nothing about the request is ever logged. */
export const handler =
  (run: Handler) =>
  async (request: Request, ctx: Context): Promise<Response> => {
    try {
      if (!ctx.store) throw new ApiError(503, "inactive");
      return await run(request, ctx, ctx.store, (ctx.now ?? Date.now)());
    } catch (e) {
      if (e instanceof ApiError) return failure(e);
      console.error(`[prove] ${e instanceof StoreError ? e.message : e instanceof Error ? e.name : "error"}`);
      return failure(new ApiError(503, e instanceof StoreError ? "storage" : "error"));
    }
  };

/** Is the service set up on this site? */
export const status = (ctx: Context): Response => json({ active: !!ctx.store });

/** POST /api/prove/sessions/ — a new session. */
export const createSession = handler(async (request, ctx, store, now) => {
  const doc = sessionDoc((await readJson(request, MAX_DOC)).doc);
  await limit(ctx, store, "new", 15, 3600);
  // A ceiling for the whole site: a flood cannot fill the free storage.
  if ((await store.hit(`prove:l:day:${isoDay(now)}`, DAY)) > 400) throw new ApiError(429, "too_many", {}, { "Retry-After": "3600" });
  const sid = newSid();
  const secret = newSecret();
  const actors = actorsSecret(secret, 0);
  const meta: Meta = { v: 1, created: new Date(now).toISOString(), organiser: hash(secret), actors: hash(actors), turn: 0, doc, published: null };
  const r = await store.write(sessionKey(sid), { create: true, check: {}, set: { meta: JSON.stringify(meta) }, expireAt: expireAt(doc, meta.created) });
  if (r !== "ok") throw new ApiError(503, "storage");
  return json({ token: `o${sid}${secret}`, actorsToken: `a${sid}${actors}` }, 201);
});

/** GET /api/prove/session/ — what the link may see. */
export const readSession = handler(async (request, ctx, store, now) => {
  limitReads(ctx, now);
  const { s, token } = await open(store, tokenOf(request), ["o", "a", "p"]);
  return json({ view: viewFor(s, token) });
});

/** PUT /api/prove/session/ — the organiser saves dates, scenes and plan; `publish` also sends the plan to the actors. */
export const saveSession = handler(async (request, ctx, store, now) => {
  const body = await readJson(request, MAX_DOC);
  const doc = sessionDoc(body.doc);
  await limit(ctx, store, "save", 600, 600);
  const { s, token } = await open(store, tokenOf(request), ["o"]);
  const stale = async () => {
    const latest = await load(store, token.sid);
    if (!latest) throw new ApiError(404, "not_found");
    return new ApiError(409, "conflict", { view: viewFor(latest, token) });
  };
  if (body.rev !== s.rev) throw await stale();
  const published = body.publish === true ? snapshot(doc, s.people.map((p) => clean(p.person, doc)), new Date(now).toISOString()) : s.meta.published;
  if ((await saveMeta(store, s, { ...s.meta, doc, published })) === "again") throw await stale();
  return fresh(store, token);
});

/** DELETE /api/prove/session/ — the organiser deletes everything, now. */
export const deleteSession = handler(async (request, _ctx, store) => {
  const { token } = await open(store, tokenOf(request), ["o"]);
  await store.remove(sessionKey(token.sid));
  return json({ deleted: true });
});

/**
 * POST /api/prove/people/
 * With the actors link: "this is my name" (new, or one prepared by the organiser). Answers with the personal token.
 * With the organiser link: adds a name.
 */
export const addPerson = handler(async (request, ctx, store) => {
  const body = await readJson(request, MAX_PERSON);
  const name = body.person === undefined ? text(body.name, "name", LIMITS.name, { required: true }) : "";
  await limit(ctx, store, "join", 120, 3600);
  const { pid, token, secret } = await change(async () => {
    const { s, token } = await open(store, tokenOf(request), ["o", "a"]);
    const secret = token.kind === "a" ? newSecret() : "";
    const keys = secret ? [hash(secret)] : [];
    if (body.person !== undefined) {
      if (token.kind !== "a" || typeof body.person !== "string" || !ID.test(body.person)) throw new ApiError(400, "bad_request", { field: "person" });
      const had = s.people.find((p) => p.person.id === body.person);
      if (!had) throw new ApiError(404, "no_person");
      if (had.person.keys.length) throw new ApiError(409, "name_taken", { claimed: true });
      return (await savePerson(store, s, had, { ...had.person, keys })) === "ok" ? { pid: had.person.id, token, secret } : "again";
    }
    if (s.people.length >= LIMITS.people) throw new ApiError(409, "full");
    const person: PersonRecord = { id: newPid(), name, roles: [], answers: {}, keys };
    return (await savePerson(store, s, null, person)) === "ok" ? { pid: person.id, token, secret } : "again";
  });
  if (token.kind === "o") return fresh(store, token, 201, { person: pid });
  return fresh(store, { kind: "p", sid: token.sid, pid, secret }, 201, { token: `p${token.sid}${pid}${secret}` });
});

/** PATCH /api/prove/people/ — one's own answers (personal link) or a correction (organiser, with `person`). */
export const editPerson = handler(async (request, ctx, store) => {
  const body = await readJson(request, MAX_PERSON);
  const patch = personPatch(body);
  await limit(ctx, store, "answer", 1200, 600);
  const token = await change(async () => {
    const { s, token } = await open(store, tokenOf(request), ["o", "p"]);
    const pid = token.kind === "p" ? token.pid : body.person;
    const had = s.people.find((p) => p.person.id === pid);
    if (!had) throw new ApiError(404, "no_person");
    return (await savePerson(store, s, had, applyPatch(had.person, patch, s.meta.doc))) === "ok" ? token : "again";
  });
  return fresh(store, token);
});

/** DELETE /api/prove/people/ — one's own answers, or a person removed by the organiser. */
export const removePerson = handler(async (request, _ctx, store) => {
  const body = await readJson(request, 1000);
  const token = await change(async () => {
    const { s, token } = await open(store, tokenOf(request), ["o", "p"]);
    const pid = token.kind === "p" ? token.pid : body.person;
    const had = s.people.find((p) => p.person.id === pid);
    if (!had) throw new ApiError(404, "no_person");
    const r = await store.write(sessionKey(s.sid), { check: { [`p:${had.person.id}`]: had.rev }, set: {}, del: [`p:${had.person.id}`, `n:${nameKey(had.person.name)}`] });
    return r === "conflict" ? "again" : token;
  });
  return token.kind === "o" ? fresh(store, token) : json({ deleted: true });
});

/**
 * POST /api/prove/links/ — organiser only.
 * `person`: a new personal link (new phone, lost link); the previous ones stop working.
 * `actors: true`: a new actors link; the old one stops working, whoever has already answered keeps theirs.
 */
export const newLink = handler(async (request, ctx, store) => {
  const body = await readJson(request, 1000);
  await limit(ctx, store, "link", 60, 3600);
  const { token, link } = await change(async () => {
    const { s, token } = await open(store, tokenOf(request), ["o"]);
    if (body.actors === true) {
      const turn = s.meta.turn + 1;
      const secret = actorsSecret(token.secret, turn);
      return (await saveMeta(store, s, { ...s.meta, turn, actors: hash(secret) })) === "ok" ? { token, link: `a${s.sid}${secret}` } : "again";
    }
    const had = s.people.find((p) => p.person.id === body.person);
    if (!had) throw new ApiError(404, "no_person");
    const secret = newSecret();
    return (await savePerson(store, s, had, { ...had.person, keys: [hash(secret)] })) === "ok" ? { token, link: `p${s.sid}${had.person.id}${secret}` } : "again";
  });
  return fresh(store, token, 200, { token: link });
});

/** GET /api/prove/clean/ — every night, from Vercel: erases the expired sessions and counters. Harmless if others call it. */
export const cleanUp = handler(async (_request, ctx, store, now) => {
  limitReads(ctx, now);
  const erased = await store.clean();
  if (erased) console.log(`[prove] expired sessions erased: ${erased}`);
  return json({ ok: true });
});
