import type { APIContext, APIRoute } from "astro";
import { siteStore } from "./store";
import type { Context } from "./rehearsals";

/** What the server functions need, taken from the request. */
export function contextOf(c: APIContext): Context {
  let ip = "";
  try {
    ip = c.clientAddress;
  } catch {
    // Not available on every server: the limits are then shared.
  }
  return { store: siteStore(process.env, import.meta.env.DEV), ip };
}

export const route =
  (run: (request: Request, ctx: Context) => Promise<Response>): APIRoute =>
  (c) =>
    run(c.request, contextOf(c));
