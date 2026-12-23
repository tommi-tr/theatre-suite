// Reads the releases of the repository and saves them in src/data/releases.json.
// Runs before every build. If GitHub cannot be reached, the saved list is kept and the
// build goes on: the site must never fail because of a network hiccup.
// With a private repository it needs GITHUB_RELEASES_TOKEN (the same one the site uses online).
import { writeFile } from "node:fs/promises";

const REPO = "tommi-tr/theatre-suite";
const OUT = new URL("../src/data/releases.json", import.meta.url);

/** Tags look like `launcher-v0.4.5` or `diaframma-v0.3.2` (one tag per app and version). */
const TAG = /^([a-z]+)-v(\d+\.\d+\.\d+)$/;

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "theatre-suite-site",
  "X-GitHub-Api-Version": "2022-11-28",
};
let token = process.env.GITHUB_RELEASES_TOKEN?.trim() || process.env.GITHUB_TOKEN;

async function get(url) {
  const res = await fetch(url, { headers: token ? { ...headers, Authorization: `Bearer ${token}` } : headers, signal: AbortSignal.timeout(20000) });
  if (res.status === 401 && token) {
    console.warn("[releases] GitHub rifiuta il token (scaduto?): provo senza");
    token = undefined;
    return get(url);
  }
  if (!res.ok) throw new Error(`GitHub ha risposto ${res.status}`);
  return res.json();
}

try {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await get(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }

  // No GitHub address is saved: the files are reached through /api/download/ of the site, which
  // keeps working if the repository becomes private.
  const releases = all
    .filter((r) => !r.draft && !r.prerelease && TAG.test(r.tag_name))
    .map((r) => {
      const [, app, version] = r.tag_name.match(TAG);
      return {
        tag: r.tag_name,
        app,
        version,
        publishedAt: r.published_at,
        ...(r.body ? { notes: r.body } : {}),
        assets: r.assets.map((a) => ({
          name: a.name,
          size: a.size,
          sha256: typeof a.digest === "string" && a.digest.startsWith("sha256:") ? a.digest.slice(7) : undefined,
        })),
      };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  if (releases.length === 0) throw new Error("nessun rilascio trovato");

  await writeFile(OUT, JSON.stringify({ fetchedAt: new Date().toISOString(), releases }, null, 2) + "\n");
  console.log(`[releases] ${releases.length} rilasci letti da GitHub`);
} catch (error) {
  console.warn(`[releases] uso l'elenco salvato (${error.message})`);
}
