import { sortDates } from "./dates";
import { fitOn, type SceneFit } from "./cast";
import type { Board, PlanItem, RehearsalDate, Scene } from "./types";

/* The rehearsal plan: deterministic (same data, same plan) and explained. */

const used = (scenes: Map<string, Scene>, items: readonly PlanItem[]) => items.reduce((n, i) => n + (scenes.get(i.sceneId)?.minutes ?? 0), 0);

/** The scenes of a date, in the order of the show. */
export function itemsOn(board: Pick<Board, "plan" | "scenes">, dateId: string): PlanItem[] {
  const order = new Map(board.scenes.map((s, i) => [s.id, i]));
  return board.plan.filter((p) => p.dateId === dateId).sort((a, b) => (order.get(a.sceneId) ?? 0) - (order.get(b.sceneId) ?? 0));
}

/** Minutes taken by the scenes of a date. */
export const minutesUsed = (board: Pick<Board, "plan" | "scenes">, dateId: string): number => used(new Map(board.scenes.map((s) => [s.id, s])), itemsOn(board, dateId));

/** Dates that can still receive scenes: to come and not cancelled. */
export const planDates = (board: Pick<Board, "dates">, today: string): RehearsalDate[] => sortDates(board.dates).filter((d) => d.day >= today && d.status !== "cancelled");

/**
 * Proposes the plan. Past dates, confirmed dates and locked scenes stay as they are. The other
 * dates are filled again, in order: at each step comes the scene that is furthest behind its
 * wanted number of rehearsals, among those with a complete cast that fit in the time left. Ties go
 * to the scene with fewer possible dates left, then to the order of the list. If maybes are
 * allowed they are used only afterwards, for what could not be placed with sure answers.
 */
export function proposePlan(board: Board, today: string): PlanItem[] {
  const scenes = new Map(board.scenes.map((s) => [s.id, s]));
  const free = planDates(board, today);
  const status = new Map(board.dates.map((d) => [d.id, d]));
  const out = board.plan.filter((p) => {
    const d = status.get(p.dateId);
    return !!d && d.status !== "cancelled" && (d.day < today || d.status === "confirmed" || p.locked);
  });
  const count = new Map<string, number>();
  for (const p of out) count.set(p.sceneId, (count.get(p.sceneId) ?? 0) + 1);

  for (const level of board.allowMaybe ? (["full", "maybe"] as const) : (["full"] as const)) {
    const ok = new Map<string, boolean>();
    for (const d of free)
      for (const s of board.scenes) {
        const state = fitOn(s, d.id, board.people).state;
        ok.set(`${s.id}|${d.id}`, state === "full" || (level === "maybe" && state === "maybe"));
      }
    free.forEach((d, di) => {
      for (;;) {
        const here = out.filter((p) => p.dateId === d.id);
        const taken = used(scenes, here);
        const on = new Set(here.map((p) => p.sceneId));
        let best: { s: Scene; need: number; left: number } | null = null;
        for (const s of board.scenes) {
          if (on.has(s.id) || !ok.get(`${s.id}|${d.id}`) || taken + s.minutes > d.minutes) continue;
          const need = s.times - (count.get(s.id) ?? 0);
          if (need <= 0) continue;
          const left = free.slice(di + 1).filter((x) => ok.get(`${s.id}|${x.id}`)).length;
          if (!best || need > best.need || (need === best.need && left < best.left)) best = { s, need, left };
        }
        if (!best) break;
        out.push({ dateId: d.id, sceneId: best.s.id, locked: false });
        count.set(best.s.id, (count.get(best.s.id) ?? 0) + 1);
      }
    });
  }
  return out;
}

export interface PlacedReason {
  fit: SceneFit;
  /** The only date to come on which the cast can be complete. */
  onlyDate: boolean;
}

