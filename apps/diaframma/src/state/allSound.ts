import { useEffect, useState } from "react";
import { onAir } from "../lib/decks";
import { useDoc } from "./doc";
import { useConsole, usePlayerDecks } from "./decks";

/** What Diaframma is playing, whatever the mode on screen: Pause all and Stop all act on all of it. */
export function useAllSound(): { playing: boolean; pausedAll: boolean } {
  const show = useDoc((s) => s.live.voices.some((v) => !v.paused));
  const desk = useConsole((s) => s.live.decks.some((d) => onAir(d)));
  const files = usePlayerDecks((s) => s.live.decks.some((d) => onAir(d)));
  const held = [useDoc((s) => s.live.pausedAll), useConsole((s) => s.live.pausedAll), usePlayerDecks((s) => s.live.pausedAll)].some(Boolean);
  return { playing: show || desk || files, pausedAll: held };
}

/** How long the silence between two cues can last before the computer may sleep as usual. */
const REST_MS = 15 * 60_000;

/** True while something plays and for a while after: a show has long silences. */
export function useSoundLately(): boolean {
  const { playing } = useAllSound();
  const [lately, setLately] = useState(false);
  useEffect(() => {
    if (playing) {
      setLately(true);
      return;
    }
    const id = window.setTimeout(() => setLately(false), REST_MS);
    return () => window.clearTimeout(id);
  }, [playing]);
  return lately;
}
