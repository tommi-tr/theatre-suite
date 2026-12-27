import { intensityOf, withIntensity } from "./desk";
import { headChannels } from "./heads";
import { emergencyValues, intensityIndexes, setColor, valuesOf } from "./universe";
import { DMX_MAX, type Fixture, type FixtureValues, type GranveloDoc, type Id } from "./types";

/** Looks made by the controller: one light alone, its group, whites and colours, the faders in a row (pure). */

type Lights = Pick<GranveloDoc, "fixtures">;

/** The light white at full (open colour wheel), pointing where it points now. */
export function whiteRow(f: Fixture, row: readonly number[]): number[] {
  const lit = emergencyValues({ fixtures: [f] }, { [f.id]: [...row] }, "white")[f.id] ?? [...row];
  return lit.map((v, i) => (f.channels[i].function === "colorWheel" ? 0 : v));
}

/** Only these lights, white at full; the others dark. Nothing else moves (heads, smoke…). */
export function soloValues(doc: Lights, values: FixtureValues, ids: readonly Id[]): FixtureValues {
  const on = new Set(ids);
  const out: FixtureValues = {};
  for (const f of doc.fixtures) {
    const row = valuesOf(f, values);
    out[f.id] = on.has(f.id) ? whiteRow(f, row) : row.map((v, i) => (intensityIndexes(f).includes(i) ? 0 : v));
  }
  return out;
}

/** The lights as they are, with these ones white at full. */
export function liftValues(doc: Lights, values: FixtureValues, ids: readonly Id[]): FixtureValues {
  const out = { ...values };
  for (const f of doc.fixtures) if (ids.includes(f.id)) out[f.id] = whiteRow(f, valuesOf(f, values));
  return out;
}

/** The lights of every group a light is in (itself included), or none when it is in no group. */
export function groupMates(doc: Pick<GranveloDoc, "groups" | "fixtures">, id: Id): Id[] {
  const mates = new Set(doc.groups.filter((g) => g.fixtureIds.includes(id)).flatMap((g) => g.fixtureIds));
  return doc.fixtures.filter((f) => mates.has(f.id) && !f.unused).map((f) => f.id);
}

/** For the flicker that says "saved": every intensity at `share` of what it is. */
export function dimmedUniverse(doc: Lights, universe: ArrayLike<number>, share: number): Uint8Array {
  const out = Uint8Array.from(universe);
  for (const f of doc.fixtures) {
    if (f.unused || f.address === null) continue;
    for (const i of intensityIndexes(f)) {
      const ch = f.address - 1 + i;
      if (ch < out.length) out[ch] = Math.round((universe[ch] ?? 0) * share);
    }
  }
  return out;
}

/* ---------------- Colours ---------------- */

export const WHITES = ["optical", "neutral", "cold"] as const;
export type White = (typeof WHITES)[number];

const isRgb = (f: Pick<Fixture, "channels">) => (["red", "green", "blue"] as const).every((fn) => f.channels.some((c) => c.function === fn));
export const canColour = (f: Pick<Fixture, "channels" | "unused">) => !f.unused && (isRgb(f) || f.channels.some((c) => c.function === "colorWheel"));

/** A light without a Main keeps its brightness when its colour changes (its colours are its intensity). */
function keepLevel(f: Fixture, before: readonly number[], after: number[]): number[] {
  if (f.channels.some((c) => c.function === "dimmer")) return after;
  const level = intensityOf(f, before);
  return level > 0 ? withIntensity(f, after, level) : after;
}

/** With a white LED: optical = that LED alone; neutral and cold = a little warm or blue light added. Without: mixed. */
const WITH_LED: Record<White, [number, number, number]> = { optical: [0, 0, 0], neutral: [120, 48, 0], cold: [0, 40, 120] };
const MIXED: Record<White, [number, number, number]> = { optical: [255, 255, 255], neutral: [255, 214, 165], cold: [190, 220, 255] };

export function withWhite(f: Fixture, row: readonly number[], white: White): number[] {
  if (!isRgb(f)) return row.map((v, i) => (f.channels[i].function === "colorWheel" ? 0 : v));
  const led = f.channels.some((c) => c.function === "white");
  const [r, g, b] = (led ? WITH_LED : MIXED)[white];
  const to: Partial<Record<string, number>> = { red: r, green: g, blue: b, white: DMX_MAX, amber: 0, uv: 0 };
  return keepLevel(
    f,
    row,
    f.channels.map((c, i) => to[c.function] ?? row[i] ?? 0),
  );
}

/** `hue` in turns (0–1), `sat` 0–1, on every light among `ids` that can: RGB, or the position of a colour wheel. */
export function withHue(doc: Lights, values: FixtureValues, ids: readonly Id[], hue: number, sat: number): FixtureValues {
  let out = values;
  const h = ((hue % 1) + 1) % 1;
  const at = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (1 - sat * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  const rgb = { r: at(5), g: at(3), b: at(1) };
  for (const f of doc.fixtures) {
    if (!ids.includes(f.id) || !canColour(f)) continue;
    const row = valuesOf(f, out);
    const next = isRgb(f)
      ? keepLevel(
          f,
          row,
          setColor(f, row, rgb).map((v, i) => (f.channels[i].function === "uv" ? 0 : v)),
        )
      : row.map((v, i) => (f.channels[i].function === "colorWheel" ? Math.min(255, Math.floor(h * 256)) : v));
    out = { ...out, [f.id]: next };
  }
  return out;
}

/* ---------------- The faders of a light, one after the other ---------------- */

/** A stop of ← →: a channel, the intensity of a light without a Main (its colours together), or the point a head is tied to. */
export type FaderStop = { kind: "channel"; index: number } | { kind: "level" } | { kind: "point" };

/** Where ← and → go on a light: the point (heads, when there are points), the intensity, its channels. The fine ones are left to the stick. */
export function faderStops(f: Pick<Fixture, "channels">, hasPoints: boolean): FaderStop[] {
  const head = headChannels(f);
  const stops: FaderStop[] = head && hasPoints ? [{ kind: "point" }] : [];
  if (!f.channels.some((c) => c.function === "dimmer") && intensityIndexes(f).length > 1) stops.push({ kind: "level" });
  f.channels.forEach((c, index) => {
    if (c.function !== "panFine" && c.function !== "tiltFine") stops.push({ kind: "channel", index });
  });
  return stops;
}

const stopKey = (f: Pick<Fixture, "channels">, s: FaderStop) => (s.kind !== "channel" ? s.kind : f.channels[s.index].function);

/** The same fader on another light ("red" → "red"); otherwise its intensity; otherwise its first channel. */
export function sameStop(from: Pick<Fixture, "channels"> | null, stop: FaderStop | null, to: Pick<Fixture, "channels">, hasPoints: boolean): FaderStop | null {
  const stops = faderStops(to, hasPoints);
  const key = from && stop && (stop.kind !== "channel" || from.channels[stop.index]) ? stopKey(from, stop) : null;
  const level = intensityIndexes(to)[0];
  const same = stops.find((s) => stopKey(to, s) === key);
  // From the Main of a light to the intensity of one that has none, and back.
  return (key === "level" || key === "dimmer" ? null : same) ?? stops.find((s) => s.kind === "level") ?? stops.find((s) => s.kind === "channel" && s.index === level) ?? stops.find((s) => s.kind === "channel") ?? null;
}

/** What a channel goes back to when there is no memory to go back to: the middle for pan and tilt, zero for the rest. */
export const restValue = (f: Pick<Fixture, "channels">, index: number): number => {
  const fn = f.channels[index]?.function;
  return fn === "pan" || fn === "tilt" ? 128 : 0;
};
