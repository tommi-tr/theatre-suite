import { writeNumbers } from "@theatre-suite/light-code";
import { controlledLights } from "@theatre-suite/show-files/granvelo/dynamic";
import type { GranveloDoc, Id } from "../../model/types";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";

/** The lights as the code names them: `light(1-4)`; null when there is none. */
export function lightsText(doc: Pick<GranveloDoc, "fixtures">, ids: readonly Id[]): string | null {
  const numbers = doc.fixtures.filter((f) => ids.includes(f.id) && !f.unused).map((f) => f.number);
  return numbers.length ? `light(${writeNumbers(numbers)})` : null;
}

/** The code from the card of a light: a line for it (and for the others selected with it) is ready, unless it already follows one. */
export function openCodeFor(id: Id) {
  const doc = useDoc.getState().doc;
  if (!doc) return;
  const s = useDesk.getState();
  const { values, code } = s.blind ?? s;
  const ui = useUi.getState();
  if (!ui.selection.includes(id)) ui.selectFixture(id);
  const lights = lightsText(doc, useUi.getState().selection);
  ui.openCode({ kind: "desk", start: controlledLights(doc, values, code).has(id) || !lights ? undefined : `${lights} = ` });
}

/** The code of a memory: on the desk when the desk holds it, straight in the show otherwise. */
export function openCodeOf(id: Id) {
  const s = useDesk.getState();
  const onDesk = s.blind ? s.blind.memoryId === id : s.liveMemoryId === id;
  useUi.getState().openCode(onDesk ? { kind: "desk" } : { kind: "memory", id });
}
