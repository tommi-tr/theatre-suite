import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { buildIndex, makeAnchor, type PageText } from "../model/anchor";
import { buildScript, loadFonts, type BuiltScript } from "./build";
import { DEMO_SOURCES, demoSourceTexts } from "../lib/demoShow";
import { goProposals, withProposals } from "../model/proposals";
import { Library, parseSource } from "../model/sources";
import type { FontSet } from "./layout";
import { changedLines, lineAt, LINES_FILE, lineText, readLines, relocateByLine, type ScriptLine } from "./lines";

type Node = { type: string; attrs: Record<string, unknown>; content?: { type: string; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] }[] };
interface BardoJson {
  format: string;
  formatVersion: number;
  data: Record<string, unknown>;
  content: Node[];
}

let fonts: FontSet;
let source: BardoJson;
const build = (f: unknown) => buildScript(JSON.stringify(f), fonts, async () => null);
const copy = () => structuredClone(source);

/** The text of the pages as pdf.js reads it (as script/pdf.ts does). */
async function pagesOf(b: BuiltScript): Promise<{ pages: PageText[]; lines: ScriptLine[] | null }> {
  const doc = await getDocument({ data: b.pdf.slice(), useSystemFonts: false, verbosity: 0 }).promise;
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const v = page.getViewport({ scale: 1 });
    const items = [];
    for (const it of (await page.getTextContent()).items) {
      if (!("str" in it) || !it.str) continue;
      const size = Math.hypot(it.transform[2], it.transform[3]);
      const [x, y] = v.convertToViewportPoint(it.transform[4], it.transform[5]);
      items.push({ str: it.str, x: x / v.width, y: (y - size * 0.85) / v.height, w: it.width / v.width, h: size / v.height });
    }
    pages.push({ page: n, items });
  }
  const files = [...((await doc.getAttachments()) ?? [])];
  const mine = files.find(([, f]) => f.filename === LINES_FILE);
  const lines = mine ? readLines(mine[1].content ?? (await doc.getAttachmentContent(mine[0]))) : null;
  await doc.loadingTask.destroy();
  return { pages, lines };
}

const plain = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const textOf = (p: PageText) => plain(p.items.map((i) => i.str).join(" "));

beforeAll(async () => {
  fonts = await loadFonts(async (f) => new Uint8Array(readFileSync(`../../${f.path}`)));
  source = JSON.parse(readFileSync("public/demo/locandiera.bardo", "utf8")) as BardoJson;
});

