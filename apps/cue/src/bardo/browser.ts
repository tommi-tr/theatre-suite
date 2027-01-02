import { buildScript, loadFonts, type BuiltScript, type FontFile } from "./build";
import type { FontSet } from "./layout";
import type { PdfImage } from "./pdfWriter";

/** buildScript in the app: the fonts from the app's own files, the pictures through a canvas. */

/** The addresses of the files named in build.ts, by the name of the file. */
const urls = Object.entries(
  import.meta.glob<string>(
    [
      "../../../../packages/ui/fonts/source-serif-4/*.woff",
      "/node_modules/@fontsource/geist-sans/files/geist-sans-latin-{400,600}-normal.woff",
      "/node_modules/@fontsource/courier-prime/files/courier-prime-{latin,latin-ext}-{400,700}-{normal,italic}.woff",
    ],
    { query: "?url", import: "default", eager: true },
  ),
);

async function readFile(f: FontFile): Promise<Uint8Array> {
  const name = f.path.slice(f.path.lastIndexOf("/"));
  const url = urls.find(([path]) => path.endsWith(name))?.[1];
  if (!url) throw new Error(`missing font ${name}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`font ${name}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

let fonts: Promise<FontSet> | null = null;

/** Any picture the browser reads → JPEG on white, not larger than a page needs. */
async function toJpeg(src: string): Promise<PdfImage | null> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
  return blob && blob.type === "image/jpeg" ? { jpeg: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height } : null;
}

export async function scriptFromBardo(text: string): Promise<BuiltScript> {
  fonts ??= loadFonts(readFile);
  // A failure (a file not read) is not kept: the next attempt loads them again.
  fonts.catch(() => (fonts = null));
  return buildScript(text, await fonts, toJpeg);
}
