import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { redisFetch } from "./redis-for-tests";
import { FileStore, MemoryStore, RedisStore, StoreError, type Store } from "./store";

const dir = mkdtempSync(join(tmpdir(), "prove-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const port = Number(process.env.REDIS_TEST_PORT ?? 0);
const homes: Array<[string, () => Store]> = [
  ["memory", () => new MemoryStore()],
  ["file", () => new FileStore(join(dir, "x", "data.json"))],
  ...(port ? [["redis", () => new RedisStore("https://redis.test", "t", redisFetch(port))] as [string, () => Store]] : []),
];
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
let n = 0;
const key = () => `test:${process.pid}:${Date.now()}:${++n}`;

describe.each(homes)("storage: %s", (_name, make) => {
  const store = make();

  it("creates once, reads back, deletes", async () => {
    const k = key();
    expect(await store.read(k)).toBeNull();
    expect(await store.write(k, { check: {}, set: { a: "1" } })).toBe("missing");
    const value = 'città | "x" \\ è\n🎭';
    expect(await store.write(k, { create: true, check: {}, set: { a: value }, expireAt: inAnHour() })).toBe("ok");
    expect(await store.write(k, { create: true, check: {}, set: { a: "2" } })).toBe("conflict");
    expect((await store.read(k))?.get("a")).toEqual({ rev: 1, value });
    await store.remove(k);
    expect(await store.read(k)).toBeNull();
  });

  it("refuses a write based on old data, and then nothing of it is written", async () => {
    const k = key();
    await store.write(k, { create: true, check: {}, set: { a: "1", b: "1" }, expireAt: inAnHour() });
    expect(await store.write(k, { check: { a: 1 }, set: { a: "2" } })).toBe("ok");
    expect(await store.write(k, { check: { a: 1, b: 1 }, set: { a: "3", b: "3" }, del: ["b"] })).toBe("conflict");
    expect(await store.write(k, { check: { c: 0 }, set: { c: "new" }, del: ["b"] })).toBe("ok");
    expect(await store.write(k, { check: { c: 0 }, set: { c: "again" } })).toBe("conflict");
    expect(Object.fromEntries((await store.read(k))!)).toEqual({ a: { rev: 2, value: "2" }, c: { rev: 1, value: "new" } });
    await store.remove(k);
  });

  it("two writers at the same time: exactly one wins", async () => {
    const k = key();
    await store.write(k, { create: true, check: {}, set: { a: "0" }, expireAt: inAnHour() });
    const all = await Promise.all(Array.from({ length: 12 }, (_, i) => store.write(k, { check: { a: 1 }, set: { a: String(i) } })));
    expect(all.filter((r) => r === "ok")).toHaveLength(1);
    await store.remove(k);
  });

  it("forgets at the right time, and counts", async () => {
    const k = key();
    await store.write(k, { create: true, check: {}, set: { a: "0" }, expireAt: Math.floor(Date.now() / 1000) - 1 });
    expect(await store.read(k)).toBeNull();
    const h = key();
    expect([await store.hit(h, 60), await store.hit(h, 60), await store.hit(h, 60)]).toEqual([1, 2, 3]);
  });
});

describe("storage over HTTPS", () => {
  it("a refusal or a silence becomes a plain error, without the command in it", async () => {
    const sad = new RedisStore("https://redis.test", "secret-token", (async () => Response.json({ error: "ERR something about secret-data" }, { status: 400 })) as typeof fetch);
    await expect(sad.read("k")).rejects.toThrow(/^storage answered 400 ERR$/);
    const gone = new RedisStore("https://redis.test", "t", (() => Promise.reject(new Error("no"))) as typeof fetch);
    await expect(gone.read("k")).rejects.toBeInstanceOf(StoreError);
  });
});
