import { open } from "@tauri-apps/plugin-dialog";
import type { EditorView } from "prosemirror-view";
import { insertAuto } from "../editor/commands";
import type { ImageConfig } from "../model/types";
import { api, isTauri } from "./api";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml" };

/** Largest side kept in the file: bigger pictures are reduced (the .bardo file stays light). */
const MAX_SIDE = 2000;

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(s)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

/** Reads a picture and makes it a reasonable size. */
export async function imageFromBytes(bytes: Uint8Array, ext: string): Promise<{ src: string; w: number; h: number }> {
  const mime = MIME[ext.toLowerCase()] ?? "image/png";
  let src = bytesToDataUrl(bytes, mime);
  const img = await loadImage(src);
  let w = img.naturalWidth || 400;
  let h = img.naturalHeight || 300;
  if (mime !== "image/svg+xml" && Math.max(w, h) > MAX_SIDE) {
    const k = MAX_SIDE / Math.max(w, h);
    w = Math.round(w * k);
    h = Math.round(h * k);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      src = canvas.toDataURL(mime === "image/png" ? "image/png" : "image/jpeg", 0.9);
    }
  }
  return { src, w, h };
}

/** Asks for a picture on the computer. */
async function chooseFile(title: string): Promise<{ bytes: Uint8Array; ext: string } | null> {
  if (isTauri) {
    const chosen = await open({ multiple: false, directory: false, title, filters: [{ name: "Image", extensions: Object.keys(MIME) }] });
    if (typeof chosen !== "string") return null;
    return { bytes: await api.readBytes(chosen), ext: chosen.split(".").pop() ?? "png" };
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      resolve({ bytes: new Uint8Array(await f.arrayBuffer()), ext: f.name.split(".").pop() ?? "png" });
    };
    input.click();
  });
}

export function imageConfig(img: { src: string; w: number; h: number }): ImageConfig {
  return { src: img.src, w: img.w, h: img.h, width: 60, align: "center", caption: "", what: [] };
}

/** Insert → Image: chooses a picture and places it after the current line. */
export async function insertImage(view: EditorView, title: string): Promise<boolean> {
  const file = await chooseFile(title);
  if (!file) return false;
  const img = await imageFromBytes(file.bytes, file.ext);
  insertAuto(view, "image", imageConfig(img));
  return true;
}
