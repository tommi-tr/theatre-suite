import { clamp } from "@theatre-suite/core";
import type { Color } from "./types";

export const COLOR_KEYS = ["brightness", "contrast", "temperature", "saturation"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const isNeutral = (c: Color): boolean => COLOR_KEYS.every((k) => c[k] === 0);

/** Warm/cool as gains of the red and blue channels (−100 cool … +100 warm). */
export function temperatureGains(temperature: number): { r: number; b: number } {
  const t = clamp(temperature, -100, 100) / 100;
  return { r: +(1 + 0.22 * t).toFixed(4), b: +(1 - 0.28 * t).toFixed(4) };
}

/** The CSS `filter` for a colour; `svgId` is the `<filter>` that does the temperature. */
export function colorFilter(c: Color, svgId: string): string | undefined {
  const parts: string[] = [];
  if (c.brightness !== 0) parts.push(`brightness(${(1 + c.brightness / 100).toFixed(3)})`);
  if (c.contrast !== 0) parts.push(`contrast(${(1 + c.contrast / 100).toFixed(3)})`);
  if (c.saturation !== 0) parts.push(`saturate(${(1 + c.saturation / 100).toFixed(3)})`);
  if (c.temperature !== 0) parts.push(`url(#${svgId})`);
  return parts.length ? parts.join(" ") : undefined;
}
