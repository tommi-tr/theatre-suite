import { strToU8, zlibSync } from "fflate";
import type { Font } from "./font";

/** What a page is made of. Points, from the top left corner; `y` of a text is its baseline. */
export type Op =
  | { t: "text"; x: number; y: number; font: Font; size: number; color: string; spacing: number; slant: boolean; bold: boolean; glyphs: Glyph[]; rotate?: number }
  | { t: "rect"; x: number; y: number; w: number; h: number; color: string }
  | { t: "dot"; x: number; y: number; r: number; color: string }
  | { t: "image"; x: number; y: number; w: number; h: number; image: PdfImage };

export interface Glyph {
  g: number;
  /** The text it stands for (search, copy, anchors). */
  u: string;
  /** Extra space after it (kerning, justified lines), in points. */
  gap: number;
}

export interface PdfImage {
  /** JPEG (colour). */
  jpeg: Uint8Array;
  w: number;
  h: number;
}

export interface PdfPageContent {
  w: number;
  h: number;
  ops: Op[];
}

export interface PdfInfo {
  title: string;
  /** Files carried inside the PDF. */
  attachments?: { name: string; mime: string; data: Uint8Array }[];
}

const n = (v: number) => (Math.round(v * 1000) / 1000).toString();
const hex4 = (v: number) => v.toString(16).padStart(4, "0");
const utf16 = (s: string) => Array.from({ length: s.length }, (_, i) => hex4(s.charCodeAt(i))).join("");
const pdfText = (s: string) => `<feff${utf16(s)}>`;

/** "#rrggbb", "#rgb" or "rgb(…)" → the three numbers of PDF (black when it is something else). */
export function rgb(c: string): string {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  let v: number[] = [0, 0, 0];
  if (h) v = h[1].length === 3 ? [...h[1]].map((x) => parseInt(x + x, 16)) : [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16));
  else {
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(c.trim());
    if (m) v = [1, 2, 3].map((i) => Math.min(255, Number(m[i])));
  }
  return v.map((x) => n(x / 255)).join(" ");
}

