import { route } from "../../../server/api";
import { newLink } from "../../../server/rehearsals";

export const prerender = false;
export const POST = route(newLink);
