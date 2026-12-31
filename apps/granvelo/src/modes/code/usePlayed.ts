import { useEffect, useRef, useState } from "react";
import { pads, usePadState } from "@theatre-suite/core";
import { Play, overlay, pretendPad, pretendSound, programChannels } from "@theatre-suite/light-code";
import { compileFor } from "@theatre-suite/show-files/granvelo/dynamic";
import { readPad } from "@theatre-suite/show-files/granvelo/livePad";
import { deskUniverse } from "../../model/desk";
import { applyMasters } from "../../model/universe";
import type { FixtureValues, GranveloDoc } from "../../model/types";
import { useSettings } from "../../store/settings";

/** Pictures a second of a preview: enough to follow a flash. */
const EVERY_MS = 40;

/**
 * A dynamic memory that plays only on the screen (the window of the code, Blind), with a music of its own and the
 * controller that is connected (a pretended one when there is none): the 512 values now, or null when nothing moves. A change of the code goes on from where it was; `restart` begins again.
 */
export function usePlayed(doc: GranveloDoc, values: FixtureValues | null, code: string, grandMaster: number, restart = 0): Uint8Array | null {
  const [out, setOut] = useState<Uint8Array | null>(null);
  const since = useRef(0);
  const play = useRef<Play | null>(null);
  const on = !!values && !!code.trim();
  const connected = usePadState().pad !== null && useSettings((s) => s.settings.gamepad);
  useEffect(() => {
    since.current = performance.now();
    play.current = null;
  }, [restart, on, connected]);
  useEffect(() => {
    if (!values || !on) return setOut(null);
    const { program } = compileFor(doc, values, code);
    const still = deskUniverse(doc, values);
    if (!programChannels(program).length) return setOut(null);
    // What the hands did is kept when the code changes. The clock of the effect starts from zero.
    const rest = pads.subscribe(() => {});
    play.current = play.current?.goOn(program) ?? null;
    let frame = 0;
    let last = -Infinity;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < EVERY_MS - 4) return;
      last = now;
      const t = Math.max(0, (now - since.current) / 1000);
      const sound = pretendSound(t);
      const p = (play.current ??= new Play(program, t, 0, connected ? readPad(pads) : undefined, connected ? undefined : pretendPad(program.pad)));
      p.advance(t, sound);
      if (connected) p.set(readPad(pads));
      setOut(applyMasters({ fixtures: doc.fixtures, groups: [] }, overlay(program, t, sound, new Uint8Array(still), p), { grandMaster }));
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      rest();
    };
  }, [doc.fixtures, doc.groups, doc.stage, doc.trusses, values, code, grandMaster, on, connected]);
  return on ? out : null;
}
