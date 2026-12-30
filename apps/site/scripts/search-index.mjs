// Builds the search index (Pagefind) from a copy of the built pages. The pages are written without
// spaces between one element and the next, and the search would read "Cue" + "La regia" as "CueLa":
// in the copy a space is put there. The published pages stay as they are.
//   node scripts/search-index.mjs
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("../.vercel/output/static/", import.meta.url));
const copy = await mkdtemp(join(tmpdir(), "search-"));
await cp(site, copy, { recursive: true });
for (const name of await readdir(copy, { recursive: true })) {
  if (!name.endsWith(".html")) continue;
  const path = join(copy, name);
  const html = await readFile(path, "utf8");
  await writeFile(path, html.replace(/(<\/[a-z][a-z0-9]*>|<br\s*\/?>)(?=<[a-z])/g, "$1 "));
}
execFileSync("pagefind", ["--site", copy, "--output-path", join(site, "pagefind")], { stdio: "inherit" });
await rm(copy, { recursive: true, force: true });
