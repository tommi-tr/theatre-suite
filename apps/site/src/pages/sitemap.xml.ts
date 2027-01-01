import type { APIRoute } from "astro";
import { HIDDEN, LIGHTS_PATH, SITE_URL } from "../config";
import { APPS } from "../lib/apps";
import { lp } from "../i18n";
import { GUIDES, chapterPath, guidePath, pagesOf } from "../guide";

/** The pages for the search engines, in both languages. Empty while the site is hidden. */
const PAGES = ["/", "/scarica/", "/domande/", "/guide/", "/prove/", "/novita/", "/privacy/", ...APPS.map((app) => `/app/${app.slug}/`), LIGHTS_PATH];
/** Only in Italian for now. */
const ITALIAN = GUIDES.flatMap((g) => [guidePath(g.app), ...pagesOf(g).map((c) => chapterPath(g.app, c.slug))]);

export const GET: APIRoute = () => {
  const url = (path: string) => new URL(path, SITE_URL).href;
  const link = (lang: string, path: string) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${url(path)}"/>`;
  const entries = (HIDDEN ? [] : PAGES).flatMap((path) =>
    [path, lp("en", path)].map(
      (loc) => `<url><loc>${url(loc)}</loc>${link("it", path)}${link("en", lp("en", path))}${link("x-default", path)}</url>`,
    ),
  );
  entries.push(...(HIDDEN ? [] : ITALIAN).map((path) => `<url><loc>${url(path)}</loc></url>`));
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
