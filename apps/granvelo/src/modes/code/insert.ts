import { LIBRARY } from "@theatre-suite/light-code";

/**
 * Where an effect chosen from the list goes: a line that already gives one whole effect to those lights changes effect,
 * a line that waits for one gets it, otherwise it is a new line. Pure: the field writes it.
 */
export interface Insert {
  from: number;
  to: number;
  text: string;
  /** Letters from the end where the cursor stops. */
  back: number;
}

/** `light(1-4) = fire(speed=2)`: the left side and the right one. */
const LINE = /^([^=\n]*[)\w"]\s*)=(?!=)[ \t]*([^\n]*?)[ \t]*$/;

const EXAMPLE = /^(?:light\([^)]*\)|all) = ([^\n]+)$/;
/** The right sides of the examples: chosen with a click, so another click can take their place. */
const EXAMPLES = new Set(LIBRARY.flatMap((f) => f.examples).flatMap((x) => EXAMPLE.exec(x)?.[1] ?? []));

/** Nothing yet, one effect and nothing else (its first bracket closes at the end), or an example as it was. */
function replaceable(s: string): boolean {
  if (!s || EXAMPLES.has(s)) return true;
  if (!/^[a-z_]\w*\(/i.test(s)) return false;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0) return i === s.length - 1;
  }
  return false;
}

export function insertEffect(source: string, cursor: number, call: string, lights: string | null): Insert {
  const start = source.lastIndexOf("\n", cursor - 1) + 1;
  const eol = source.indexOf("\n", cursor);
  const end = eol < 0 ? source.length : eol;
  const line = source.slice(start, end);
  const back = call.endsWith("()") ? 1 : 0;
  const m = LINE.exec(line);
  if (m && replaceable(m[2]) && (!m[2] || !lights || m[1].trim() === lights)) {
    const from = start + line.indexOf("=") + 1;
    return { from, to: end, text: ` ${call}`, back };
  }
  // In the middle of a formula: where the cursor is.
  if (line.includes("=") && cursor < end + 1 && /[=+\-*/(,]\s*$/.test(source.slice(start, cursor))) return { from: cursor, to: cursor, text: call, back };
  const text = `${lights ?? "all"} = ${call}`;
  if (!line.trim()) return { from: start, to: end, text, back };
  return { from: end, to: end, text: `\n${text}`, back };
}

/** An example of the manual: its right side goes to the lights chosen, a longer one is written under what there is. */
export function insertExample(source: string, cursor: number, example: string, lights: string | null): Insert {
  const one = EXAMPLE.exec(example);
  if (one) return { ...insertEffect(source, cursor, one[1], lights), back: 0 };
  const end = source.trimEnd().length;
  return { from: end, to: source.length, text: end ? `\n${example}` : example, back: 0 };
}
