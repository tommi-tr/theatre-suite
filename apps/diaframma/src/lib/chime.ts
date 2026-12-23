import type { EngineConfig, EngineTrack } from "./api";
import { api, isTauri } from "./api";
import { newTrack } from "../state/types";
import { useSettings } from "../state/settings";
import { useConsole, usePlayerDecks } from "../state/decks";

/**
 * The soft chime of "Test output" (Settings → Show): left, then right, then both, on the Show output. It plays on
 * a small engine of its own, on top of everything.
 */

const CONFIG: EngineConfig = { othersOnGo: "keep", autoAdvance: false, fadeInSec: 0, fadeOutSec: 0.3, crossfadeSec: 0, quickFadeSec: 0.3, stopAllSec: 0.4, steps: false };
const CHIME_ID = "__output-check__";

let ready: Promise<boolean> | null = null;

/** Loads the chime into its engine (once). False outside the app or when the sound is missing. */
function prepare(): Promise<boolean> {
  if (!isTauri) return Promise.resolve(false);
  ready ??= api
    .builtinSoundsDir()
    .then(async (dir) => {
      if (!dir) return false;
      const { file: _f, ...base } = newTrack(CHIME_ID);
      const track: EngineTrack = { ...base, path: `${dir}${dir.includes("\\") ? "\\" : "/"}output-check.ogg`, exit: null, loopOn: false, ignoreLoop: true, volumeDb: 0 };
      await api.chimeSync([track], CONFIG);
      return true;
    })
    .catch(() => {
      ready = null;
      return false;
    });
  return ready;
}

/** Plays the chime on the Show output. Throws if the sound is not available (for example outside the app). */
export async function testOutput(): Promise<void> {
  if (!(await prepare())) throw new Error("The test sound is not available here.");
  await api.chimeSetDevice(useSettings.getState().settings.outputDevice).catch(() => {});
  await api.chimePlay(CHIME_ID);
}

/** Stops everything Diaframma plays, in every mode: cue list, Console, prepared sources, chime. */
export function stopEverything(immediate: boolean) {
  if (isTauri) api.stopAllSound(immediate).catch(() => {});
  else for (const use of [useConsole, usePlayerDecks]) use.getState().send({ op: "stopAll", immediate });
}

/** Holds everything Diaframma plays; again: everything goes on. */
export function pauseEverything() {
  if (isTauri) api.pauseAllSound().catch(() => {});
  else for (const use of [useConsole, usePlayerDecks]) use.getState().send({ op: "pauseAll" });
}
