import {
  buildList,
  cueName,
  DEFAULT_CAST_CONFIG,
  DEFAULT_CHARACTERS_CONFIG,
  DEFAULT_LISTS,
  DEFAULT_TITLE_CONFIG,
  defaultListConfig,
  deriveIndex,
  DOC_WORDS,
  headerText,
  orderedCharacters,
  PAGE_SIZES,
  type Align,
  type BardoScript,
  type Caps,
  type CastConfig,
  type CatStyle,
  type CharactersConfig,
  type DocNode,
  type FirstStyle,
  type FormatModel,
  type ImageConfig,
  type ListConfig,
  type PageOf,
  type TextStyle,
  type TitleConfig,
} from "@theatre-suite/show-files/bardo";
import type { Font } from "./font";
import type { Op, PdfImage, PdfPageContent } from "./pdfWriter";
import type { LineCue, ScriptLine } from "./lines";

/**
 * The pages of a Bardo script, laid out by Cue from the text and the format of the `.bardo`: the same measures and rules
 * as Bardo's own pages (apps/bardo: format/css.ts for the look, editor/paginate.ts for where a page ends), computed
 * from the metrics of the fonts instead of the browser, so the same file gives the same pages on every computer.
 * Differences by choice: words are never broken with a hyphen (easier to follow live, and to find again), and a list
 * longer than a page continues on the next one.
 */

/** Points in a millimetre. */
const MM = 72 / 25.4;
/** Points in a CSS pixel. */
const PX = 0.75;
/** Small capitals: capitals at this size. */
const SMALL = 0.7;

export type Family = "serif" | "sans" | "mono";
export interface Face {
  /** The first that has the character is used. */
  fonts: Font[];
  /** Drawn slanted, heavier: the family has no such face. */
  slant: boolean;
  bold: boolean;
}
export type FontSet = (family: Family, bold: boolean, italic: boolean) => Face;

/** How a piece of text is written. */
interface Ink {
  family: Family;
  bold: boolean;
  italic: boolean;
  size: number;
  caps: Caps | "lower";
  /** Space between letters, points. */
  spacing: number;
  lineHeight: number;
  color: string;
  underline: boolean;
  highlight: string | null;
}

interface Item {
  font: Font;
  g: number;
  u: string;
  size: number;
  slant: boolean;
  bold: boolean;
  ink: Ink;
  /** Width with its letter spacing; kerning with the next one apart. */
  w: number;
  kern: number;
  br: boolean;
}

interface Line {
  items: Item[];
  w: number;
  up: number;
  down: number;
  /** Ends its paragraph (or a line break): never stretched. */
  last: boolean;
}

/** A piece of a block that stays together: a line of text, a line of a list. Coordinates from the top of the block. */
interface Row {
  top: number;
  bottom: number;
  ops: Op[];
  /** Must not be the last on a page. */
  keepNext?: boolean;
}

interface Block {
  i: number;
  type: string;
  zone: "doc" | "script";
  rows: Row[];
  /** Drawn with the first row only (name, number of the speech). */
  first: Op[];
  /** The name repeated when the speech goes on: drawn from the top of the new page, taking `h`. */
  cont: { ops: Op[]; h: number } | null;
  height: number;
  before: number;
  after: number;
  splittable: boolean;
  /** Height of a line of its text (to keep headings with what follows). */
  lineH: number;
  titlePage: boolean;
  /** Who speaks (for the headers that name the characters of the page). */
  speaker: string;
  line: Omit<ScriptLine, "page" | "y" | "endPage" | "endY">;
}

export interface LaidOut {
  pages: PdfPageContent[];
  lines: ScriptLine[];
}

const familyOf = (name: string): Family => (name === "sans" || name === "mono" ? name : "serif");

const inkOf = (s: TextStyle): Ink => ({
  family: familyOf(s.font),
  bold: s.bold,
  italic: s.italic,
  size: s.size,
  caps: s.caps,
  spacing: (s.tracking / 1000) * s.size,
  lineHeight: s.lineHeight > 0 ? s.lineHeight : 1.35,
  color: s.color,
  underline: false,
  highlight: null,
});

const withCat = (ink: Ink, c: CatStyle | FirstStyle, explicit = false): Ink => {
  const size = c.caps === "upper" ? ink.size * 0.92 : ink.size;
  return {
    ...ink,
    caps: c.caps,
    size,
    spacing: c.caps === "upper" ? size * 0.04 : ink.spacing,
    italic: c.italic || ink.italic,
    bold: c.bold || ink.bold,
    underline: c.underline || (explicit ? false : ink.underline),
  };
};

class Setter {
  constructor(private fonts: FontSet) {}

