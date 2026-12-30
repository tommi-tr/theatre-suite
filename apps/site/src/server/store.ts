/**
 * Where the online rehearsals are kept: a small interface with three homes.
 *
 * A key holds a group of fields. Every field has a revision number, and a write says
 * which revisions it was based on: if one of them has moved, nothing is written and the caller
 * starts again from the fresh data. That is how two people answering in the same moment never erase
 * each other.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export interface Field {
  rev: number;
  value: string;
}

export interface Write {
  /** The key must not exist yet. Without it, the key must exist. */
  create?: boolean;
  /** Revisions the write is based on (0 = the field must not exist). */
  check: Record<string, number>;
  set: Record<string, string>;
  del?: string[];
  /** Unix time, in seconds, when the whole key disappears. */
  expireAt?: number;
}

export type WriteResult = "ok" | "conflict" | "missing";

export interface Store {
  read(key: string): Promise<Map<string, Field> | null>;
  write(key: string, w: Write): Promise<WriteResult>;
  remove(key: string): Promise<void>;
  /** Counts an event; the count starts again after `seconds`. */
  hit(key: string, seconds: number): Promise<number>;
  /** Erases for good what has expired, and says how many keys. (Expired things are already invisible before.) */
  clean(): Promise<number>;
}

export class StoreError extends Error {}

/* ---------------- Memory (tests) and file (development, preview on the computer) ---------------- */

interface Entry {
  fields: Record<string, Field>;
  expireAt: number;
}

export class MemoryStore implements Store {
  protected data = new Map<string, Entry>();
  private hits = new Map<string, { n: number; until: number }>();
  private now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  protected load(): void {}
  protected save(): void {}

  private entry(key: string): Entry | undefined {
    const e = this.data.get(key);
    if (e && e.expireAt * 1000 <= this.now()) {
      this.data.delete(key);
      return undefined;
    }
    return e;
  }

  async read(key: string): Promise<Map<string, Field> | null> {
    this.load();
    const e = this.entry(key);
    return e ? new Map(Object.entries(e.fields).map(([k, f]) => [k, { ...f }])) : null;
  }

  async write(key: string, w: Write): Promise<WriteResult> {
    this.load();
    let e = this.entry(key);
    if (w.create && e) return "conflict";
    if (!w.create && !e) return "missing";
    for (const [f, rev] of Object.entries(w.check)) if ((e?.fields[f]?.rev ?? 0) !== rev) return "conflict";
    e ??= { fields: {}, expireAt: Number.MAX_SAFE_INTEGER / 1000 };
    for (const [f, value] of Object.entries(w.set)) e.fields[f] = { rev: (e.fields[f]?.rev ?? 0) + 1, value };
    for (const f of w.del ?? []) delete e.fields[f];
    if (w.expireAt) e.expireAt = w.expireAt;
    this.data.set(key, e);
    this.save();
    return "ok";
  }

  async remove(key: string): Promise<void> {
    this.load();
    this.data.delete(key);
    this.save();
  }

  async hit(key: string, seconds: number): Promise<number> {
    const h = this.hits.get(key);
    if (!h || h.until <= this.now()) {
      this.hits.set(key, { n: 1, until: this.now() + seconds * 1000 });
      return 1;
    }
    h.n += 1;
    return h.n;
  }

  async clean(): Promise<number> {
    this.load();
    const before = this.data.size;
    for (const key of [...this.data.keys()]) this.entry(key);
    for (const [key, h] of this.hits) if (h.until <= this.now()) this.hits.delete(key);
    this.save();
    return before - this.data.size;
  }
}

/** Everything in one readable file: only for working on the site on one's own computer. */
export class FileStore extends MemoryStore {
  private path: string;

  constructor(path: string) {
    super();
    this.path = path;
  }

  protected override load(): void {
    if (existsSync(this.path)) this.data = new Map(Object.entries(JSON.parse(readFileSync(this.path, "utf8"))));
  }

  protected override save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(`${this.path}.tmp`, JSON.stringify(Object.fromEntries(this.data), null, 1));
    renameSync(`${this.path}.tmp`, this.path);
  }
}

/* ---------------- Postgres over HTTPS (Neon, from the Vercel dashboard) ---------------- */

/**
 * One row for a key: its fields together, as `{ name: { r: revision, v: value } }`. Every operation
 * is a single statement, so it happens completely or not at all; two writers of the same row wait
 * for each other, and the second one checks the revisions on what the first has left. (The check in UPDATE must stay a count:
 * written as NOT EXISTS, Postgres makes a join of it and does not check again after the wait.)
 */
const TABLES = [
  "CREATE TABLE IF NOT EXISTS prove_data (key text PRIMARY KEY, fields jsonb NOT NULL, expires_at timestamptz NOT NULL)",
  "CREATE TABLE IF NOT EXISTS prove_hits (key text PRIMARY KEY, n integer NOT NULL, expires_at timestamptz NOT NULL)",
];

const READ = "SELECT fields FROM prove_data WHERE key = $1 AND expires_at > now()";

