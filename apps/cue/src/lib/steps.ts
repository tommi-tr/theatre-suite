import type { TFunc } from "@theatre-suite/core";
import type { StepKind } from "@theatre-suite/projection";
import type { VideoDo } from "../model/gos";
import type { VideoItem } from "../model/sources";

/** Names of the steps of a Video show and of the commands to the screens, in the language of the interface. */
export const kindName = (t: TFunc, k: StepKind): string =>
  k === "image" ? t("Image") : k === "video" ? t("Video") : k === "color" ? t("Colour") : k === "text" ? t("Text") : k === "timer" ? t("Timer") : k === "camera" ? t("Camera") : k === "black" ? t("Black") : t("Live PowerPoint");

export const stepTitle = (t: TFunc, i: Pick<VideoItem, "name" | "kind">): string => i.name.trim() || kindName(t, i.kind);

export const doName = (t: TFunc, d: VideoDo): string => (d === "next" ? t("Next step") : d === "previous" ? t("Previous step") : t("Clear the screens"));
export const DO_ICON = { next: "nextF", previous: "prevF", clear: "blackout" } as const;
