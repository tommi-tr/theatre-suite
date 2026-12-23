import { describe, expect, it } from "vitest";
import { FADE_SHAPES, PRESETS } from "../lib/tone";
import { DICTS } from "./index";

/** Every text written as t("…") in the interface must have its Italian translation. */
const sources = import.meta.glob(["../**/*.tsx", "../**/*.ts", "!../**/*.test.ts", "!../i18n/**"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const code = Object.values(sources).join("\n");

/** Texts translated later with t(variable): the tables of the interface and the ready-made sounds. */
function tables(): string[] {
  const out = [...PRESETS.flatMap((p) => [p.name, p.hint ?? p.name]), ...FADE_SHAPES.map((s) => s.name)];
  // `t(cond ? "a" : "b")`, `{ label: "…", title: "…" }`, `kill("low", "Low")`, `label("Gain")`, `["tone", "gauge", "Knobs"]`.
  for (const m of code.matchAll(/\bt\(\s*[\w.]+\s*\?\s*"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) out.push(m[1], m[2]);
  for (const m of code.matchAll(/\b(?:kill\("\w+", |label\()"([^"]+)"\)/g)) out.push(m[1]);
  for (const m of code.matchAll(/\["(?:tone|eq|speed)", "\w+", "([^"]+)"\]/g)) out.push(m[1]);
  for (const m of code.matchAll(/id: "(?:smooth|linear|full|cut)", name: "([^"]+)"/g)) out.push(m[1]);
  // The keys of the guide: `["Space", "GO: …"],`.
  for (const m of code.matchAll(/^  \[(?!"(?:tone|eq|speed)")[^\n]*?, "([^"]+)"\],$/gm)) out.push(m[1]);
  return out;
}
const direct = [...code.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string);

/** Words of the trade that stay in English on purpose, like on the desks (docs/diaframma/05). */
const KEPT = new Set(["Play", "Pause", "Stop", "Fade in", "Fade out", "Crossfade", "Next", "Pan", "Load", "Clear", "Duplicate", "Delete", "Hide"]);

describe("Italian dictionary", () => {
  it("translates every text of the interface", () => {
    const missing = [...new Set([...direct, ...tables()])].filter((k) => !(k in DICTS.it) && !KEPT.has(k));
    expect(missing.sort()).toEqual([]);
  });

  it("has no translation that nobody uses", () => {
    // A key can also be written in a table: any string of the code counts.
    const unused = Object.keys(DICTS.it).filter((k) => !code.includes(JSON.stringify(k).slice(1, -1)) && !tables().includes(k));
    expect(unused).toEqual([]);
  });

  it("keeps the placeholders of every text", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    expect(Object.entries(DICTS.it).filter(([k, v]) => JSON.stringify(ph(k)) !== JSON.stringify(ph(v)))).toEqual([]);
  });
});
