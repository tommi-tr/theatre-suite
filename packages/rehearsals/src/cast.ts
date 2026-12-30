import type { Board, Character, Person, Reply, Scene } from "./types";

export type BoardState = Reply | "none";

export const answerOf = (p: Person, dateId: string): BoardState => p.answers[dateId]?.state ?? "none";

/** Everyone who plays a character. When two people share it, one of them is enough for a rehearsal. */
export const playersOf = (people: readonly Person[], characterId: string): Person[] => people.filter((p) => p.roles.includes(characterId));

/** Names that can be told apart: first names, the full name when two people share a first name. */
export function shortNames(people: readonly Pick<Person, "id" | "name">[]): Map<string, string> {
  // People are often called by their characters: "Il Cavaliere" and "Mirandolina, Conte" stay whole.
  const first = (n: string) => (/,|^(il|lo|la|i|gli|le|un|una|don|donna|the|a|an|mr|mrs|ms|dr|sir|lady|lord)\s/i.test(n.trim()) ? n.trim() : (n.trim().split(/\s+/)[0] ?? n));
  const count = new Map<string, number>();
  for (const p of people) {
    const k = first(p.name).toLowerCase();
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return new Map(people.map((p) => [p.id, (count.get(first(p.name).toLowerCase()) ?? 0) > 1 ? p.name.trim() : first(p.name)]));
}

export interface SceneFit {
  /** `full` = everyone needed said yes; `maybe` = complete only if the maybes come; `no` = it cannot be done. */
  state: "full" | "maybe" | "no";
  /** People needed who said "maybe". */
  maybe: string[];
  /** People needed who said no, with nobody else playing the same character. */
  absent: string[];
  /** People needed who have not answered yet. */
  silent: string[];
  /** Characters needed that nobody plays yet. */
  uncast: string[];
  /** The scene has no characters at all: there is nobody to call. */
  empty: boolean;
}

const pushNew = (list: string[], id: string) => {
  if (!list.includes(id)) list.push(id);
};

/** Can the scene be rehearsed on the date? */
export function fitOn(scene: Scene, dateId: string, people: readonly Person[]): SceneFit {
  const fit: SceneFit = { state: "full", maybe: [], absent: [], silent: [], uncast: [], empty: scene.needed.length + scene.welcome.length === 0 };
  for (const cid of scene.needed) {
    const players = playersOf(people, cid);
    if (!players.length) {
      pushNew(fit.uncast, cid);
      continue;
    }
    const by = (s: BoardState) => players.filter((p) => answerOf(p, dateId) === s);
    if (by("yes").length) continue;
    const maybe = by("maybe");
    const silent = by("none");
    if (maybe.length) maybe.forEach((p) => pushNew(fit.maybe, p.id));
    else if (silent.length) silent.forEach((p) => pushNew(fit.silent, p.id));
    else players.forEach((p) => pushNew(fit.absent, p.id));
  }
  if (fit.empty || fit.absent.length || fit.silent.length || fit.uncast.length) fit.state = "no";
  else if (fit.maybe.length) fit.state = "maybe";
  return fit;
}

export interface Call {
  needed: string[];
  welcome: string[];
}

/**
 * Who is called for some scenes on a date. When a character is shared, whoever said yes comes; if
 * nobody did, whoever said maybe; if nobody did either, everyone who plays it.
 */
export function calledFor(scenes: readonly Scene[], dateId: string, people: readonly Person[]): Call {
  const call: Call = { needed: [], welcome: [] };
  const pick = (cid: string): Person[] => {
    const players = playersOf(people, cid);
    for (const s of ["yes", "maybe"] as const) {
      const some = players.filter((p) => answerOf(p, dateId) === s);
      if (some.length) return some;
    }
    return players;
  };
  for (const s of scenes) for (const cid of s.needed) pick(cid).forEach((p) => pushNew(call.needed, p.id));
  for (const s of scenes) for (const cid of s.welcome) pick(cid).forEach((p) => !call.needed.includes(p.id) && pushNew(call.welcome, p.id));
  const inOrder = (ids: string[]) => people.filter((p) => ids.includes(p.id)).map((p) => p.id);
  return { needed: inOrder(call.needed), welcome: inOrder(call.welcome) };
}

export interface Totals {
  yes: number;
  maybe: number;
  no: number;
  none: number;
}

export function totalsFor(people: readonly Person[], dateId: string): Totals {
  const t: Totals = { yes: 0, maybe: 0, no: 0, none: 0 };
  for (const p of people) t[answerOf(p, dateId)] += 1;
  return t;
}

/** Who still has to answer for at least one of the dates to come. */
export function missingPeople(board: Pick<Board, "dates" | "people">, today: string): Array<{ person: Person; dates: number }> {
  const asked = board.dates.filter((d) => d.day >= today && d.status !== "cancelled");
  return board.people
    .map((person) => ({ person, dates: asked.filter((d) => answerOf(person, d.id) === "none").length }))
    .filter((m) => m.dates > 0);
}

/** Removes a character everywhere. */
export function dropCharacter<T extends { characters: Character[]; scenes: Scene[] }>(x: T, id: string): T {
  return {
    ...x,
    characters: x.characters.filter((c) => c.id !== id),
    scenes: x.scenes.map((s) => ({ ...s, needed: s.needed.filter((c) => c !== id), welcome: s.welcome.filter((c) => c !== id) })),
  };
}

/** Click on a cell of the table: not in the scene → needed → welcome → not in the scene. */
export function cycleRole(scene: Scene, characterId: string): Scene {
  if (scene.needed.includes(characterId)) return { ...scene, needed: scene.needed.filter((c) => c !== characterId), welcome: [...scene.welcome, characterId] };
  if (scene.welcome.includes(characterId)) return { ...scene, welcome: scene.welcome.filter((c) => c !== characterId) };
  return { ...scene, needed: [...scene.needed, characterId] };
}
