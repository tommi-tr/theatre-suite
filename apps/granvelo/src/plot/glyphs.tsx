import type { FixtureTypeId } from "../model/types";
import { fixtureType } from "../model/fixtureTypes";

/**
 * The symbols of the light plot: every light seen from above, facing up (the light comes out at the top), on the suite's
 * icon grid (24×24, round caps, one stroke). One silhouette per family, told apart without colour and at a glance: PC with
 * its barn doors, profile with its long barrel, PAR round at the back, moving head as a round head on its base, LED bar,
 * flood, strobe, bulb, smoke.
 */
export type PlotGlyph = "pc" | "flood" | "profile" | "par" | "wash" | "spot" | "bar" | "strobe" | "bulb" | "smoke";

export const plotGlyph = (id: FixtureTypeId): PlotGlyph => (id === "halogen" ? "flood" : fixtureType(id).symbol);

interface Drawing {
  /** Closed outline, filled so that the bar does not show through. */
  body: string;
  /** Lines on top. */
  lines?: string;
  /** Where the light comes out: takes the colour the light is making. */
  lens: string;
}

export const PLOT_GLYPHS: Record<PlotGlyph, Drawing> = {
  pc: {
    body: "M7.5 8.5h9a1 1 0 0 1 1 1V19a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V9.5a1 1 0 0 1 1-1z",
    lines: "M6.5 8.5L3.5 3.5M17.5 8.5l3-5",
    lens: "M8.5 8.5a3.5 3.5 0 0 1 7 0z",
  },
  flood: {
    body: "M3.5 7h17l-3 9.5a2 2 0 0 1-1.9 1.5H8.4a2 2 0 0 1-1.9-1.5z",
    lines: "M8.5 11.5h7",
    lens: "M5.5 7a6.5 3.2 0 0 1 13 0z",
  },
  profile: {
    body: "M9 2.5h6V12h1.5a1 1 0 0 1 1 1v6.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V13a1 1 0 0 1 1-1H9z",
    lines: "M9 12h6M9 6h6",
    lens: "M9 2.5h6V6H9z",
  },
  par: {
    body: "M5 5.5h14V13a7 7 0 0 1-14 0z",
    lines: "M5 9h14",
    lens: "M5 5.5h14V9H5z",
  },
  wash: {
    body: "M5 15.5h14a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V17A1.5 1.5 0 0 1 5 15.5zM12 2.5a7 7 0 1 1 0 14 7 7 0 0 1 0-14z",
    lens: "M12 5.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
  },
  spot: {
    body: "M5 15.5h14a1.5 1.5 0 0 1 1.5 1.5v2.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V17A1.5 1.5 0 0 1 5 15.5zM12 2.5a7 7 0 1 1 0 14 7 7 0 0 1 0-14z",
    lines: "M12 2.5v3M12 13.5v3M5 9.5h3M16 9.5h3",
    lens: "M12 7.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  },
  bar: {
    body: "M-8 8h40a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H-8a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1-8 8z",
    lines: "M-1 11.5v4.5M7.5 11.5v4.5M16.5 11.5v4.5M25 11.5v4.5",
    lens: "M-9.5 11.5V9.5A1.5 1.5 0 0 1-8 8h40a1.5 1.5 0 0 1 1.5 1.5v2z",
  },
  strobe: {
    body: "M3.5 6h17v11a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z",
    lines: "M13 10.5l-3 3h4l-3 3",
    lens: "M3.5 6h17v2.5h-17z",
  },
  bulb: {
    body: "M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z",
    lines: "M6.7 6.7l10.6 10.6M17.3 6.7L6.7 17.3",
    lens: "M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z",
  },
  smoke: {
    body: "M6.5 11.5h11a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-6a1.5 1.5 0 0 1 1.5-1.5zM10 8.5h4v3h-4z",
    lines: "M9 5.5a1.7 1.7 0 1 0 .01 0M14.8 4.5a2 2 0 1 0 .01 0",
    lens: "",
  },
};

/** Which way the glyph is drawn in a list or a legend: the bar is shortened to stay in the square. */
export function PlotGlyphMark({ glyph, lens, unused, stroke = "var(--gp-ink)" }: { glyph: PlotGlyph; lens?: string | null; unused?: boolean; stroke?: string }) {
  const g = PLOT_GLYPHS[glyph];
  return (
    <g fill="none" stroke={stroke} strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={unused ? "2 1.8" : undefined}>
      <path d={g.body} fill="var(--gp-body)" />
      {g.lens ? <path className="gp-lens" d={g.lens} fill={lens ?? "var(--gp-lens)"} /> : null}
      {g.lines ? <path d={g.lines} /> : null}
    </g>
  );
}

/** A symbol on its own (legend, list). */
export function PlotSymbol({ glyph, size = 18 }: { glyph: PlotGlyph; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}>
      <g transform={glyph === "bar" ? "translate(5.2 5.2) scale(.565)" : undefined}>
        <PlotGlyphMark glyph={glyph} />
      </g>
    </svg>
  );
}
