import { useEffect, useRef, useState } from "react";
import { overlay, pretendSound } from "@theatre-suite/light-code";
import { compileFor } from "@theatre-suite/show-files/granvelo/dynamic";
import { deskUniverse } from "../../model/desk";
import { applyMasters } from "../../model/universe";
import type { FixtureValues, GranveloDoc } from "../../model/types";

/** Pictures a second of a preview: enough to follow a flash. */
const EVERY_MS = 40;

/**
 * A dynamic memory that plays only on the screen (the window of the code, Blind), with a music of its own: the 512
 * values now, or null when nothing moves. A change of the code goes on from where it was; `restart` begins again.
 */
export function usePlayed(doc: GranveloDoc, values: FixtureValues | null, code: string, grandMaster: number, restart = 0): Uint8Array | null {
  const [out, setOut] = useState<Uint8Array | null>(null);
  const since = useRef(0);
  const on = !!values && !!code.trim();
  useEffect(() => {
    since.current = performance.now();
  }, [restart, on]);
  useEffect(() => {
    if (!values || !on) return setOut(null);
    const { program } = compileFor(doc, values, code);
    const still = deskUniverse(doc, values);
    if (!program.outs.length) return setOut(null);
    let frame = 0;
    let last = -Infinity;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < EVERY_MS - 4) return;
      last = now;
      const t = Math.max(0, (now - since.current) / 1000);
      setOut(applyMasters({ fixtures: doc.fixtures, groups: [] }, overlay(program, t, pretendSound(t), new Uint8Array(still)), { grandMaster }));
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [doc.fixtures, doc.groups, doc.stage, doc.trusses, values, code, grandMaster, on]);
  return on ? out : null;
}
