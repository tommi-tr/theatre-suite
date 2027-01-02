import type { DocData, English, ScriptLang } from "./types";

export type { ScriptLang };

/** The language as it is chosen in Settings: English is British or American, which only changes the spelling. */
export const SCRIPT_LANGS: { value: ScriptLang; label: string }[] = [
  { value: "it", label: "Italiano" },
  { value: "en-gb", label: "English (UK)" },
  { value: "en-us", label: "English (US)" },
];

export const scriptLang = (d: Pick<DocData, "lang" | "english">): ScriptLang => (d.lang !== "en" ? "it" : d.english === "us" ? "en-us" : "en-gb");

/** The fields of the script for a choice. */
export function langFields(v: ScriptLang): { lang: DocData["lang"]; english: English | undefined } {
  return v === "it" ? { lang: "it", english: undefined } : { lang: "en", english: v === "en-us" ? "us" : "gb" };
}
