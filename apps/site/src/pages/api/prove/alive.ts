import { route } from "../../../server/api";
import { keepAlive } from "../../../server/rehearsals";

export const prerender = false;
export const GET = route(keepAlive);
