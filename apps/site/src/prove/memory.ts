/**
 * What this device remembers: the links used here, so nobody has to look for them again. It stays in
 * the browser (localStorage) and can be removed from the list. If the browser does not allow it, the
 * page works all the same with the link.
 */
export interface Remembered {
  /** Identifies the session (not a secret). */
  sid: string;
  role: "organiser" | "actor";
  token: string;
  title: string;
  /** Name used here by the actor. */
  name: string;
  /** Day the session disappears. */
  expires: string;
  /** `false` on the device that created the session, until the organiser says the link is saved elsewhere. */
  kept?: boolean;
}

const KEY = "theatre-suite.prove";

function all(): Remembered[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.token === "string" && typeof x.sid === "string") : [];
  } catch {
    return [];
  }
}

function write(list: Remembered[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private window or full storage: nothing to do, the link still works.
  }
}

/** Sessions still alive, the latest used first. */
export function remembered(today: string): Remembered[] {
  const list = all();
  const alive = list.filter((r) => !r.expires || r.expires >= today);
  if (alive.length !== list.length) write(alive);
  return alive;
}

export const sidOf = (token: string): string => token.slice(1, 13);

export const recall = (sid: string, role: Remembered["role"]): Remembered | undefined => all().find((r) => r.sid === sid && r.role === role);

export function remember(r: Remembered): void {
  if (r.token.startsWith("demo")) return;
  const old = recall(r.sid, r.role);
  write([{ ...old, ...r }, ...all().filter((x) => x.sid !== r.sid || x.role !== r.role)]);
}

export function forget(sid: string, role: Remembered["role"]): void {
  write(all().filter((x) => x.sid !== sid || x.role !== role));
}