/** Why a scene is on that date, in the words of the data. */
export function reasonFor(board: Board, item: PlanItem, today: string): PlacedReason | null {
  const scene = board.scenes.find((s) => s.id === item.sceneId);
  if (!scene) return null;
  const fit = fitOn(scene, item.dateId, board.people);
  const good = planDates(board, today).filter((d) => fitOn(scene, d.id, board.people).state !== "no");
  return { fit, onlyDate: fit.state !== "no" && good.length === 1 && good[0].id === item.dateId };
}

export interface Progress {
  scene: Scene;
  /** Times it is in the plan (past and to come). */
  placed: number;
}

export function progress(board: Pick<Board, "scenes" | "plan">): Progress[] {
  return board.scenes.map((scene) => ({ scene, placed: board.plan.filter((p) => p.sceneId === scene.id).length }));
}

/* ---------------- What needs attention ---------------- */

export type Problem =
  /** Someone needed on a date cannot come, or has not answered. */
  | { kind: "absent" | "silent"; people: string[]; dateId: string; sceneId: string }
  | { kind: "overtime"; dateId: string; used: number; max: number }
  /** The scene is not in the plan (or not enough times) and this is why. */
  | { kind: "no-dates" | "empty" | "too-long" | "no-room" | "never-together"; sceneId: string; placed: number }
  | { kind: "always-missing" | "never-answered"; sceneId: string; placed: number; people: string[] }
  | { kind: "uncast"; sceneId: string; placed: number; characters: string[] }
  | { kind: "only-maybe"; sceneId: string; placed: number };

export function planProblems(board: Board, today: string): Problem[] {
  const out: Problem[] = [];
  const dates = planDates(board, today);
  const scenes = new Map(board.scenes.map((s) => [s.id, s]));
  for (const d of dates) {
    const items = itemsOn(board, d.id);
    for (const p of items) {
      const s = scenes.get(p.sceneId);
      if (!s) continue;
      const fit = fitOn(s, d.id, board.people);
      if (fit.absent.length) out.push({ kind: "absent", people: fit.absent, dateId: d.id, sceneId: s.id });
      if (fit.silent.length) out.push({ kind: "silent", people: fit.silent, dateId: d.id, sceneId: s.id });
    }
    const minutes = used(scenes, items);
    if (minutes > d.minutes) out.push({ kind: "overtime", dateId: d.id, used: minutes, max: d.minutes });
  }
  for (const { scene, placed } of progress(board)) if (placed < scene.times) out.push(whyNot(board, scene, placed, dates));
  return out;
}

function whyNot(board: Board, scene: Scene, placed: number, dates: RehearsalDate[]): Problem {
  const base = { sceneId: scene.id, placed };
  if (scene.needed.length + scene.welcome.length === 0) return { kind: "empty", ...base };
  const open = dates.filter((d) => !itemsOn(board, d.id).some((p) => p.sceneId === scene.id));
  if (!open.length) return { kind: "no-dates", ...base };
  const fits = open.map((d) => ({ d, fit: fitOn(scene, d.id, board.people) }));
  const uncast = fits[0].fit.uncast;
  if (uncast.length) return { kind: "uncast", ...base, characters: uncast };
  const full = fits.filter((f) => f.fit.state === "full");
  const maybe = fits.filter((f) => f.fit.state === "maybe");
  if (!full.length && maybe.length && !board.allowMaybe) return { kind: "only-maybe", ...base };
  const good = [...full, ...(board.allowMaybe ? maybe : [])];
  if (good.length) return { kind: good.some((f) => scene.minutes <= f.d.minutes) ? "no-room" : "too-long", ...base };
  const missingOn = (f: SceneFit) => [...f.absent, ...f.silent];
  const always = missingOn(fits[0].fit).filter((id) => fits.every((f) => missingOn(f.fit).includes(id)));
  const silent = always.filter((id) => fits.every((f) => f.fit.silent.includes(id)));
  if (silent.length && silent.length === always.length) return { kind: "never-answered", ...base, people: silent };
  return always.length ? { kind: "always-missing", ...base, people: always } : { kind: "never-together", ...base };
}
