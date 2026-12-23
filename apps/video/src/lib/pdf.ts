/**
 * pdf.js, only to draw the pages of a presentation exported as PDF: fully offline. The worker is bundled with the app
 * (Vite `?url`); CMaps, standard fonts, wasm decoders and ICC profiles are served by the app (vite.config.ts).
 */
import { AnnotationMode, getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

const dataUrl = (dir: string) => new URL(`${import.meta.env.BASE_URL}pdfjs/${dir}/`, location.href).href;

/** Errors: `pdf-password`, `pdf-damaged`. */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const task = getDocument({ data: bytes.slice(), cMapUrl: dataUrl("cmaps"), cMapPacked: true, standardFontDataUrl: dataUrl("standard_fonts"), wasmUrl: dataUrl("wasm"), iccUrl: dataUrl("iccs"), useSystemFonts: false, enableXfa: false });
  try {
    return await task.promise;
  } catch (e) {
    throw new Error((e as { name?: string })?.name === "PasswordException" ? "pdf-password" : `pdf-damaged: ${(e as Error)?.message ?? e}`);
  }
}

export const closePdf = (doc: PDFDocumentProxy) => void doc.loadingTask.destroy().catch(() => {});

/** One page as a canvas `width` pixels wide. */
export async function drawPage(doc: PDFDocumentProxy, n: number, width: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  await page.render({ canvas, canvasContext: ctx, viewport, annotationMode: AnnotationMode.ENABLE, background: "#ffffff" }).promise;
  page.cleanup();
  return canvas;
}

/** The first line of a page, as its title. */
export async function pageTitle(doc: PDFDocumentProxy, n: number): Promise<string> {
  const page = await doc.getPage(n);
  const text = await page.getTextContent();
  let line = "";
  for (const i of text.items) {
    if (!("str" in i)) continue;
    line += i.str;
    if (i.hasEOL && line.trim()) break;
  }
  return line.replace(/\s+/g, " ").trim().slice(0, 80);
}
