import type { APIRoute } from "astro";
import { contextOf } from "../../../server/api";
import { status } from "../../../server/rehearsals";

export const prerender = false;
export const GET: APIRoute = (c) => status(contextOf(c));
