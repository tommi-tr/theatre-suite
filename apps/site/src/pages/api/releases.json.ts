import type { APIRoute } from "astro";
import { siteReleases } from "../../server/site-releases";

/** The versions of every app, for the launcher (contract in docs/suite/12_giro_dicembre_piano.md). */
export const prerender = false;
export const GET: APIRoute = ({ url }) => siteReleases.index(url.origin);
