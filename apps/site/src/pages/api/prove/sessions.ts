import { route } from "../../../server/api";
import { createSession } from "../../../server/rehearsals";

export const prerender = false;
export const POST = route(createSession);
