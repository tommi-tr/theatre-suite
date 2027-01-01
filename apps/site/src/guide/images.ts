import { readFileSync } from "node:fs";

/** Width and height of a WebP file (lossy, lossless or extended), read from its first bytes while the site is built. */
export function imageSize(path: string): { width: number; height: number } {
  const b = readFileSync(path);
  const kind = b.toString("latin1", 12, 16);
  if (kind === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  if (kind === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  throw new Error(`Not a WebP picture: ${path}`);
}
