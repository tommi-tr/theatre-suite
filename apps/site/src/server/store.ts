/**
 * Where the online rehearsals are kept: a small interface with three homes.
 *
 * A key holds a group of fields (a Redis hash). Every field has a revision number, and a write says
 * which revisions it was based on: if one of them has moved, nothing is written and the caller
 * starts again from the fresh data. That is how two people answering in the same moment never erase
 * each other.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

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

/* ---------------- Redis over HTTPS (Upstash, from the Vercel dashboard) ---------------- */

/** One script = one atomic step on the server. A field is stored as `<revision>|<value>`. */
const WRITE = `
local op = cjson.decode(ARGV[1])
local exists = redis.call('EXISTS', KEYS[1]) == 1
if op.create then
  if exists then return 'conflict' end
elseif not exists then
  return 'missing'
end
local function rev(f)
  local v = redis.call('HGET', KEYS[1], f)
  if not v then return 0 end
  return tonumber(string.match(v, '^(%d+)|')) or 0
end
for f, r in pairs(op.check) do
  if rev(f) ~= r then return 'conflict' end
end
for f, v in pairs(op.set) do
  redis.call('HSET', KEYS[1], f, string.format('%d', rev(f) + 1) .. '|' .. v)
end
for _, f in ipairs(op.del) do
  redis.call('HDEL', KEYS[1], f)
end
if op.expireAt > 0 then redis.call('EXPIREAT', KEYS[1], string.format('%d', op.expireAt)) end
return 'ok'`;

const HIT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;

export class RedisStore implements Store {
  private url: string;
  private token: string;
  private fetcher: typeof fetch;

  constructor(url: string, token: string, fetcher: typeof fetch = fetch) {
    this.url = url;
    this.token = token;
    this.fetcher = fetcher;
  }

  private async command(cmd: Array<string | number>): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetcher(this.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(cmd),
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      throw new StoreError("storage unreachable");
    }
    const body = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
    // The message of the server may repeat the command, so only its first word is kept.
    if (!res.ok || !body || body.error) throw new StoreError(`storage answered ${res.status} ${String(body?.error ?? "").split(" ")[0]}`);
    return body.result;
  }

  async read(key: string): Promise<Map<string, Field> | null> {
    const flat = await this.command(["HGETALL", key]);
    if (!Array.isArray(flat) || flat.length === 0) return null;
    const out = new Map<string, Field>();
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const raw = String(flat[i + 1]);
      const cut = raw.indexOf("|");
      out.set(String(flat[i]), { rev: Number(raw.slice(0, cut)), value: raw.slice(cut + 1) });
    }
    return out;
  }

  async write(key: string, w: Write): Promise<WriteResult> {
    const op = { create: !!w.create, check: w.check, set: w.set, del: w.del ?? [], expireAt: w.expireAt ?? 0 };
    return (await this.command(["EVAL", WRITE, 1, key, JSON.stringify(op)])) as WriteResult;
  }

  async remove(key: string): Promise<void> {
    await this.command(["DEL", key]);
  }

  async hit(key: string, seconds: number): Promise<number> {
    return Number(await this.command(["EVAL", HIT, 1, key, seconds]));
  }
}

/* ---------------- Which one ---------------- */

let chosen: Store | null | undefined;

/** The storage of this site, or `null` when none is set up (the page then says so, calmly). */
export function siteStore(env: NodeJS.ProcessEnv = process.env, dev = false): Store | null {
  if (chosen !== undefined) return chosen;
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) chosen = new RedisStore(url, token);
  // On Vercel files and memory do not last: never pretend that they do.
  else if (!env.VERCEL && (dev || env.REHEARSALS_FILE)) chosen = new FileStore(env.REHEARSALS_FILE || ".data/rehearsals.json");
  else chosen = null;
  return chosen;
}
