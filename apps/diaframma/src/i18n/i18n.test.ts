import { baseKey } from "@theatre-suite/core";
import { describe, expect, it } from "vitest";
import { FADE_SHAPES, PRESETS } from "../lib/tone";
import { nativeText } from "../lib/nativeText";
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

/** What the native side of the Mac says: constants, errors, and the texts that end with a code of the system. */
const mac = Object.values(import.meta.glob("../../src-tauri/src/rehearsal/mac/*.rs", { query: "?raw", import: "default", eager: true }) as Record<string, string>).join("\n");
const native = [...mac.matchAll(/(?:&str =\s*|Err\((?:format!\()?|ok_or\()"((?:[A-Z]|macOS )[^"{]*?)(?: \(code \{\w+\}\))?"/g)].map((m) => m[1]);

/** Words of the trade that stay in English on purpose, like on the desks (docs/diaframma/05). */
const KEPT = new Set(["Play", "Pause", "Stop", "Fade in", "Fade out", "Crossfade", "Next", "Pan", "Load", "Clear", "Duplicate", "Delete", "Hide"]);

describe("Italian dictionary", () => {
  it("translates every text of the interface", () => {
    const missing = [...new Set([...direct, ...tables()])].filter((k) => !(k in DICTS.it) && !KEPT.has(k));
    expect(missing.sort()).toEqual([]);
  });

  it("has no translation that nobody uses", () => {
    // A key can also be written in a table: any string of the code counts.
    const used = (k: string) => code.includes(JSON.stringify(k).slice(1, -1)) || tables().includes(k) || native.includes(k);
    expect([...Object.keys(DICTS.it), ...Object.keys(DICTS.en)].filter((k) => !used(baseKey(k)))).toEqual([]);
  });

  it("translates what the native side says on a Mac", () => {
    expect(native.length).toBeGreaterThan(12);
    expect(native.filter((k) => !(k in DICTS.it))).toEqual([]);
    const t = (k: string) => DICTS.it[k] ?? k;
    expect(nativeText(t, "This output did not start (code -50)")).toBe("Questa uscita non è partita (code -50)");
    expect(nativeText(t, new Error("x").message)).toBe("x");
  });

  it("has the texts of the Mac in both languages", () => {
    const keys = (d: object) => Object.keys(d).filter((k) => k.endsWith("@mac"));
    expect(keys(DICTS.en)).toEqual(keys(DICTS.it));
    // On a Mac nothing speaks of Windows, except how the two systems compare.
    const left = [...new Set([...direct, ...tables()])].filter((k) => k.includes("Windows") && !(`${k}@mac` in DICTS.it));
    expect(left.sort()).toEqual([
      "Every program stays on the output chosen here, even when Windows changes its default output (for example when headphones connect).",
      "Every program stays on the output chosen in Diaframma, even when Windows changes its default output. Everything goes back as it was when Diaframma closes.",
      "The volume and the output of the other programs can be changed only on Windows 10 or 11 and on macOS.",
    ]);
  });

  it("keeps the placeholders of every text", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    expect(Object.entries(DICTS.it).filter(([k, v]) => JSON.stringify(ph(k)) !== JSON.stringify(ph(v)))).toEqual([]);
  });
});
