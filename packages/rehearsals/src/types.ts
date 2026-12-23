/**
 * Coordination of the rehearsals, as the website does it (docs/site/14_sito.md).
 *
 * The logic comes from Cantinella (apps/cantinella/src/model) and was adapted: here the actors
 * answer by themselves, choose their own characters, and there are two languages. The two systems
 * are independent on purpose: no shared files, no import or export between them.
 */

export type Lang = "it" | "en";

/** What a person answered for a date. A missing answer is simply not there. */
export type Reply = "yes" | "maybe" | "no";

export interface Answer {
  state: Reply;
  /** Free words next to the answer ("I leave at 22"). */
  note: string;
}

/** `open` = proposed; `confirmed` and `cancelled` are decided by the organiser. */
export type DateStatus = "open" | "confirmed" | "cancelled";

export interface RehearsalDate {
  id: string;
  /** Local day, `YYYY-MM-DD`. */
  day: string;
  /** Start time, `HH:MM`. */
  time: string;
  /** Length in minutes. */
  minutes: number;
  place: string;
  note: string;
  status: DateStatus;
}

export interface Character {
  id: string;
  name: string;
  /** Id in the Bardo script it was read from ("" if typed by hand): a second reading updates it. */
  bardoId: string;
}

export interface Scene {
  id: string;
  name: string;
  /** Act or group, free text ("Atto I"). */
  act: string;
  /** Characters without whom the scene cannot be rehearsed. */
  needed: string[];
  /** Characters who are welcome but not needed. */
  welcome: string[];
  /** Rehearsal time it needs, in minutes. */
  minutes: number;
  /** How many times it should be rehearsed. */
  times: number;
  bardoId: string;
}

/** A scene put on a date. `locked` = fixed by the organiser: a new proposal keeps it. */
export interface PlanItem {
  dateId: string;
  sceneId: string;
  locked: boolean;
}

export interface Person {
  id: string;
  name: string;
  /** Characters this person plays. */
  roles: string[];
  /** Answers by date id. */
  answers: Record<string, Answer>;
}

/** Everything the plan needs to know. */
export interface Board {
  dates: RehearsalDate[];
  characters: Character[];
  scenes: Scene[];
  plan: PlanItem[];
  /** The proposal may use people who answered "maybe". */
  allowMaybe: boolean;
  people: Person[];
}