const CREATE = `
INSERT INTO prove_data AS d (key, fields, expires_at)
VALUES ($1, (SELECT coalesce(jsonb_object_agg(s.k, jsonb_build_object('r', 1, 'v', s.v)), '{}') FROM jsonb_each_text($2::jsonb) AS s(k, v)), coalesce(to_timestamp($3::float8), 'infinity'))
ON CONFLICT (key) DO UPDATE SET fields = excluded.fields, expires_at = excluded.expires_at WHERE d.expires_at <= now()
RETURNING key`;

const UPDATE = `
UPDATE prove_data AS d
SET fields = (d.fields || (SELECT coalesce(jsonb_object_agg(s.k, jsonb_build_object('r', coalesce((d.fields -> s.k ->> 'r')::int, 0) + 1, 'v', s.v)), '{}') FROM jsonb_each_text($2::jsonb) AS s(k, v)))
      - ARRAY(SELECT jsonb_array_elements_text($4::jsonb)),
    expires_at = coalesce(to_timestamp($3::float8), d.expires_at)
WHERE d.key = $1 AND d.expires_at > now()
  AND (SELECT count(*) FROM jsonb_each_text($5::jsonb) AS c(k, r) WHERE coalesce((d.fields -> c.k ->> 'r')::int, 0) <> c.r::int) = 0
RETURNING key`;

const HIT = `
INSERT INTO prove_hits AS h (key, n, expires_at) VALUES ($1, 1, now() + make_interval(secs => $2::float8))
ON CONFLICT (key) DO UPDATE SET
  n = CASE WHEN h.expires_at <= now() THEN 1 ELSE h.n + 1 END,
  expires_at = CASE WHEN h.expires_at <= now() THEN excluded.expires_at ELSE h.expires_at END
RETURNING n`;

const codeOf = (e: unknown): string => String((e as { code?: unknown } | null)?.code ?? "");

export class NeonStore implements Store {
  private sql: NeonQueryFunction<false, false>;

  constructor(url: string) {
    this.sql = neon(url);
  }

  private async ask(query: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
    // The free database sleeps when nobody uses it: the first answer may take a moment.
    return await this.sql.query(query, params, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
  }

  private async run(query: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
    try {
      try {
        return await this.ask(query, params);
      } catch (e) {
        if (codeOf(e) !== "42P01") throw e;
      }
      // The tables are not there yet: the very first time, the site makes them by itself.
      for (const table of TABLES) {
        await this.ask(table).catch((e: unknown) => {
          // Someone else is making the same table in this very moment.
          if (!["23505", "42P07"].includes(codeOf(e))) throw e;
        });
      }
      return await this.ask(query, params);
    } catch (e) {
      // The message of the server may repeat the data, so only its code is kept.
      const code = codeOf(e);
      throw new StoreError(/^[0-9A-Z]{5}$/.test(code) ? `storage answered ${code}` : "storage unreachable");
    }
  }

  async read(key: string): Promise<Map<string, Field> | null> {
    const [row] = await this.run(READ, [key]);
    if (!row) return null;
    return new Map(Object.entries(row.fields as Record<string, { r: number; v: string }>).map(([k, f]) => [k, { rev: f.r, value: f.v }]));
  }

  async write(key: string, w: Write): Promise<WriteResult> {
    const until = w.expireAt ?? null;
    if (w.create) return (await this.run(CREATE, [key, JSON.stringify(w.set), until])).length ? "ok" : "conflict";
    const done = await this.run(UPDATE, [key, JSON.stringify(w.set), until, JSON.stringify(w.del ?? []), JSON.stringify(w.check)]);
    if (done.length) return "ok";
    return (await this.run("SELECT 1 AS yes FROM prove_data WHERE key = $1 AND expires_at > now()", [key])).length ? "conflict" : "missing";
  }

  async remove(key: string): Promise<void> {
    await this.run("DELETE FROM prove_data WHERE key = $1", [key]);
  }

  async hit(key: string, seconds: number): Promise<number> {
    return Number((await this.run(HIT, [key, seconds]))[0].n);
  }

  async clean(): Promise<number> {
    await this.run("DELETE FROM prove_hits WHERE expires_at <= now()");
    return (await this.run("DELETE FROM prove_data WHERE expires_at <= now() RETURNING key")).length;
  }
}

/* ---------------- Which one ---------------- */

let chosen: Store | null | undefined;

/** The storage of this site, or `null` when none is set up (the page then says so, calmly). */
export function siteStore(env: NodeJS.ProcessEnv = process.env, dev = false): Store | null {
  if (chosen !== undefined) return chosen;
  if (env.DATABASE_URL) chosen = new NeonStore(env.DATABASE_URL);
  // On Vercel files and memory do not last: never pretend that they do.
  else if (!env.VERCEL && (dev || env.REHEARSALS_FILE)) chosen = new FileStore(env.REHEARSALS_FILE || ".data/rehearsals.json");
  else chosen = null;
  return chosen;
}
