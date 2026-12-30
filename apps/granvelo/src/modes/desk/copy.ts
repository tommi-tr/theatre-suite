import type { TFunc } from "@theatre-suite/core";
import { create } from "zustand";
import { byNumber, copyTargets } from "../../model/desk";
import type { Id } from "../../model/types";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";

/**
 * Copying in the Banco: a whole light (its name was clicked) on an equal one, or only some of its faders (the labels under
 * them were clicked) on any light that has them. "Copy" starts it, a click on each light copies there, Esc or "Done" ends.
 */
interface CopyStore {
  /** The faders chosen, all of one light. */
  picked: { id: Id; indexes: number[] } | null;
  /** Copying now: from which light, which faders (null = all of it), where it was already copied. */
  run: { from: Id; indexes: number[] | null; done: Id[] } | null;
}

export const useCopy = create<CopyStore>(() => ({ picked: null, run: null }));

export function pickFader(id: Id, index: number, add: boolean) {
  const now = useCopy.getState().picked;
  const same = now?.id === id ? now.indexes : [];
  const has = same.includes(index);
  const indexes = add ? (has ? same.filter((i) => i !== index) : [...same, index]) : has && same.length === 1 ? [] : [index];
  useCopy.setState({ picked: indexes.length ? { id, indexes: indexes.sort((a, b) => a - b) } : null });
}

/** What "Copy" would copy: the chosen faders, or the one selected light. */
export function copySource(selection: readonly Id[], picked: CopyStore["picked"]): { from: Id; indexes: number[] | null } | null {
  if (picked) return { from: picked.id, indexes: picked.indexes };
  return selection.length === 1 ? { from: selection[0], indexes: null } : null;
}

export function startCopy(t: TFunc) {
  const doc = useDoc.getState().doc;
  const src = copySource(useUi.getState().selection, useCopy.getState().picked);
  if (!doc || !src) return;
  if (!copyTargets(doc, src.from, src.indexes).size)
    return useUi.getState().showToast(src.indexes ? t("No other light has these faders.") : t("There is no other light equal to this one: choose single faders, or use the colours on the right."));
  useCopy.setState({ run: { ...src, done: [] } });
}

export function copyOn(t: TFunc, to: Id) {
  const run = useCopy.getState().run;
  if (!run) return;
  const r = useDesk.getState().copyTo(run.from, run.indexes, to);
  if (r === "no") return;
  useCopy.setState({ run: { ...run, done: [...run.done.filter((x) => x !== to), to] } });
  if (r === "missed") {
    const f = byNumber(useDoc.getState().doc?.fixtures ?? []).find((x) => x.id === to);
    useUi.getState().showToast(t("Light {n} does not reach that point: it is as near as it can get.", { n: f?.number ?? "" }), "error");
  }
}

/** Ends the copy, or forgets the chosen faders. False when there was nothing to end (Esc goes on to something else). */
export function endCopy(): boolean {
  const { run, picked } = useCopy.getState();
  if (!run && !picked) return false;
  useCopy.setState({ run: null, picked: null });
  return true;
}
