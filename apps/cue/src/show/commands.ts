import type { TFunc } from "@theatre-suite/core";
import { useLink } from "../store/link";
import { runBack, runBlackout, runBlank, runEmergency, runEmergencyPress, runFadeToBlack, runGo, runLeaveEmergency, runPause, runPreset, runStandbyMove, runStopAudio, runVolume, useRun, type Done } from "./run";

/**
 * The commands of the Show, whoever gives them (keyboard, game controller): one code path, so the link, the
 * reservation, "given by" and the words of a refusal are the same for all. Each says whether it really happened.
 */
export type ShowAction = "go" | "back" | "standbyNext" | "standbyPrev" | "pause" | "preset" | "blank" | "blackout" | "fadeToBlack" | "emergency" | "emergencyNow" | "stopAudio" | "volumeUp" | "volumeDown";

export function runShowAction(t: TFunc, a: ShowAction): Done {
  switch (a) {
    case "go":
      return runGo(t);
    case "back":
      return runBack(t);
    case "standbyNext":
      return runStandbyMove(t, 1);
    case "standbyPrev":
      return runStandbyMove(t, -1);
    case "pause":
      return runPause(t);
    case "preset":
      return runPreset(t);
    case "blank":
      return runBlank(t);
    case "blackout":
      return runBlackout(t);
    case "fadeToBlack":
      return runFadeToBlack(t);
    case "stopAudio":
      return runStopAudio(t);
    case "volumeUp":
      return runVolume(t, 1);
    case "volumeDown":
      return runVolume(t, -1);
    case "emergency":
      runEmergencyPress(t);
      return Promise.resolve(useRun.getState().playback.emergency);
    case "emergencyNow":
      return useRun.getState().playback.emergency ? runLeaveEmergency(t) : runEmergency(t);
  }
}

/** Secondary "Non disponibile": keys and controller are off (the veil says so). */
export const shortcutsOff = (): boolean => {
  const i = useLink.getState().info;
  return i.role === "secondary" && i.status === "unavailable";
};