  /** Text → glyphs. */
  items(text: string, ink: Ink): Item[] {
    const out: Item[] = [];
    const face = this.fonts(ink.family, ink.bold, ink.italic);
    const push = (u: string, size: number) => {
      const cp = u.codePointAt(0)!;
      let from = face;
      let font = face.fonts.find((f) => f.glyph(cp));
      if (!font) {
        // Another family that has it, or else a visible mark: a character is never lost in silence.
        for (const fam of ["serif", "sans", "mono"] as const) {
          const other = this.fonts(fam, ink.bold, ink.italic);
          font = other.fonts.find((f) => f.glyph(cp));
          if (font) {
            from = other;
            break;
          }
        }
      }
      const f = font ?? face.fonts[0];
      const g = f.glyph(font ? cp : 0x3f);
      out.push({ font: f, g, u, size, slant: from.slant, bold: from.bold, ink, w: f.advance(g) * size + ink.spacing, kern: 0, br: false });
    };
    for (const ch of text.normalize("NFC")) {
      if (ch === "\n") {
        const f = face.fonts[0];
        out.push({ font: f, g: 0, u: "", size: ink.size, slant: false, bold: false, ink, w: 0, kern: 0, br: true });
        continue;
      }
      // Marks that are not to be seen (and the variants of emoji) have no width of their own.
      if (/[\u200b-\u200d\u2060\ufe0f\u00ad]/.test(ch)) continue;
      const c = ch === "\u00a0" || ch === "\t" || ch === "\u202f" ? " " : ch;
      if (ink.caps === "normal") push(c, ink.size);
      else if (ink.caps === "lower") for (const l of c.toLocaleLowerCase()) push(l, ink.size);
      else {
        const upper = c.toLocaleUpperCase();
        // The small capital drawn in the font, as Bardo does; reduced capitals only where there is none.
        const own = ink.caps === "small" && upper !== c ? face.fonts.find((f) => f.glyph(c.codePointAt(0)!)) : undefined;
        const g = own?.smallCap(own.glyph(c.codePointAt(0)!));
        if (own && g) {
          out.push({ font: own, g, u: upper, size: ink.size, slant: face.slant, bold: face.bold, ink, w: own.advance(g) * ink.size + ink.spacing, kern: 0, br: false });
          continue;
        }
        const size = ink.caps === "small" && upper !== c ? ink.size * SMALL : ink.size;
        for (const l of upper) push(l, size);
      }
      // A space that holds two words together.
      if (ch === "\u00a0" || ch === "\u202f") out[out.length - 1].u = "\u00a0";
    }
    return out;
  }

  /** Breaks text into lines. `strut`: the style of the paragraph, whose height every line has at least. */
  lines(items: Item[], width: number, strut: Ink): Line[] {
    items.forEach((it, i) => {
      const next = items[i + 1];
      it.kern = next && !it.br && !next.br && next.font === it.font && next.size === it.size ? it.font.kern(it.g, next.g) * it.size : 0;
    });
    const out: Line[] = [];
    const close = (list: Item[], last: boolean) => {
      let end = list.length;
      while (end && (list[end - 1].u === " " || list[end - 1].br)) end--;
      const seen = list.slice(0, end);
      if (seen.length) seen[seen.length - 1] = { ...seen[seen.length - 1], kern: 0 };
      let [up, down] = [0, 0];
      const face = this.fonts(strut.family, strut.bold, strut.italic).fonts[0];
      for (const b of [{ font: face, size: strut.size, ink: strut }, ...seen]) {
        // Half of the space between lines above, half below (as CSS does).
        const lead = (b.ink.lineHeight * b.ink.size - (b.font.ascent + b.font.descent) * b.ink.size) / 2;
        up = Math.max(up, b.font.ascent * b.ink.size + lead);
        down = Math.max(down, b.font.descent * b.ink.size + lead);
      }
      out.push({ items: seen, w: seen.reduce((n, i) => n + i.w + i.kern, 0) - (seen.length ? seen[seen.length - 1].ink.spacing : 0), up, down, last });
    };
    let start = 0;
    let at = 0;
    let breakAt = -1;
    let i = 0;
    while (i < items.length) {
      const it = items[i];
      if (it.br) {
        close(items.slice(start, i), true);
        start = ++i;
        at = 0;
        breakAt = -1;
        continue;
      }
      at += it.w + it.kern;
      if (at - it.ink.spacing > width + 0.01 && it.u !== " " && i > start) {
        const cut = breakAt > start ? breakAt : i;
        close(items.slice(start, cut), false);
        start = i = cut;
        at = 0;
        breakAt = -1;
        continue;
      }
      const next = items[i + 1];
      if (it.u === " " ? next?.u !== " " : /[-\u2010\u2013\u2014/]/.test(it.u) && next && /\p{L}/u.test(next.u) && i > start) breakAt = i + 1;
      i++;
    }
    if (start < items.length || !out.length || items[items.length - 1]?.br) close(items.slice(start), true);
    return out;
  }

  /** One line drawn at `x`, `top`. */
  draw(line: Line, x: number, top: number, width: number, align: Align): Op[] {
    const ops: Op[] = [];
    const base = top + line.up;
    const spare = width - line.w;
    const spaces = line.items.filter((i) => i.u === " ").length;
    const stretch = align === "justify" && !line.last && spaces && spare > 0 ? spare / spaces : 0;
    let at = x + (align === "center" ? spare / 2 : align === "right" ? spare : 0);
    let run: Item[] = [];
    const flush = () => {
      if (!run.length) return;
      const f = run[0];
      const from = at;
      const glyphs = run.map((i) => {
        const gap = i.kern + (i.u === " " ? stretch : 0);
        at += i.w + gap;
        return { g: i.g, u: i.u === "\u00a0" ? " " : i.u, gap };
      });
      if (f.ink.highlight) ops.push({ t: "rect", x: from, y: base - f.ink.size * 0.8, w: at - from, h: f.ink.size * 1.05, color: f.ink.highlight });
      ops.push({ t: "text", x: from, y: base, font: f.font, size: f.size, color: f.ink.color, spacing: f.ink.spacing, slant: f.slant, bold: f.bold, glyphs });
      if (f.ink.underline) ops.push({ t: "rect", x: from, y: base + f.ink.size * 0.12, w: at - from, h: f.ink.size * 0.055, color: f.ink.color });
      run = [];
    };
    for (const i of line.items) {
      const f = run[0];
      if (f && (f.font !== i.font || f.size !== i.size || f.ink !== i.ink)) flush();
      run.push(i);
    }
    flush();
    return ops;
  }

