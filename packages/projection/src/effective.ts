import type { Color, Show, Step } from "./types";

export type OutColor = Pick<Color, "brightness" | "contrast" | "temperature" | "saturation">;

/** The colour a step is drawn with: its own, or the one of the show. */
export function effectiveColor(show: Pick<Show, "color">, step: Pick<Step, "color">): OutColor {
  const c = step.color ?? show.color;
  return { brightness: c.brightness, contrast: c.contrast, temperature: c.temperature, saturation: c.saturation };
}