describe("the pages of a Bardo script", () => {
  it("holds every line where the list says, as searchable text", async () => {
    const b = await build(source);
    const { pages, lines } = await pagesOf(b);
    expect(pages.length).toBe(b.pages);
    expect(lines?.length).toBe(b.lines.length);
    const speeches = lines!.filter((l) => l.kind === "speech");
    expect(speeches.length).toBeGreaterThan(80);
    for (const l of speeches) {
      expect(l.endPage + l.endY).toBeGreaterThan(l.page + l.y);
      expect(textOf(pages[l.page - 1])).toContain(plain(l.text).slice(0, 25));
      expect(textOf(pages[l.page - 1])).toContain(plain(l.name));
    }
    // Title page, characters, then the act on a new page, with its number written by Bardo's rules.
    expect(textOf(pages[0])).toContain("lalocandiera");
    expect(textOf(pages[1])).toContain("personaggi");
    expect(textOf(pages[2])).toContain("attoprimo");
    expect(textOf(pages[2])).toContain("scenaprima");
  });

  it("uses the small capitals drawn in the font, as Bardo does", () => {
    const { fonts: [upright] } = fonts("serif", true, false);
    const a = upright.glyph("a".codePointAt(0)!);
    const cap = upright.smallCap(a);
    expect(cap).toBeGreaterThan(0);
    expect(cap).not.toBe(upright.glyph("A".codePointAt(0)!));
    expect(upright.advance(cap)).toBeGreaterThan(upright.advance(a));
    // The slanted one has none: reduced capitals.
    const { fonts: [italic] } = fonts("serif", false, true);
    expect(italic.smallCap(italic.glyph("a".codePointAt(0)!))).toBe(0);
  });

  it("gives the same bytes for the same script", async () => {
    expect((await build(source)).pdf).toEqual((await build(source)).pdf);
  });

  it("continues a speech longer than a page, repeating the name", async () => {
    const f = copy();
    const speech = f.content.find((n) => n.type === "speech")!;
    speech.content = [{ type: "text", text: Array.from({ length: 900 }, (_, i) => `parola${i}`).join(" ") }];
    const b = await build(f);
    const { pages } = await pagesOf(b);
    const l = b.lines.find((x) => x.id === speech.attrs.id)!;
    expect(l.endPage).toBeGreaterThan(l.page);
    expect(textOf(pages[l.page])).toContain("(segue)");
    const all = pages.map(textOf).join("");
    for (let i = 0; i < 900; i += 37) expect(all).toContain(`parola${i}`);
  });

  it("never leaves a heading alone at the bottom of a page", async () => {
    for (let n = 0; n < 14; n++) {
      const f = copy();
      const at = f.content.findIndex((x) => x.type === "scene");
      f.content.splice(at + 2, 0, ...Array.from({ length: 20 + n }, (_, i) => ({ type: "speech", attrs: { id: `x${i}`, speaker: "conte", name: "Conte" }, content: [{ type: "text", text: "Una battuta." }] })), { type: "scene", attrs: { id: "s-new", title: "", place: "Altrove", desc: "" } });
      const { lines } = await build(f);
      const i = lines.findIndex((l) => l.id === "s-new");
      expect(lines[i + 1].page).toBe(lines[i].page);
      for (const l of lines) expect(l.endY).toBeLessThan(0.96);
    }
  });

  it("shows what it does not know as plain text and refuses what is not a script", async () => {
    const f = copy();
    f.formatVersion = 2;
    f.content.push({ type: "hologram", attrs: {}, content: [{ type: "text", text: "Testo del futuro" }] });
    const b = await build(f);
    expect(b.newer).toBe(true);
    expect(b.lines[b.lines.length - 1].text).toBe("Testo del futuro");
    await expect(build({ format: "theatre.cue" })).rejects.toMatchObject({ problem: "not-bardo" });
    await expect(buildScript("{", fonts, async () => null)).rejects.toMatchObject({ problem: "not-json" });
  });

  it("writes every style, list and unusual character without losing text", async () => {
    const f = copy();
    const t = (text: string, ...marks: { type: string; attrs?: Record<string, unknown> }[]) => ({ type: "text", text, marks });
    f.content.push(
      { type: "paragraph", attrs: { list: "number", align: "justify" }, content: [t("Primo", { type: "strong" }), t(" punto", { type: "em" }, { type: "underline" })] },
      { type: "paragraph", attrs: { indent: 2 }, content: [t("Żółć Ωmega Привет", { type: "highlight", attrs: { color: "#fff2a8" } }), { type: "hard_break" }, t("maiuscolo", { type: "caps", attrs: { mode: "upper" } })] },
      { type: "auto", attrs: { id: "l1", kind: "list", config: { what: ["personaggio"], form: "table", columns: "scene", title: "Presenze" } } },
      { type: "auto", attrs: { id: "l2", kind: "list", config: { what: ["scenes"], pages: true, title: "Sommario" } } },
      { type: "auto", attrs: { id: "l3", kind: "cast", config: {} } },
      { type: "auto", attrs: { id: "l4", kind: "image", config: { src: "", caption: "Figura" } } },
    );
    (f.data as { format?: unknown }).format = { watermark: "BOZZA", page: { mirror: true }, speech: { namePos: "above" } };
    const { pages, lines } = await pagesOf(await build(f));
    const all = pages.map(textOf).join("");
    for (const w of ["1.primopunto", "żółć", "ωmega", "привет", "maiuscolo", "presenze", "sommario", "figura", "bozza"]) expect(all).toContain(w);
    const scene = lines!.find((l) => l.kind === "scene")!;
    expect(all).toContain(`pag.${scene.page}`);
  });
});

