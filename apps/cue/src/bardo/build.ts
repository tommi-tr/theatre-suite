import { parseBardo, type BardoScript } from "@theatre-suite/show-files/bardo";
import { readFont, type Font } from "./font";
import { layoutScript, type Family, type FontSet } from "./layout";
import { LINES_FILE, writeLines, type ScriptLine } from "./lines";
import { writePdf, type PdfImage } from "./pdfWriter";

/** From a `.bardo` file to the pages Cue shows: a PDF with the list of the lines inside (lines.ts). */

/** Files of the three families of Bardo, by weight and slope; every one with its extended alphabets after it. */
const FACES: Record<Family, { dir: string; name: string; bold: number; italics: boolean; sets: string[] }> = {
  serif: { dir: "source-serif-4", name: "SourceSerif4", bold: 600, italics: true, sets: ["latin", "latin-ext", "greek", "cyrillic"] },
  sans: { dir: "geist-sans", name: "GeistSans", bold: 600, italics: false, sets: ["latin"] },
  mono: { dir: "courier-prime", name: "CourierPrime", bold: 700, italics: true, sets: ["latin", "latin-ext"] },
};

export interface FontFile {
  family: Family;
  bold: boolean;
  italic: boolean;
  /** "source-serif-4-latin-400-normal" */
  file: string;
  dir: string;
  name: string;
}

export const FONT_FILES: FontFile[] = (Object.keys(FACES) as Family[]).flatMap((family) => {
  const f = FACES[family];
  return [false, true].flatMap((bold) =>
    (f.italics ? [false, true] : [false]).flatMap((italic) =>
      f.sets.map((set) => ({
        family,
        bold,
        italic,
        dir: f.dir,
        file: `${f.dir}-${set}-${bold ? f.bold : 400}-${italic ? "italic" : "normal"}`,
        name: `${f.name}-${bold ? "Bold" : "Regular"}${italic ? "Italic" : ""}-${set}`,
      })),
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
