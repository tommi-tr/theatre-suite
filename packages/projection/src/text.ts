/** Turns a pasted text into steps: one per line, or one per block (blank lines between blocks). */
export function splitText(text: string, by: "line" | "block"): string[] {
  const clean = text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const parts = by === "line" ? clean.split("\n") : clean.split(/\n[ \t]*\n+/);
  return parts.map((p) => p.split("\n").map((l) => l.trimEnd()).join("\n").trim()).filter(Boolean);
}

/** Name of a text step: its first words. */
export function textName(text: string, max = 60): string {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}