describe("the script updated in Bardo", () => {
  const speechAt = (f: BardoJson, n: number) => f.content.filter((x) => x.type === "speech")[n];

  it("puts every anchor back on its line, and says which to check", async () => {
    const before = await build(source);
    const old = await pagesOf(before);
    // Ten new lines at the top push everything down; two speeches say the same words.
    const f = copy();
    const [same, rewritten, removed] = [speechAt(f, 30), speechAt(f, 12), speechAt(f, 50)];
    const anchorOn = (n: Node) => {
      const l = before.lines.find((x) => x.id === n.attrs.id)!;
      return makeAnchor(old.pages[l.page - 1], { y: l.y + 0.008 });
    };
    const [a, b, c] = [same, rewritten, removed].map(anchorOn);
    rewritten.content = [{ type: "text", text: "Parole del tutto diverse, scritte ieri notte." }];
    const at = f.content.indexOf(removed);
    const kept = f.content.slice(0, at).reverse().find((n) => n.type === "speech" || n.type === "direction")!;
    f.content.splice(at, 1);
    const first = f.content.findIndex((n) => n.type === "speech");
    f.content.splice(first, 0, ...Array.from({ length: 10 }, (_, i) => ({ ...structuredClone(same), attrs: { ...same.attrs, id: `new${i}` } })));
    const after = await build(f);
    const now = await pagesOf(after);
    const go = (x: typeof a) => relocateByLine(x, before.lines, after.lines, new Map(now.pages.map((p) => [p.page, p])), buildIndex(now.pages));
    const on = (r: { anchor: { page: number; y: number } }) => after.lines[lineAt(after.lines, r.anchor.page, r.anchor.y)].id;

    const ra = go(a);
    expect([ra.status, ra.why, on(ra)]).toEqual(["sure", undefined, same.attrs.id]);
    const rb = go(b);
    expect([rb.status, rb.why, on(rb)]).toEqual(["sure", "changed", rewritten.attrs.id]);
    const rc = go(c);
    expect([rc.status, rc.why, on(rc)]).toEqual(["unsure", "removed", kept.attrs.id]);
  });

  it("lists the lines rewritten, added and removed in the order of the script", async () => {
    const f = copy();
    const [x, y, z] = [speechAt(f, 2), speechAt(f, 5), speechAt(f, 9)];
    x.content = [{ type: "text", text: "Nuova." }];
    f.content.splice(f.content.indexOf(y), 1);
    f.content.splice(f.content.indexOf(z) + 1, 0, { type: "direction", attrs: { id: "dir-new" }, content: [{ type: "text", text: "Buio." }] });
    const changes = changedLines((await build(source)).lines, (await build(f)).lines);
    expect(changes.map((c) => [c.kind, c.line.id])).toEqual([
      ["changed", x.attrs.id],
      ["removed", y.attrs.id],
      ["added", "dir-new"],
    ]);
    expect(lineText(changes[0].line)).toBe(`${x.attrs.name}: Nuova.`);
    expect(changedLines((await build(source)).lines, (await build(source)).lines)).toEqual([]);
  });
});

describe("the lights and sounds marked in Bardo", () => {
  it("become GOs at their point, with the memory or the track of the same name", async () => {
    const { pages, lines } = await pagesOf(await build(source));
    expect(lines!.flatMap((l) => l.cues ?? []).map((c) => [c.dept, c.name, c.text])).toEqual([
      ["light", "Sera", "luce della sera"],
      ["audio", "Tuono", "tuono"],
      ["light", "Luce calda", "più calda"],
    ]);
    const texts = demoSourceTexts();
    const library = new Library([parseSource(DEMO_SOURCES[0], texts.lights), parseSource(DEMO_SOURCES[1], texts.sounds)]);
    const found = goProposals(lines!, pages, [], library);
    expect(found.map((p) => [p.name, p.match?.name ?? null])).toEqual([["Sera", "Sera"], ["Tuono", "Tuono.wav"], ["Luce calda", null]]);
    expect(found[0].anchor.quote).toContain("luce della sera");
    expect(found[1].anchor.quote).toContain("tuono");
    let n = 0;
    const gos = withProposals([], found, (p) => `Luce: ${p.name}`, () => `x${++n}`);
    expect(gos.map((g) => [g.actions.map((a) => a.kind), g.note ?? ""])).toEqual([[["light"], ""], [["audio"], ""], [[], "Luce: Luce calda"]]);
    // Asked again: they are all there.
    expect(goProposals(lines!, pages, gos, library).every((p) => p.goId)).toBe(true);
  });
});
