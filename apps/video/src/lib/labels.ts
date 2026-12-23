import type { TFunc } from "@theatre-suite/core";
import type { IconName } from "@theatre-suite/ui";
import type { LayerId, Output, StageInfo, Step, StepKind, TextStyle, TransitionType } from "@theatre-suite/projection";

/** Names of what the show leaves unnamed, in the language of the interface. */
export const outputName = (t: TFunc, o: Output, all: readonly Output[]): string =>
  o.name.trim() || (o.shows === "stage" ? t("Stage monitor") : all.filter((x) => x.shows === "program").length > 1 ? t("Screen {n}", { n: all.filter((x) => x.shows === "program").indexOf(o) + 1 }) : t("Screen"));

export const styleName = (t: TFunc, s: TextStyle): string => s.name.trim() || (s.id === "title" ? t("Title") : s.id === "surtitle" ? t("Surtitles") : t("Style"));

export const layerName = (t: TFunc, l: LayerId): string => (l === "background" ? t("Background") : l === "overlay" ? t("Above") : t("Text"));

export const transitionName = (t: TFunc, x: TransitionType): string =>
  x === "cut" ? t("Cut") : x === "dissolve" ? t("Dissolve") : x === "black" ? t("Through black") : x === "wipe" ? t("Wipe") : x === "push" ? t("Slide in") : t("Iris");

export const kindName = (t: TFunc, k: StepKind): string =>
  k === "image" ? t("Image") : k === "video" ? t("Video") : k === "color" ? t("Colour") : k === "text" ? t("Text") : k === "timer" ? t("Timer") : k === "camera" ? t("Camera") : k === "black" ? t("Black") : t("Live PowerPoint");

export const KIND_ICON: Record<StepKind, IconName> = { image: "image", video: "video", color: "droplet", text: "type", timer: "clock", camera: "camera", black: "blackout", live: "slides" };

export const stepName = (t: TFunc, s: Step): string => s.name.trim() || kindName(t, s.kind);

export const stageLabels = (t: TFunc): StageInfo["labels"] => ({ now: t("NOW"), next: t("NEXT"), end: t("End of the show"), black: t("Black"), safety: t("Safety image") });
