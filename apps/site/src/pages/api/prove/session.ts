import { route } from "../../../server/api";
import { deleteSession, readSession, saveSession } from "../../../server/rehearsals";

export const prerender = false;
export const GET = route(readSession);
export const PUT = route(saveSession);
export const DELETE = route(deleteSession);
