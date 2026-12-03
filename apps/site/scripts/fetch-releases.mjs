// Reads the public releases of the repository and saves them in src/data/releases.json.
// Runs before every build. If GitHub cannot be reached, the saved list is kept and the
// build goes on: the site must never fail because of a network hiccup.
import { writeFile } from "node:fs/promises";

const REPO = "tommi-tr/theatre-suite";
const OUT = new URL("../src/data/releases.json", import.meta.url);

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "theatre-suite-site",
  "X-GitHub-Api-Version": "2022-11-28",
};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

/** Tags look like `launcher-v0.4.5` or `diaframma-v0.3.2` (one tag per app and version). */
const TAG = /^([a-z]+)-v(\d+\.\d+\.\d+)$/;

try {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`, {
      headers,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`GitHub ha risposto ${res.status}`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) break;
  }

  const releases = all
    .filter((r) => !r.draft && !r.prerelease && TAG.test(r.tag_name))
    .map((r) => {
      const [, app, version] = r.tag_name.match(TAG);
      return {
        tag: r.tag_name,
        app,
        version,
        publishedAt: r.published_at,
        url: r.html_url,
        assets: r.assets.map((a) => ({
          name: a.name,
          size: a.size,
          url: a.browser_download_url,
          sha256: typeof a.digest === "string" && a.digest.startsWith("sha256:") ? a.digest.slice(7) : undefined,
        })),
      };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  if (releases.length === 0) throw new Error("nessun rilascio trovato");

  await writeFile(OUT, JSON.stringify({ repo: REPO, fetchedAt: new Date().toISOString(), releases }, null, 2) + "\n");
  console.log(`[releases] ${releases.length} rilasci letti da GitHub`);
} catch (error) {
  console.warn(`[releases] uso l'elenco salvato (${error.message})`);
}
