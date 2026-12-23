import { describe, expect, it } from "vitest";
import { APPS } from "../lib/apps";
import { FEEDBACK } from "../lib/feedback";
import { DICTS } from "./index";

const sources = import.meta.glob(["../**/*.tsx", "../**/*.ts", "!../**/*.test.ts", "!./**"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const native = import.meta.glob(["../../../../crates/launcher-core/src/**/*.rs", "../../src-tauri/src/*.rs"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const TEXT = `"((?:[^"\\\\]|\\\\.)*)"`;
const all = (code: string, re: RegExp) => [...code.matchAll(re)].flatMap((m) => m.slice(1)).map((s) => JSON.parse(`"${s}"`) as string);

/** Texts written as t("…"), tr("…") and plural(t, n, "…", "…"), plus the ones kept in tables. */
const used = new Set<string>([...APPS.map((a) => a.about), FEEDBACK.action, FEEDBACK.note]);
for (const code of Object.values(sources)) {
  for (const k of all(code, new RegExp(`\\btr?\\(\\s*${TEXT}`, "g"))) used.add(k);
  for (const k of all(code, new RegExp(`\\bplural\\([^"]*?${TEXT},\\s*${TEXT}`, "g"))) used.add(k);
}

/** Sentences the native side can answer with (tests and internal errors excluded). */
const errors = new Set<string>();
for (const code of Object.values(native)) {
  const real = code.split("#[cfg(test)]")[0];
  for (const k of all(real, new RegExp(`(?:Err\\(|ok_or\\(|ok_or_else\\(\\|\\| |map_err\\(\\|_\\| |let damaged = \\|\\| |const CANNOT_WRITE: &str = |let disk = \\|_: std::io::Error\\| )${TEXT}`, "g"))) errors.add(k);
}
const INTERNAL = ["Unknown app", "Internal error", "Invalid file name", "Only https addresses are allowed"];

describe("Italian dictionary", () => {
  it("finds the texts in the code", () => {
    expect(used.size).toBeGreaterThan(80);
    expect(errors.size).toBeGreaterThan(12);
  });

  it("translates every text of the interface", () => {
    expect([...used].filter((k) => !(k in DICTS.it))).toEqual([]);
  });

  it("translates every sentence of the native side", () => {
    expect([...errors].filter((k) => !(k in DICTS.it) && !INTERNAL.includes(k))).toEqual([]);
  });

  it("has no translation that nobody uses", () => {
    expect(Object.keys(DICTS.it).filter((k) => !used.has(k) && !errors.has(k))).toEqual([]);
  });

  it("keeps the placeholders of every text", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    expect(Object.entries(DICTS.it).filter(([k, v]) => ph(k) !== ph(v))).toEqual([]);
  });
});
