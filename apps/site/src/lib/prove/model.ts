/**
 * Online rehearsals: what a session is made of and what travels between browser and server.
 * Shared by both sides. The rules of the plan are in packages/rehearsals.
 */
import { calledFor, sortDates, type Answer, type Character, type Lang, type Person, type PlanItem, type RehearsalDate, type Scene } from "@theatre-suite/rehearsals";

/** What the organiser writes. The people and their answers are separate records. */
export interface SessionDoc {
  lang: Lang;
  title: string;
  organiser: string;
  note: string;
  /** Last day to answer, "" = none. */
  deadline: string;
  /** The actors may see each other's answers. */
  showAnswers: boolean;
  allowMaybe: boolean;
  dates: RehearsalDate[];
  characters: Character[];
  scenes: Scene[];
  plan: PlanItem[];
}

export interface PublishedScene {
  name: string;
  act: string;
  /** Ids of the people called. */
  needed: string[];
  welcome: string[];
}

export interface PublishedDate extends Omit<RehearsalDate, "status"> {
  status: "confirmed" | "cancelled";
  scenes: PublishedScene[];
}

/** The plan as the actors see it: a snapshot, so the organiser can keep working on a draft. */
export interface Published {
  at: string;
  dates: PublishedDate[];
}

export interface OrganiserPerson extends Person {
  /** False = added by the organiser, nobody has opened the link with this name yet. */
  claimed: boolean;
}

export interface OrganiserView {
  role: "organiser";
  rev: number;
  doc: SessionDoc;
  published: Published | null;
  people: OrganiserPerson[];
  /** Token of the actors link. */
  actorsToken: string;
  /** Day the session is deleted by itself. */
  expires: string;
}

export interface ActorDate extends Omit<RehearsalDate, "status"> {
  status: "open" | "confirmed" | "cancelled";
  /** Scenes of a confirmed rehearsal; `mine` = am I called? */
  scenes: Array<{ name: string; act: string; mine: "needed" | "welcome" | "" }>;
}

export interface ActorView {
  role: "actor";
  /** Identifies the session on this device (not a secret). */
  sid: string;
  lang: Lang;
  title: string;
  organiser: string;
  note: string;
  deadline: string;
  dates: ActorDate[];
  /** `taken` = someone else has already chosen it. */
  characters: Array<{ id: string; name: string; taken: boolean }>;
  me: Person | null;
  /** Names the organiser has prepared and nobody has taken yet (only before choosing who you are). */
  names: Array<{ id: string; name: string; roles: string[] }>;
  /** Other people's answers, only if the organiser allows it. */
  others: Array<{ name: string; answers: Record<string, Answer["state"]> }> | null;
  published: string;
  expires: string;
}

export interface PersonPatch {
  name?: string;
  roles?: string[];
  /** `null` clears an answer. Only the dates written here change. */
  answers?: Record<string, Answer | null>;
}

/** Limits, the same on both sides. */
export const LIMITS = {
  title: 100,
  name: 50,
  organiser: 60,
  note: 600,
  place: 80,
  dateNote: 160,
  answerNote: 160,
  characterName: 80,
  sceneName: 120,
  act: 80,
  dates: 150,
  characters: 120,
  scenes: 250,
  plan: 1000,
  people: 80,
  roles: 30,
} as const;

/** Days a session stays after its last date. */
export const KEEP_DAYS = 60;

export const ID = /^[a-z0-9]{6,12}$/;

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b & 31]).join("");
}

export function emptyDoc(lang: Lang): SessionDoc {
  return { lang, title: "", organiser: "", note: "", deadline: "", showAnswers: false, allowMaybe: false, dates: [], characters: [], scenes: [], plan: [] };
}

/** The snapshot the actors receive when the organiser publishes. */
export function snapshot(doc: SessionDoc, people: readonly Person[], at: string): Published {
  const scenes = new Map(doc.scenes.map((s) => [s.id, s]));
  return {
    at,
    dates: sortDates(doc.dates)
      .filter((d): d is RehearsalDate & { status: "confirmed" | "cancelled" } => d.status !== "open")
      .map((d) => ({
        ...d,
        scenes:
          d.status === "cancelled"
            ? []
            : doc.plan
                .filter((p) => p.dateId === d.id)
                .flatMap((p) => {
                  const s = scenes.get(p.sceneId);
                  return s ? [{ name: s.name, act: s.act, ...calledFor([s], d.id, people) }] : [];
                }),
      })),
  };
}

/** Are there decisions the actors have not received yet? Past dates do not count. */
export function hasUnpublished(doc: SessionDoc, people: readonly Person[], published: Published | null, today: string): boolean {
  const known = new Set(people.map((p) => p.id));
  const key = (dates: PublishedDate[]) =>
    JSON.stringify(
      dates
        .filter((d) => d.day >= today)
        .map((d) => [d.id, d.day, d.time, d.minutes, d.place, d.note, d.status, d.scenes.map((s) => [s.name, s.act, s.needed.filter((p) => known.has(p)).sort(), s.welcome.filter((p) => known.has(p)).sort()])]),
    );
  return key(snapshot(doc, people, "").dates) !== key(published?.dates ?? []);
}
