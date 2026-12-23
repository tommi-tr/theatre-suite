/** From a presentation to steps, and back in step with it when it changes. */
import { newStep } from "./defaults";
import type { SlideInfo } from "./native";
import type { ImageRef, Step } from "./types";

export interface FreshSlide extends Pick<SlideInfo, "id" | "number" | "title" | "notes" | "hidden" | "advanceAfter"> {
  image: ImageRef;
  thumb: string;
}

const autoName = (s: { number: number; title: string }, slideWord: string) => s.title || `${slideWord} ${s.number}`;

const refOf = (s: FreshSlide): Step["slide"] => ({ id: s.id, number: s.number, title: s.title, notes: s.notes, hidden: s.hidden });

export function slideStep(s: FreshSlide, slideWord: string): Step {
  return newStep("image", autoName(s, slideWord), {
    image: s.image,
    thumb: s.thumb,
    notes: s.notes,
    skip: s.hidden,
    follow: s.advanceAfter === null ? null : { when: "after", seconds: s.advanceAfter },
    slide: refOf(s),
  });
}

/**
 * Which slide every picture belongs to: a renderer may leave the hidden slides out. `null` = the two do not match,
 * the pictures go by their order.
 */
export function matchPages<T extends { hidden: boolean }>(slides: T[], pages: number): T[] | null {
  if (slides.length === pages) return slides;
  const visible = slides.filter((s) => !s.hidden);
  return visible.length === pages ? visible : null;
}

export interface SlideUpdate {
  steps: Step[];
  added: number;
  removed: number;
  changed: number;
}

/**
 * The steps of a group after its presentation changed. Slides are found again by their id, wherever they moved; what
 * was set on a slide (look, transition, a name or notes written by hand…) stays. Steps that are not slides keep their
 * place after the slide they followed.
 */
export function updateSlides(old: Step[], fresh: FreshSlide[], slideWord: string): SlideUpdate {
  const head: Step[] = [];
  const after = new Map<number, Step[]>();
  const byId = new Map<number, Step>();
  let tail = head;
  const kept = new Set(fresh.map((f) => f.id));
  let removed = 0;
  for (const s of old) {
    if (!s.slide || byId.has(s.slide.id)) tail.push(s);
    else if (!kept.has(s.slide.id)) removed++;
    else {
      byId.set(s.slide.id, s);
      tail = [];
      after.set(s.slide.id, tail);
    }
  }
  let added = 0;
  let changed = 0;
  const steps = [...head];
  for (const f of fresh) {
    const s = byId.get(f.id);
    if (!s?.slide) {
      added++;
      steps.push(slideStep(f, slideWord));
      continue;
    }
    if (s.image?.part !== f.image.part) changed++;
    steps.push({
      ...s,
      name: s.name === autoName(s.slide, slideWord) ? autoName(f, slideWord) : s.name,
      notes: s.notes === s.slide.notes ? f.notes : s.notes,
      skip: s.slide.hidden === f.hidden ? s.skip : f.hidden,
      image: f.image,
      thumb: f.thumb,
      slide: refOf(f),
    });
    steps.push(...(after.get(f.id) ?? []));
  }
  return { steps, added, removed, changed };
}
