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
