import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { neonConfig } from "@neondatabase/serverless";
import { usePostgres } from "./postgres-for-tests";
import { FileStore, MemoryStore, NeonStore, StoreError, type Store } from "./store";

const dir = mkdtempSync(join(tmpdir(), "prove-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const postgres = process.env.POSTGRES_TEST_URL;
const homes: Array<[string, () => Store]> = [
  ["memory", () => new MemoryStore()],
  ["file", () => new FileStore(join(dir, "x", "data.json"))],
  ...(postgres ? [["postgres", () => new NeonStore(usePostgres(postgres))] as [string, () => Store]] : []),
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

  it("many writers of the same fields, all insisting: nothing is lost", async () => {
    const k = key();
    await store.write(k, { create: true, check: {}, set: { a: "", b: "" }, expireAt: inAnHour() });
    const add = async (field: string, mark: string) => {
      for (;;) {
        const f = (await store.read(k))!.get(field)!;
        if ((await store.write(k, { check: { [field]: f.rev }, set: { [field]: f.value + mark } })) === "ok") return;
      }
    };
    const marks = [..."abcdefghijklmnopqrst"];
    await Promise.all(marks.map((m, i) => add(i % 2 ? "a" : "b", m)));
    const end = (await store.read(k))!;
    expect([...(end.get("a")!.value + end.get("b")!.value)].sort()).toEqual(marks);
    expect([end.get("a")!.rev, end.get("b")!.rev]).toEqual([11, 11]);
    await store.remove(k);
  });

  it("forgets at the right time, and counts", async () => {
    const k = key();
    await store.write(k, { create: true, check: {}, set: { a: "0" }, expireAt: Math.floor(Date.now() / 1000) - 1 });
    expect(await store.read(k)).toBeNull();
    expect(await store.write(k, { check: {}, set: { a: "1" } })).toBe("missing");
    expect(await store.write(k, { create: true, check: {}, set: { a: "again" }, expireAt: inAnHour() })).toBe("ok");
    expect((await store.read(k))?.get("a")).toEqual({ rev: 1, value: "again" });
    await store.remove(k);
    const h = key();
    expect([await store.hit(h, 60), await store.hit(h, 60), await store.hit(h, 60)]).toEqual([1, 2, 3]);
  });

  it("the nightly cleaning erases what has expired, and nothing else", async () => {
    await store.clean();
    const [old, older, alive] = [key(), key(), key()];
    const past = Math.floor(Date.now() / 1000) - 1;
    await store.write(old, { create: true, check: {}, set: { a: "0" }, expireAt: past });
    await store.write(older, { create: true, check: {}, set: { a: "0" }, expireAt: past - 86400 });
    await store.write(alive, { create: true, check: {}, set: { a: "0" }, expireAt: inAnHour() });
    expect(await store.clean()).toBe(2);
    expect(await store.clean()).toBe(0);
    expect((await store.read(alive))?.get("a")?.value).toBe("0");
    await store.remove(alive);
  });
});

describe("storage over HTTPS", () => {
  it("a refusal or a silence becomes a plain error, without the data in it", async () => {
    const store = new NeonStore("postgresql://user:secret-password@db.test.neon.tech/prove");
    neonConfig.fetchFunction = async () => Response.json({ message: "bad value secret-data", code: "22P02" }, { status: 400 });
    await expect(store.read("k")).rejects.toThrow(/^storage answered 22P02$/);
    neonConfig.fetchFunction = () => Promise.reject(new Error("secret-password"));
    await expect(store.read("k")).rejects.toThrow(/^storage unreachable$/);
    await expect(store.read("k")).rejects.toBeInstanceOf(StoreError);
  });
});