  /** A paragraph as rows, from `top`. */
  rows(items: Item[], strut: Ink, x: number, top: number, width: number, align: Align): Row[] {
    let y = top;
    return this.lines(items, width, strut).map((l) => {
      const row = { top: y, bottom: y + l.up + l.down, ops: this.draw(l, x, y, width, align) };
      y = row.bottom;
      return row;
    });
  }

  width(text: string, ink: Ink): number {
    return this.lines(this.items(text, ink), Infinity, ink)[0].w;
  }
}

const endOf = (rows: Row[], or = 0) => (rows.length ? rows[rows.length - 1].bottom : or);
const shift = (op: Op, dx: number, dy: number): Op => ({ ...op, x: op.x + dx, y: op.y + dy });

/** The pages of a script. `images`: the pictures of the script ready for the PDF, by their address. */
export function layoutScript(script: BardoScript, fonts: FontSet, images: ReadonlyMap<string, PdfImage> = new Map()): LaidOut {
  // Lists that say the page numbers need the pages first: laid out again until nothing moves.
  let pageOf: PageOf = () => null;
  let out = layoutOnce(script, fonts, images, pageOf);
  for (let round = 0; round < 3 && out.usesPages; round++) {
    const starts = out.starts;
    pageOf = (pos) => {
      let page: number | null = null;
      for (const s of starts) {
        if (s.pos > pos) break;
        page = s.page;
      }
      return page;
    };
    const next = layoutOnce(script, fonts, images, pageOf);
    const same = next.starts.length === out.starts.length && next.starts.every((s, i) => s.page === out.starts[i].page);
    out = next;
    if (same) break;
  }
  return { pages: out.pages, lines: out.lines };
}

