import type { APIRoute } from "astro";
import { siteReleases } from "../../../../server/site-releases";

/** Sends to the short-lived address of a file of a release. */
export const prerender = false;
export const GET: APIRoute = ({ params }) => siteReleases.download(params.tag ?? "", params.file ?? "");
