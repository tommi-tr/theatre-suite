import type { APIRoute } from "astro";
import { HIDDEN } from "../config";

export const GET: APIRoute = () =>
  new Response(HIDDEN ? "User-agent: *\nDisallow: /\n" : "User-agent: *\nAllow: /\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