function layoutOnce(script: BardoScript, fonts: FontSet, images: ReadonlyMap<string, PdfImage>, pageOf: PageOf) {
  const { doc, data } = script;
  const f: FormatModel = data.format;
  const st = f.styles;
  const set = new Setter(fonts);
  const index = deriveIndex(doc);
  const words = DOC_WORDS[data.lang];
  const size = PAGE_SIZES[f.page.size] ?? PAGE_SIZES.A4;
  const [pageW, pageH] = [size.w * MM, size.h * MM];
  const margins = f.page.script;
  const width = pageW - (margins.inner + margins.outer) * MM;
  const docLeft = Math.max(0, f.page.doc.inner - margins.inner) * MM;
  const docWidth = width - docLeft - Math.max(0, f.page.doc.outer - margins.outer) * MM;
  const docH = pageH - (f.page.doc.top + f.page.doc.bottom) * MM;
  let usesPages = false;

  // The column of the names: as wide as the format says, or as the longest name.
  const pos = f.speech.namePos;
  const speaker = inkOf(st.speaker);
  const gap = (Number.isFinite(f.speech.gap) ? f.speech.gap : 3) * MM;
  let col = Math.max(10 * MM, f.speech.indent * MM - gap);
  if (f.speech.autoIndent) col = Math.max(col, ...data.characters.map((c) => Math.min(width * 0.45, set.width(cueName(c), speaker) + 1 * MM)));
  const dirIndent = f.speech.dirIndent != null ? f.speech.dirIndent * MM : pos === "left" ? col + gap : (pos === "above" ? 12 : 8) * MM;

  // The first time an entry is named, when its category asks for a style of its own.
  const catOf = new Map([...data.items.map((i) => [i.id, i.cat] as const), ...data.characters.map((c) => [c.id, "personaggio"] as const)]);
  const firsts: { from: number; to: number; style: FirstStyle }[] = [];
  for (const [id, occ] of index.occurrences) {
    const style = f.cats[catOf.get(id) ?? ""]?.first;
    if (style && occ[0]?.end) firsts.push({ from: occ[0].pos, to: occ[0].end, style });
  }

  /** The text inside a speech, a direction or a paragraph. */
  const inline = (node: DocNode, at: number, base: Ink): Item[] => {
    const out: Item[] = [];
    node.forEach((child, offset) => {
      if (child.type.name === "hard_break") return void out.push(...set.items("\n", base));
      let ink = base;
      const mark = (name: string) => child.marks.find((m) => m.type.name === name);
      if (mark("inline_dir")) ink = { ...inkOf(st.inline), highlight: base.highlight };
      const cat = mark("cat");
      const catStyle = cat && f.cats[cat.attrs.cat];
      if (catStyle) ink = withCat(ink, catStyle);
      const first = firsts.find((x) => x.from <= at + 1 + offset && at + 1 + offset < x.to);
      if (first) ink = withCat({ ...ink, size: base.size === ink.size ? ink.size : base.size }, first.style, true);
      const fontSize = Number(mark("fontsize")?.attrs.size);
      if (fontSize > 0) ink = { ...ink, size: fontSize };
      const font = mark("font");
      if (font) ink = { ...ink, family: familyOf(String(font.attrs.font)) };
      const caps = mark("caps")?.attrs.mode;
      if (caps === "upper" || caps === "lower" || caps === "small") ink = { ...ink, caps };
      if (mark("strong")) ink = { ...ink, bold: true };
      if (mark("em")) ink = { ...ink, italic: true };
      if (mark("underline")) ink = { ...ink, underline: true };
      const color = mark("color");
      if (color) ink = { ...ink, color: String(color.attrs.color) };
      const highlight = mark("highlight");
      if (highlight) ink = { ...ink, highlight: String(highlight.attrs.color) };
      out.push(...set.items(child.text ?? child.textContent, ink));
    });
    return out;
  };

  /** The lights, sounds and videos marked in a block (a word split in several pieces counts once). */
  const depts: Record<string, LineCue["dept"]> = { bulb: "light", sound: "audio", music: "audio", video: "video" };
  const deptOf = new Map(data.categories.flatMap((c) => (depts[c.icon] ? [[c.id, depts[c.icon]] as const] : [])));
  const itemNames = new Map(data.items.map((i) => [i.id, i.name]));
  const cuesOf = (node: DocNode): LineCue[] => {
    const out: LineCue[] = [];
    let last = { item: "", end: -1 };
    node.descendants((child, at) => {
      const m = child.isText ? child.marks.find((x) => x.type.name === "cat") : undefined;
      const dept = m && deptOf.get(String(m.attrs.cat));
      if (!m || !dept) return;
      const text = child.text ?? "";
      const item = String(m.attrs.item);
      if (last.item === item && last.end === at) out[out.length - 1].text += text;
      else out.push({ dept, name: itemNames.get(item) ?? text.trim(), text });
      last = { item, end: at + child.nodeSize };
    });
    return out;
  };

  const withLh = (ink: Ink, node: DocNode): Ink => (typeof node.attrs.lh === "number" && node.attrs.lh > 0 ? { ...ink, lineHeight: node.attrs.lh } : ink);

  /* ---------------- the blocks ---------------- */

  const every = f.options.lineNumbers ? f.options.lineNumbersEvery || 1 : 0;
  const blocks: Block[] = [];
  let listNumber = 0;
  doc.forEach((node, offset, i) => {
    const type = node.type.name;
    const zone = type === "act" || type === "tableau" || type === "scene" || type === "speech" || type === "direction" ? "script" : "doc";
    const cues = cuesOf(node);
    const b: Block = {
      i,
      type,
      zone,
      rows: [],
      first: [],
      cont: null,
      height: 0,
      before: 0,
      after: 0,
      splittable: node.isTextblock || type === "auto",
      lineH: 0,
      titlePage: type === "auto" && node.attrs.kind === "title",
      speaker: type === "speech" ? String(node.attrs.speaker ?? "") : "",
      line: { id: String(node.attrs.id ?? ""), kind: type, name: "", text: node.textContent, ...(cues.length ? { cues } : {}) },
    };
    blocks.push(b);
    if (!(type === "paragraph" && node.attrs.list === "number")) listNumber = 0;
    const text = (s: TextStyle, x: number, w: number) => {
      const ink = withLh(inkOf(s), node);
      b.rows = set.rows(inline(node, offset, ink), ink, x, 0, w, s.align);
      b.before = s.before;
      b.after = s.after;
      b.lineH = ink.size * ink.lineHeight;
    };
    if (type === "paragraph") {
      const list = node.attrs.list as string | null;
      const indent = list ? 7 * MM : Math.min(6, Math.max(0, Number(node.attrs.indent) || 0)) * 10 * MM;
      const align = node.attrs.align as Align | null;
      text({ ...st.body, align: align ?? st.body.align }, docLeft + indent, docWidth - indent);
      if (list && b.rows.length) {
        const ink = withLh(inkOf(st.body), node);
        const bullet = list === "number" ? `${++listNumber}.` : "\u2022";
        b.first = set.rows(set.items(bullet, ink), ink, docLeft + (list === "number" ? 0 : 2 * MM), 0, 7 * MM, "left")[0].ops;
      }
    } else if (type === "section") text(st.section, docLeft, docWidth);
    else if (type === "direction") text(st.direction, dirIndent, width - dirIndent);
    else if (type === "speech") speech(b, node, offset);
    else if (type === "act" || type === "tableau" || type === "scene") heading(b, node, type);
    else if (type === "auto") auto(b, node);
    b.height = Math.max(endOf(b.rows), b.height);
  });

  function speech(b: Block, node: DocNode, offset: number) {
    const ink = withLh(inkOf(st.speech), node);
    const name = String(node.attrs.name || "?");
    b.line.name = name;
    b.before = st.speech.before;
    b.after = st.speech.after;
    b.lineH = ink.size * ink.lineHeight;
    const said = inline(node, offset, ink);
    const tag: Ink = { ...speaker, caps: "normal", bold: false, italic: true, spacing: 0 };
    const again = f.options.continued ? [...set.items(name, speaker), ...set.items(` ${words.continued}`, tag)] : null;
    if (pos === "left") {
      b.rows = set.rows(said, ink, col + gap, 0, width - col - gap, st.speech.align);
      // The name sits on the line of the first words.
      const nameLines = set.lines(set.items(name, speaker), col, speaker);
      const firstUp = set.lines(said, width - col - gap, ink)[0].up;
      let y = firstUp - nameLines[0].up;
      for (const l of nameLines) {
        b.first.push(...set.draw(l, 0, y, col, st.speaker.align));
        y += l.up + l.down;
      }
      b.height = y;
      if (again) {
        let cy = 0;
        const ops: Op[] = [];
        for (const l of set.lines(again, col, speaker)) {
          ops.push(...set.draw(l, 0, cy, col, st.speaker.align));
          cy += l.up + l.down;
        }
        b.cont = { ops, h: 0 };
      }
    } else {
      if (pos === "above") {
        const head = set.rows(set.items(name, speaker), speaker, 0, st.speaker.before, width, st.speaker.align);
        const top = endOf(head) + st.speaker.after;
        b.rows = set.rows(said, ink, 0, top, width, st.speech.align);
        // The name and the first line are never apart.
        b.rows[0] = { ...b.rows[0], top: 0, ops: [...head.flatMap((r) => r.ops), ...b.rows[0].ops] };
      } else b.rows = set.rows([...set.items(`${name}. `, speaker), ...said], ink, 0, 0, width, st.speech.align);
      if (again) {
        const l = set.lines(again, width, speaker)[0];
        b.cont = { ops: set.draw(l, 0, 0, width, "left"), h: l.up + l.down };
      }
    }
    const n = index.speechNumber.get(offset);
    if (every && n && (n % every === 0 || n === 1)) {
      const num = inkOf(st.number);
      const l = set.lines(set.items(String(n), num), 10 * MM, num)[0];
      // On the line of the name, or of the first words.
      const base = b.first.length ? b.first.find((o) => o.t === "text")!.y : (b.rows[0].ops.find((o) => o.t === "text")?.y ?? ink.size);
      b.first.push(...set.draw(l, -14 * MM, base - l.up, 10 * MM, "right"));
    }
  }

  function heading(b: Block, node: DocNode, type: "act" | "tableau" | "scene") {
    const info = index.parts.find((p) => p.idx === b.i);
    const label = info?.label ?? "";
    const title = String(node.attrs.title ?? "");
    const s = st[type];
    const add = (text: string, style: TextStyle, align: Align, space = 0) => {
      const ink = inkOf(style);
      b.rows.push(...set.rows(set.items(text, ink), ink, 0, b.rows.length ? endOf(b.rows) + space : 0, width, align));
    };
    if (label) add(label, s, s.align);
    b.before = s.before;
    if (type === "scene") {
      if (title && f.partition.sceneTitle !== false) {
        add(title, st.place, st.scene.align, s.after);
        b.height = endOf(b.rows) + 2;
      }
      if (node.attrs.place) add(String(node.attrs.place), st.place, st.place.align, b.height ? 2 : s.after);
      b.after = Math.max(st.place.after, b.rows.length <= 1 ? s.after : 0);
    } else {
      if (title) add(title, st.place, st.act.align);
      b.after = s.after;
    }
    b.lineH = s.size * s.lineHeight;
    b.line.name = label;
    b.line.text = [title, node.attrs.place].filter(Boolean).join(" · ");
  }

  function auto(b: Block, node: DocNode) {
    const kind = String(node.attrs.kind ?? "list");
    const cfg = (node.attrs.config && typeof node.attrs.config === "object" ? node.attrs.config : {}) as Record<string, unknown>;
    const lists = { ...DEFAULT_LISTS, ...(f.lists ?? {}) };
    const left = docLeft + lists.indent * MM;
    const w = docWidth - lists.indent * MM;
    const li = inkOf(st.list);
    const charInk = withCat(li, f.cats.personaggio ?? { caps: "small", italic: false, bold: false });
    b.lineH = li.size * li.lineHeight;
    let margin = 0;
    /** Adds rows under what is there, with the space between (the larger of the two margins). */
    const add = (make: (top: number) => Row[], before: number, after: number, keepNext = false) => {
      const top = b.rows.length ? Math.max(b.height, endOf(b.rows)) + Math.max(margin, before) : 0;
      if (!b.rows.length) b.before = before;
      const rows = make(top);
      if (keepNext) for (const r of rows) r.keepNext = true;
      b.rows.push(...rows);
      b.height = Math.max(b.height, endOf(rows));
      margin = b.after = after;
    };
    const para = (text: string | Item[], ink: Ink, before: number, after: number, x = left, align: Align = "left", keepNext = false) =>
      add((top) => set.rows(typeof text === "string" ? set.items(text, ink) : text, ink, x, top, left + w - x, align), before, after, keepNext);
    const styled = (text: string, s: TextStyle, keepNext = false) => para(text, inkOf(s), s.before, s.after, left, s.align, keepNext);
    /** Two texts side by side, the first in a column. */
    const pair = (a: Item[], c: Item[], column: number, space: number) =>
      add(
        (top) => {
          const one = set.lines(a, column, li);
          const two = set.lines(c, w - column - space, li);
          const rows: Row[] = [];
          let y = top;
          for (let k = 0; k < Math.max(one.length, two.length); k++) {
            const up = Math.max(one[k]?.up ?? 0, two[k]?.up ?? 0);
            const h = up + Math.max(one[k]?.down ?? 0, two[k]?.down ?? 0);
            rows.push({
              top: y,
              bottom: y + h,
              ops: [...(one[k] ? set.draw(one[k], left, y + up - one[k].up, column, "left") : []), ...(two[k] ? set.draw(two[k], left + column + space, y + up - two[k].up, w - column - space, "left") : [])],
            });
            y += h;
          }
          return rows;
        },
        0,
        st.list.after,
      );
    const longest = () => Math.max(20 * MM, ...data.characters.map((c) => set.width(c.name, charInk) + 2 * MM));
    const column = Math.min(w * 0.6, lists.column > 0 ? lists.column * MM : longest());

    if (kind === "title") {
      const c: TitleConfig = { ...DEFAULT_TITLE_CONFIG, ...(cfg as Partial<TitleConfig>) };
      const m = data.meta;
      const one = (text: string, s: TextStyle) => para(text, inkOf(s), s.before, s.after, docLeft, s.align);
      if (m.title) one(m.title, st.title);
      if (c.showSubtitle && m.subtitle) one(m.subtitle, st.subtitle);
      if (c.showBasedOn && m.basedOn) one(`${words.basedOn} ${m.basedOn}`, st.credits);
      if (c.showAuthors && m.authors) one(`${words.by} ${m.authors}`, st.credits);
      if (c.showTranslation && m.translation) one(m.translation, st.credits);
      if (c.showVersion) one(`${words.version} ${data.version}${data.versionLabel ? ` · ${data.versionLabel}` : ""}`, st.credits);
      // The title starts at about a quarter of the page.
      const down = docH * 0.24;
      for (const r of b.rows) {
        r.top += down;
        r.bottom += down;
        r.ops = r.ops.map((o) => shift(o, 0, down));
      }
      b.height = Math.max(docH * 0.6, endOf(b.rows));
      b.line.text = m.title;
    } else if (kind === "characters") {
      const c: CharactersConfig = { ...DEFAULT_CHARACTERS_CONFIG(data.lang), ...(cfg as Partial<CharactersConfig>) };
      if (c.title) styled(c.title, st.section, true);
      const columns = lists.layout === "columns";
      for (const ch of orderedCharacters(data, index, c.order)) {
        const short = c.show !== "name" ? ch.short : "";
        const name = set.items(ch.name, charInk);
        if (columns) pair(name, set.items(short, li), column, gap);
        else para(short ? [...name, ...set.items(lists.separator + short, li)] : name, li, 0, st.list.after);
        if (c.show === "long" && ch.long) para(ch.long, { ...inkOf(st.body), size: Math.max(8, st.body.size - 1) }, 0, 6, left + (columns ? column + gap : 6 * MM), st.body.align);
      }
      b.line.text = c.title;
    } else if (kind === "cast") {
      const c: CastConfig = { ...DEFAULT_CAST_CONFIG(data.lang), ...(cfg as Partial<CastConfig>) };
      if (c.title) styled(c.title, st.section, true);
      const wide = lists.layout === "columns" ? column : 45 * MM;
      for (const r of data.cast) if (r.role.trim()) pair(set.items(r.role, li), set.items(r.people, li), wide, 8 * MM);
      const actors = c.showActors ? data.characters.filter((x) => x.actor.trim()) : [];
      if (actors.length) group(words.actors);
      for (const a of actors) pair(set.items(a.name, charInk), set.items(a.actor, li), wide, 8 * MM);
      b.line.text = c.title;
    } else if (kind === "image") picture(cfg as Partial<ImageConfig>);
    else {
      const c: ListConfig = { ...defaultListConfig(data.lang), ...(cfg as Partial<ListConfig>) };
      if (c.pages) usesPages = true;
      b.line.text = c.title;
      for (const item of buildList(c, data, index, pageOf)) {
        if (item.type === "title") styled(item.text, st.section, true);
        else if (item.type === "group") group(item.text);
        else if (item.type === "empty") para(item.text, { ...li, italic: true, color: "#9aa0aa" }, 0, st.list.after);
        else if (item.type === "table") table(item);
        else {
          entry(item.name, item.character ? charInk : li, item.refs);
          const sub: Ink = { ...li, size: Math.max(8, st.list.size - 1.5), italic: true, color: "#4a4e58" };
          for (const s of [item.desc, item.present]) if (s) para(s, sub, 0, 2, left + 6 * MM);
        }
      }
    }

    function group(text: string) {
      para(text, { ...li, bold: true }, Math.max(st.list.before, 0) || 10, 3, left, "left", true);
    }

    /** "Lantern ......... p. 12" */
    function entry(name: string, ink: Ink, refs: string) {
      add(
        (top) => {
          const right = refs ? set.lines(set.items(refs, li), w * 0.6, li) : [];
          const refW = Math.max(0, ...right.map((l) => l.w));
          const rows = set.rows(set.items(name, ink), li, left, top, w - (refs ? refW + 18 * PX : 0), "left");
          right.forEach((l, k) => {
            if (k && !rows[k]) rows.push({ top: endOf(rows), bottom: endOf(rows) + l.up + l.down, ops: [] });
            rows[k].ops.push(...set.draw(l, left + w - refW, rows[k].top, refW, "right"));
          });
          if (refs) {
            const nameW = set.width(name, ink);
            const y = rows[0].top + (right[0]?.up ?? li.size) - li.size * 0.05;
            for (let x = left + nameW + 6 * PX; x < left + w - refW - 6 * PX && nameW < w - refW; x += 2.25) rows[0].ops.push({ t: "dot", x, y, r: 0.35, color: "#9aa0aa" });
          }
          return rows;
        },
        0,
        st.list.after,
      );
    }

    function table(item: { columns: string[]; rows: { name: string; character: boolean; cells: boolean[] }[] }) {
      const ink: Ink = { ...li, size: Math.max(7, st.list.size - 2) };
      const nameInk = (r: { character: boolean }) => (r.character ? { ...charInk, size: ink.size } : ink);
      const cellW = Math.max(ink.size * 1.2, ...item.columns.map((c) => set.width(c, ink))) + 8;
      const nameW = Math.min(w * 0.5, Math.max(20, ...item.rows.map((r) => set.width(r.name, nameInk(r))))) + 8;
      // Too many scenes for the width: the columns get narrower, the names stay readable.
      const cw = Math.min(cellW, (w - nameW) / Math.max(1, item.columns.length));
      const total = nameW + cw * item.columns.length;
      const h = ink.size * ink.lineHeight + 3;
      const line = "#c3c8d1";
      const grid = (top: number, head: boolean): Op[] => [
        ...(head ? [{ t: "rect" as const, x: left, y: top, w: total, h: 0.5, color: line }] : []),
        { t: "rect", x: left, y: top + h, w: total, h: 0.5, color: line },
        { t: "rect", x: left, y: top, w: 0.5, h, color: line },
        ...item.columns.map((_, k) => ({ t: "rect" as const, x: left + nameW + cw * k, y: top, w: 0.5, h, color: line })),
        { t: "rect", x: left + total, y: top, w: 0.5, h: h + 0.5, color: line },
      ];
      add(
        (top) => {
          const small: Ink = { ...ink, color: "#4a4e58", size: Math.min(ink.size, (ink.size * cw) / cellW) };
          const rows: Row[] = [{ top, bottom: top + h, keepNext: true, ops: grid(top, true) }];
          item.columns.forEach((c, k) => rows[0].ops.push(...set.draw(set.lines(set.items(c, small), Infinity, small)[0], left + nameW + cw * k, top + 1.5, cw, "center")));
          item.rows.forEach((r, n) => {
            const y = top + h * (n + 1);
            const ops = grid(y, false);
            const label = set.lines(set.items(r.name, nameInk(r)), nameW - 8, ink)[0];
            ops.push(...set.draw(label, left + 4, y + 1.5, nameW - 8, "left"));
            r.cells.forEach((on, k) => on && ops.push({ t: "dot", x: left + nameW + cw * (k + 0.5), y: y + h / 2, r: Math.min(2.4, cw * 0.3), color: ink.color }));
            rows.push({ top: y, bottom: y + h, ops });
          });
          return rows;
        },
        4,
        10,
      );
    }

    function picture(c: Partial<ImageConfig>) {
      b.splittable = false;
      b.before = b.after = 6;
      const src = typeof c.src === "string" ? c.src : "";
      const image = images.get(src);
      const ratio = image ? image.h / image.w : 25 / 40;
      let iw = image ? (Math.max(5, Math.min(100, Number(c.width) || 60)) / 100) * docWidth : 40 * MM;
      let ih = iw * ratio;
      const max = docH - 24 - (c.caption ? 24 : 0);
      if (ih > max) [iw, ih] = [(iw * max) / ih, max];
      const x = docLeft + (c.align === "left" ? 0 : c.align === "right" ? docWidth - iw : (docWidth - iw) / 2);
      b.rows.push({ top: 0, bottom: ih, ops: image ? [{ t: "image", x, y: 0, w: iw, h: ih, image }] : [{ t: "rect", x, y: 0, w: iw, h: ih, color: "#eceef2" }] });
      if (c.caption) {
        const ink: Ink = { ...inkOf(st.speech), size: st.speech.size * 0.85, lineHeight: 1.35, italic: true, color: "#4a4e58" };
        b.rows.push(...set.rows(set.items(c.caption, ink), ink, docLeft, ih + 4, docWidth, c.align === "left" || c.align === "right" ? c.align : "center"));
      }
      b.line.text = c.caption ?? "";
    }
  }

  // A page break belongs with what follows.
  for (let k = blocks.length - 2; k >= 0; k--) if (blocks[k].type === "page_break") blocks[k].zone = blocks[k + 1].zone;

  /* ---------------- where the pages end ---------------- */

  interface Placed {
    ops: Op[];
    first: number;
    zone: "doc" | "script";
    speakers: string[];
  }
  const placed: Placed[] = [];
  const lines: ScriptLine[] = [];
  const starts: { pos: number; page: number }[] = [];
  const heights = { doc: docH, script: pageH - (margins.top + margins.bottom) * MM };
  const tops = { doc: f.page.doc.top * MM, script: margins.top * MM };
  let page: Placed = { ops: [], first: 0, zone: blocks[0]?.zone ?? "doc", speakers: [] };
  placed.push(page);
  let y = 0;
  let margin = 0;
  let filled = false;
  const open = (b: Block) => {
    page = { ops: [], first: b.i, zone: b.zone, speakers: [] };
    placed.push(page);
    y = margin = 0;
    filled = false;
  };
  const isHeading = (b: Block | undefined) => b?.type === "act" || b?.type === "tableau" || b?.type === "scene";
  const min = f.options.widows ? 2 : 1;

  /** How much must fit on the page for a heading (or a direction) at `top` not to be left alone at the bottom. */
  const needed = (k: number, top: number): number => {
    let bottom = top + blocks[k].height;
    let space = blocks[k].after;
    let j = k + 1;
    for (; isHeading(blocks[j]); j++) {
      bottom += Math.max(space, blocks[j].before) + blocks[j].height;
      space = blocks[j].after;
    }
    const next = blocks[j];
    if (!next || next.type === "page_break" || next.type === "auto") return bottom;
    const keep = blocks[k].type === "direction" ? 2 : f.partition.keepLines;
    return bottom + Math.max(space, next.before) + Math.min(next.height, keep * next.lineH);
  };

  blocks.forEach((b, k) => {
    const prev = blocks[k - 1];
    const forced =
      (b.type === "act" && f.partition.actNewPage) ||
      (b.type === "scene" && f.partition.sceneNewPage && prev?.type !== "act" && prev?.type !== "tableau") ||
      prev?.type === "page_break" ||
      prev?.titlePage ||
      b.titlePage;
    if (filled && forced) open(b);
    if (b.type === "page_break") return;
    const place = () => (filled ? y + Math.max(margin, b.before) : 0);
    let top = place();
    const limit = () => heights[page.zone];
    const put = (ops: Op[], dy: number) => page.ops.push(...ops.map((o) => shift(o, 0, dy)));

    const n = b.rows.length;
    /** How many rows from `from` fit, the first at `at`. */
    const fits = (from: number, at: number) => {
      let c = 0;
      while (from + c < n && at + b.rows[from + c].bottom - b.rows[from].top <= limit() + 0.4) c++;
      return c;
    };
    if (filled && top + b.height > limit() + 0.4) {
      if (!b.splittable) open(b);
      else {
        const least = b.type === "auto" ? 1 : min;
        const c = fits(0, top);
        if ((b.type !== "auto" && n < least * 2 && c < n) || c < least) open(b);
      }
    } else if (filled && (isHeading(b) || (b.type === "direction" && f.options.keepDirection && blocks[k + 1]?.type === "speech")) && needed(k, top) > limit() + 0.4) open(b);
    top = place();
    // The space above the title is part of its page.
    const start = { page: placed.length, y: top };
    starts.push({ pos: index.blockPos[b.i], page: placed.length });
    if (b.speaker && !page.speakers.includes(b.speaker)) page.speakers.push(b.speaker);
    put(b.first, top);
    let from = 0;
    let bottom = top;
    while (from < n) {
      let c = b.splittable ? fits(from, from ? top : top + b.rows[0].top) : n;
      if (from + c < n) {
        const least = b.type === "auto" ? 1 : min;
        if (n - from - c < least && c > least) c = n - from - least;
        while (c > 1 && b.rows[from + c - 1].keepNext) c--;
        c = Math.max(1, c);
      }
      const dy = from ? top - b.rows[from].top : top;
      for (let r = from; r < from + c; r++) put(b.rows[r].ops, dy);
      from += c;
      bottom = dy + b.rows[from - 1].bottom;
      if (from >= n) break;
      // The rest on the next page, with the name again.
      open(b);
      top = b.cont ? b.cont.h : 0;
      if (b.cont) put(b.cont.ops, 0);
      filled = true;
    }
    if (start.page === placed.length) bottom = Math.max(bottom, top + b.height);
    const at = (zone: "doc" | "script", v: number) => Math.min(1, Math.max(0, (tops[zone] + v) / pageH));
    lines.push({ ...b.line, page: start.page, y: at(placed[start.page - 1].zone, start.y), endPage: placed.length, endY: at(page.zone, bottom) });
    y = bottom;
    margin = b.after;
    filled = true;
  });

  /* ---------------- the sheets ---------------- */

  const header = inkOf(st.header);
  const pages = placed.map((p, k): PdfPageContent => {
    const number = k + 1;
    const leftHand = f.page.mirror && number % 2 === 0;
    const left = (leftHand ? margins.outer : margins.inner) * MM;
    const ops = p.ops.map((o) => shift(o, left, tops[p.zone]));
    const scene = index.scenes[index.blockScene[p.first] ?? -1];
    const act = index.acts[index.blockAct[p.first] ?? -1];
    const ctx = {
      title: data.meta.title,
      actScene: [act?.label, scene?.label].filter(Boolean).join(" · "),
      page: number,
      pages: placed.length,
      version: `${words.version} ${data.version}`,
      characters: p.speakers.map((id) => data.characters.find((c) => c.id === id)?.name ?? "").filter(Boolean).join(", "),
      lang: data.lang,
    };
    const strip = (h: { left: string; center: string; right: string }, ink: Ink, top: (height: number) => number) => {
      const fields = leftHand ? [h.right, h.center, h.left] : [h.left, h.center, h.right];
      const third = (width - 24 * PX) / 3;
      fields.forEach((field, c) => {
        const text = headerText(field, ctx);
        if (!text) return;
        const l = set.lines(set.items(text, ink), Infinity, ink)[0];
        // One line, cut if it does not fit in its third.
        if (l.w > third) {
          const dots = set.items("…", ink);
          let w = dots[0].w;
          const keep: Item[] = [];
          for (const it of l.items) {
            if (w + it.w + it.kern > third) break;
            w += it.w + it.kern;
            keep.push(it);
          }
          l.items = [...keep, ...dots];
          l.w = w;
        }
        ops.push(...set.draw(l, left + c * (third + 12 * PX), top(l.up + l.down), third, (["left", "center", "right"] as const)[c]));
      });
    };
    const zone = p.zone === "doc" ? f.page.doc : margins;
    if (p.zone === "script" || f.header.onDocPages) strip(f.header, header, () => Math.max(8 * PX, zone.top * MM * 0.45));
    if (k > 0 || f.footer.onFirstPage) strip(f.footer, { ...header, italic: false }, (h) => pageH - Math.max(8 * PX, zone.bottom * MM * 0.4) - h);
    if (f.watermark) {
      const ink: Ink = { ...header, family: "sans", bold: true, italic: false, size: 54 * PX, spacing: 54 * PX * 0.12, color: "#f0f0f0", caps: "normal" };
      const l = set.lines(set.items(f.watermark, ink), Infinity, ink)[0];
      const angle = (32 * Math.PI) / 180;
      let along = -l.w / 2;
      const marks: Op[] = [];
      for (const op of set.draw(l, 0, 0, l.w, "left"))
        if (op.t === "text") {
          marks.push({ ...op, x: pageW / 2 + along * Math.cos(angle) + ink.size * 0.35 * Math.sin(angle), y: pageH / 2 - along * Math.sin(angle) + ink.size * 0.35 * Math.cos(angle), rotate: angle });
          along += op.glyphs.reduce((s, g) => s + op.font.advance(g.g) * op.size + op.spacing + g.gap, 0);
        }
      ops.unshift(...marks);
    }
    return { w: pageW, h: pageH, ops };
  });
  return { pages, lines, starts, usesPages };
}
