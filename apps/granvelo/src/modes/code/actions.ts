import { writeNumbers } from "@theatre-suite/light-code";
import type { GranveloDoc, Id } from "../../model/types";
import { useDesk } from "../../store/desk";
import { useUi } from "../../store/ui";

/** The lights as the code names them: `light(1-4)`; null when there is none. */
export function lightsText(doc: Pick<GranveloDoc, "fixtures">, ids: readonly Id[]): string | null {
  const numbers = doc.fixtures.filter((f) => ids.includes(f.id) && !f.unused).map((f) => f.number);
  return numbers.length ? `light(${writeNumbers(numbers)})` : null;
}

/** The code of a memory: on the desk when the desk holds it, straight in the show otherwise. */
export function openCodeOf(id: Id) {
  const s = useDesk.getState();
  const onDesk = s.blind ? s.blind.memoryId === id : s.liveMemoryId === id;
  useUi.getState().openCode(onDesk ? { kind: "desk" } : { kind: "memory", id });
}
