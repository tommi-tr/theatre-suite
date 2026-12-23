import { route } from "../../../server/api";
import { addPerson, editPerson, removePerson } from "../../../server/rehearsals";

export const prerender = false;
export const POST = route(addPerson);
export const PATCH = route(editPerson);
export const DELETE = route(removePerson);
