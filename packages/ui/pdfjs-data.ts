import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * For the vite.config.ts of the apps that show PDFs: the data files of pdf.js, as "folder/name" → place on the disk.
 * CMaps (Asian fonts), the standard fonts (PDFs that do not embed Times, Helvetica…), the wasm decoders and the ICC profiles.
 * The Liberation Sans inside pdf.js is an old version under the GPL: the one in `fonts/liberation-sans` (OFL, same widths) takes its place.
 */
export function pdfjsData(configUrl: string): Map<string, string> {
  const root = dirname(createRequire(configUrl).resolve("pdfjs-dist/package.json"));
  const out = new Map<string, string>();
  for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"])
    for (const name of readdirSync(join(root, dir))) if (!/liberation/i.test(name)) out.set(`${dir}/${name}`, join(root, dir, name));
  const ours = fileURLToPath(new URL("fonts/liberation-sans/", import.meta.url));
  for (const name of readdirSync(ours)) out.set(`standard_fonts/${name === "LICENSE" ? "LICENSE_LIBERATION" : name}`, join(ours, name));
  return out;
}
