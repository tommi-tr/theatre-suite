import { route } from "../../../server/api";
import { cleanUp } from "../../../server/rehearsals";

export const prerender = false;
export const GET = route(cleanUp);