/** Writes a PDF 1.7: embedded fonts, searchable text, compressed pages. The same pages always give the same bytes. */
export function writePdf(pages: PdfPageContent[], info: PdfInfo): Uint8Array {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (d: Uint8Array | string) => {
    const b = typeof d === "string" ? strToU8(d, true) : d;
    chunks.push(b);
    size += b.length;
  };
  let count = 0;
  const reserve = () => ++count;
  const object = (id: number, body: string) => {
    offsets[id] = size;
    put(`${id} 0 obj\n${body}\nendobj\n`);
    return id;
  };
  const stream = (id: number, dict: string, data: Uint8Array, packed = false) => {
    const d = packed ? data : zlibSync(data, { level: 6 });
    offsets[id] = size;
    put(`${id} 0 obj\n<<${dict}${packed ? "" : "/Filter/FlateDecode"}/Length ${d.length}>>\nstream\n`);
    put(d);
    put("\nendstream\nendobj\n");
    return id;
  };
  put("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n");

  const catalog = reserve();
  const tree = reserve();
  const resources = reserve();
  const fonts = new Map<Font, { key: string; id: number; used: Map<number, string> }>();
  const images = new Map<PdfImage, { key: string; id: number }>();

  const kids: number[] = [];
  for (const p of pages) {
    const out: string[] = [];
    for (const op of p.ops) {
      if (op.t === "rect") out.push(`${rgb(op.color)} rg ${n(op.x)} ${n(p.h - op.y - op.h)} ${n(op.w)} ${n(op.h)} re f`);
      else if (op.t === "dot") {
        const [x, y, r, k] = [op.x, p.h - op.y, op.r, op.r * 0.5523];
        out.push(
          `${rgb(op.color)} rg ${n(x + r)} ${n(y)} m ${n(x + r)} ${n(y + k)} ${n(x + k)} ${n(y + r)} ${n(x)} ${n(y + r)} c ${n(x - k)} ${n(y + r)} ${n(x - r)} ${n(y + k)} ${n(x - r)} ${n(y)} c ` +
            `${n(x - r)} ${n(y - k)} ${n(x - k)} ${n(y - r)} ${n(x)} ${n(y - r)} c ${n(x + k)} ${n(y - r)} ${n(x + r)} ${n(y - k)} ${n(x + r)} ${n(y)} c f`,
        );
      } else if (op.t === "image") {
        let im = images.get(op.image);
        if (!im) images.set(op.image, (im = { key: `I${images.size + 1}`, id: reserve() }));
        out.push(`q ${n(op.w)} 0 0 ${n(op.h)} ${n(op.x)} ${n(p.h - op.y - op.h)} cm /${im.key} Do Q`);
      } else if (op.glyphs.length) {
        let f = fonts.get(op.font);
        if (!f) fonts.set(op.font, (f = { key: `F${fonts.size + 1}`, id: reserve(), used: new Map() }));
        let run = "";
        const parts: string[] = [];
        for (const g of op.glyphs) {
          if (!f.used.has(g.g)) f.used.set(g.g, g.u);
          run += hex4(g.g);
          if (Math.abs(g.gap) > 0.001) {
            parts.push(`<${run}>${n((-g.gap * 1000) / op.size)}`);
            run = "";
          }
        }
        if (run) parts.push(`<${run}>`);
        const [c, s] = op.rotate ? [Math.cos(op.rotate), Math.sin(op.rotate)] : [1, 0];
        const skew = op.slant ? 0.2126 : 0;
        const matrix = [c, s, skew * c - s, skew * s + c, op.x, p.h - op.y].map(n).join(" ");
        // A heavier weight the font does not have: the outline is drawn too.
        const weight = op.bold ? `${rgb(op.color)} RG 2 Tr ${n(op.size * 0.028)} w ` : "";
        out.push(`q ${rgb(op.color)} rg ${weight}BT /${f.key} ${n(op.size)} Tf ${n(op.spacing)} Tc ${matrix} Tm [${parts.join("")}] TJ ET Q`);
      }
    }
    const content = stream(reserve(), "", strToU8(out.join("\n"), true));
    kids.push(object(reserve(), `<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${n(p.w)} ${n(p.h)}]/Resources ${resources} 0 R/Contents ${content} 0 R>>`));
  }

  for (const [font, f] of fonts) {
    const used = [...f.used].sort((a, b) => a[0] - b[0]);
    const file = stream(reserve(), font.cff ? "/Subtype/OpenType" : `/Length1 ${font.file.length}`, font.file);
    const k = (v: number) => n(v * 1000);
    const descriptor = object(
      reserve(),
      `<</Type/FontDescriptor/FontName/${font.name}/Flags ${font.italicAngle ? 68 : 4}/FontBBox[${font.bbox.map(k).join(" ")}]/ItalicAngle ${n(font.italicAngle)}/Ascent ${k(font.ascent)}/Descent ${k(-font.descent)}/CapHeight ${k(font.capHeight)}/StemV 80/${font.cff ? "FontFile3" : "FontFile2"} ${file} 0 R>>`,
    );
    const widths = used.map(([g]) => `${g}[${k(font.advance(g))}]`).join("");
    const cid = object(
      reserve(),
      `<</Type/Font/Subtype/${font.cff ? "CIDFontType0" : "CIDFontType2/CIDToGIDMap/Identity"}/BaseFont/${font.name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${descriptor} 0 R/DW 1000/W[${widths}]>>`,
    );
    const rows: string[] = [];
    for (let i = 0; i < used.length; i += 100) {
      const part = used.slice(i, i + 100);
      rows.push(`${part.length} beginbfchar\n${part.map(([g, u]) => `<${hex4(g)}><${utf16(u)}>`).join("\n")}\nendbfchar`);
    }
    const toUnicode = stream(
      reserve(),
      "",
      strToU8(
        `/CIDInit/ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def /CMapName/Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000><ffff> endcodespacerange\n${rows.join("\n")}\nendcmap CMapName currentdict/CMap defineresource pop end end`,
        true,
      ),
    );
    object(f.id, `<</Type/Font/Subtype/Type0/BaseFont/${font.name}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${toUnicode} 0 R>>`);
  }
  for (const [im, { id }] of images) stream(id, `/Type/XObject/Subtype/Image/Width ${im.w}/Height ${im.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, im.jpeg, true);

  object(resources, `<</Font<<${[...fonts.values()].map((f) => `/${f.key} ${f.id} 0 R`).join("")}>>/XObject<<${[...images.values()].map((i) => `/${i.key} ${i.id} 0 R`).join("")}>>>>`);
  object(tree, `<</Type/Pages/Count ${kids.length}/Kids[${kids.map((k) => `${k} 0 R`).join(" ")}]>>`);
  const files = (info.attachments ?? []).map((a) => {
    const data = stream(reserve(), `/Type/EmbeddedFile/Subtype/${a.mime.replace("/", "#2F")}`, a.data);
    return `${pdfText(a.name)} ${object(reserve(), `<</Type/Filespec/F(${a.name})/UF ${pdfText(a.name)}/EF<</F ${data} 0 R>>>>`)} 0 R`;
  });
  object(catalog, `<</Type/Catalog/Pages ${tree} 0 R${files.length ? `/Names<</EmbeddedFiles<</Names[${files.join(" ")}]>>>>` : ""}>>`);
  const meta = object(reserve(), `<</Title ${pdfText(info.title)}/Producer(Cue)>>`);

  const xref = size;
  put(`xref\n0 ${count + 1}\n0000000000 65535 f \n${Array.from({ length: count }, (_, i) => `${String(offsets[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}`);
  put(`trailer\n<</Size ${count + 1}/Root ${catalog} 0 R/Info ${meta} 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return all;
}
