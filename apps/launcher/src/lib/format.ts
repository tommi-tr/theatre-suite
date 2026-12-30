/** "20 dic" (with the year if it is not this one). */
export function fmtDate(date: Date, lang: string): string {
  if (Number.isNaN(date.getTime())) return "";
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(date);
}

/** The size of a file, as a file manager writes it. */
export function fmtSize(bytes: number, lang: string): string {
  const mb = bytes >= 1_000_000;
  const n = mb ? bytes / 1_000_000 : Math.max(1, Math.round(bytes / 1000));
  return `${new Intl.NumberFormat(lang === "it" ? "it-IT" : "en-GB", { maximumFractionDigits: 1 }).format(n)} ${mb ? "MB" : "kB"}`;
}

/** Release notes are written in Markdown: the marks go, the text and the lists stay. */
export function plainNotes(markdown: string): string {
  return markdown
    .replace(/\r/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}
