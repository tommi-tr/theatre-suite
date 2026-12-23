import { rowsOf, type LineCue, type ScriptLine } from "../bardo/lines";
import { makeAnchor, words, wordSimilarity, type PageText } from "./anchor";
import { addGo, dropAction, type Action, type Go, type GoAnchor, type ItemRef } from "./gos";
import type { Library } from "./sources";

/**
 * The lights and sounds marked in a Bardo script, as proposals of GOs: each at the point where it is named, with the
 * memory, the track or the step of Video of the same name when the library has one (else an empty GO that says what is wanted).
 */
export interface GoProposal {
  key: string;
  dept: LineCue["dept"];
  /** "Temporale" */
  name: string;
  anchor: GoAnchor;
  /** The memory, the track or the step with that name. */
  match: { ref: ItemRef; name: string; auto: boolean } | null;
  /** A GO that already does it is there (its number is given by the caller's list). */
  goId: string | null;
}

const alike = (a: string, b: string): number => {
  // "Temporale.wav", "03 - Temporale": the name without the extension and the numbers around it.
  const clean = (s: string) => words(s.replace(/\.\w{2,4}$/, "")).filter((w) => !/^\d+$/.test(w));
  const [x, y] = [clean(a), clean(b)];
  return x.length && y.length ? wordSimilarity(x, y) : 0;
};

function bestMatch(cue: LineCue, library: Library): GoProposal["match"] {
  const list = cue.dept === "light" ? library.lights : cue.dept === "audio" ? library.audio : library.videos.map((v) => ({ ...v, startsByItself: false }));
  let best: GoProposal["match"] = null;
  let score = 0.74;
  for (const i of list) {
    const s = alike(cue.name, i.name);
    if (s > score) [best, score] = [{ ref: i.key, name: i.name, auto: i.startsByItself }, s];
  }
  return best;
}

/** How near (share of the page) a GO must be to a mention to be the GO of that mention. */
const NEAR = 0.05;

export function goProposals(lines: readonly ScriptLine[], pages: readonly PageText[], gos: readonly Go[], library: Library): GoProposal[] {
  const byPage = new Map(pages.map((p) => [p.page, p]));
  const out: GoProposal[] = [];
  lines.forEach((line, n) => {
    const rows = line.cues?.length ? rowsOf(line, byPage) : [];
    let from = 0;
    line.cues?.forEach((cue, i) => {
      // The row where the marked words begin; two mentions are found one after the other.
      const first = words(cue.text)[0];
      const at = rows.findIndex((r, k) => k >= from && r.words.includes(first));
      if (at >= 0) from = at;
      const row = rows[at >= 0 ? at : from];
      const page = row?.page ?? line.page;
      const text = byPage.get(page) ?? { page, items: [] };
      const anchor = makeAnchor(text, { y: row?.y ?? line.y }, { prev: byPage.get(page - 1), next: byPage.get(page + 1) });
      const match = bestMatch(cue, library);
      const there = gos.find((g) => g.anchor.page === page && Math.abs(g.anchor.y - anchor.y) < NEAR && does(g, cue, match));
      out.push({ key: `${n}:${i}`, dept: cue.dept, name: cue.name, anchor, match, goId: there?.id ?? null });
    });
  });
  return out;
}

/** The GO plays the proposed item; without one, it has something of that kind or says its name. */
function does(g: Go, cue: LineCue, match: GoProposal["match"]): boolean {
  if (match) return g.actions.some((a) => (a.kind === "light" || a.kind === "audio" || a.kind === "video") && a.ref.sourceId === match.ref.sourceId && a.ref.itemId === match.ref.itemId);
  return g.actions.some((a) => a.kind === cue.dept) || (g.label ?? "").includes(cue.name) || (g.note ?? "").includes(cue.name);
}

/** The GOs with the chosen proposals added; proposals on the same row of the script are one GO. `wanted`: "Luce: Sera". */
export function withProposals(gos: readonly Go[], chosen: readonly GoProposal[], wanted: (p: GoProposal) => string, makeId: () => string): Go[] {
  let next = [...gos];
  const at = new Map<string, string>();
  for (const p of chosen) {
    const place = `${p.anchor.page}:${p.anchor.y.toFixed(3)}`;
    if (p.match) {
      const action = { id: makeId(), kind: p.dept, ref: { ...p.match.ref } } as Action;
      const r = dropAction(next, p.anchor, action, { makeId, auto: p.match.auto });
      next = r.gos;
      at.set(place, r.goId);
      continue;
    }
    let goId = at.get(place);
    if (!goId) {
      const r = addGo(next, p.anchor, makeId);
      next = r.gos;
      goId = r.goId;
      at.set(place, goId);
    }
    next = next.map((g) => (g.id === goId ? { ...g, note: [g.note, wanted(p)].filter(Boolean).join(" · ") } : g));
  }
  return next;
}
