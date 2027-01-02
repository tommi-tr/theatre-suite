import { parseBardo, type BardoScript } from "@theatre-suite/show-files/bardo";
import { readFont, type Font } from "./font";
import { layoutScript, type Family, type FontSet } from "./layout";
import { LINES_FILE, writeLines, type ScriptLine } from "./lines";
import { writePdf, type PdfImage } from "./pdfWriter";

/** From a `.bardo` file to the pages Cue shows: a PDF with the list of the lines inside (lines.ts). */

const SERIF = "packages/ui/fonts/source-serif-4";
const own = (pkg: string) => (file: string) => `apps/cue/node_modules/@fontsource/${pkg}/files/${pkg}-${file}.woff`;

/**
 * Files of the three families of Bardo, by weight and slope. Source Serif 4 is whole in one file (the original of Adobe);
 * the others have one file for each alphabet ("sets"), tried in this order.
 */
const FACES: Record<Family, { name: string; italics: boolean; sets: string[]; path: (set: string, bold: boolean, italic: boolean) => string }> = {
  serif: { name: "SourceSerif4", italics: true, sets: ["all"], path: (_, bold, italic) => `${SERIF}/SourceSerif4SmText-${bold ? (italic ? "SemiboldIt" : "Semibold") : italic ? "It" : "Regular"}.ttf.woff` },
  sans: { name: "GeistSans", italics: false, sets: ["latin"], path: (set, bold) => own("geist-sans")(`${set}-${bold ? 600 : 400}-normal`) },
  mono: { name: "CourierPrime", italics: true, sets: ["latin", "latin-ext"], path: (set, bold, italic) => own("courier-prime")(`${set}-${bold ? 700 : 400}-${italic ? "italic" : "normal"}`) },
};

export interface FontFile {
  family: Family;
  bold: boolean;
  italic: boolean;
  /** Where the file is in the repository. */
  path: string;
  name: string;
}

export const FONT_FILES: FontFile[] = (Object.keys(FACES) as Family[]).flatMap((family) => {
  const f = FACES[family];
  return [false, true].flatMap((bold) =>
    (f.italics ? [false, true] : [false]).flatMap((italic) =>
      f.sets.map((set) => ({ family, bold, italic, path: f.path(set, bold, italic), name: `${f.name}-${bold ? "Bold" : "Regular"}${italic ? "Italic" : ""}-${set}` })),
    ),
  );
});

export async function loadFonts(read: (f: FontFile) => Promise<Uint8Array>): Promise<FontSet> {
  const loaded = await Promise.all(FONT_FILES.map(async (f): Promise<FontFile & { font: Font }> => ({ ...f, font: readFont(f.name, await read(f)) })));
  return (family, bold, italic) => {
    const slant = italic && !FACES[family].italics;
    return { fonts: loaded.filter((f) => f.family === family && f.bold === bold && f.italic === (italic && !slant)).map((f) => f.font), slant, bold: false };
  };
}

/** The pictures placed in a script (addresses `data:image/…`). */
export function scriptImages(script: BardoScript): string[] {
  const out = new Set<string>();
  script.doc.forEach((n) => {
    const src = n.type.name === "auto" && n.attrs.kind === "image" ? n.attrs.config?.src : null;
    if (typeof src === "string" && src.startsWith("data:image/")) out.add(src);
  });
  return [...out];
}

export interface BuiltScript {
  pdf: Uint8Array;
  pages: number;
  lines: ScriptLine[];
  title: string;
  /** Written by a newer Bardo: something may show as plain text. */
  newer: boolean;
}

/** Throws a BardoReadError when the text is not a script of Bardo. */
export async function buildScript(text: string, fonts: FontSet, image: (src: string) => Promise<PdfImage | null>): Promise<BuiltScript> {
  const script = parseBardo(text);
  const images = new Map<string, PdfImage>();
  for (const src of scriptImages(script)) {
    const im = await image(src).catch(() => null);
    if (im) images.set(src, im);
  }
  const { pages, lines } = layoutScript(script, fonts, images);
  const title = script.data.meta.title;
  return { pdf: writePdf(pages, { title, attachments: [{ name: LINES_FILE, mime: "application/json", data: writeLines(lines) }] }), pages: pages.length, lines, title, newer: script.newer };
}
