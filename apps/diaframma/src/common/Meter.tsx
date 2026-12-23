/** Level meter: green, amber near the top, red when it is too loud. `peak` is 0…1. */
const toPart = (p: number) => {
  const db = p > 0.0001 ? 20 * Math.log10(p) : -80;
  return Math.max(0, Math.min(1, (db + 54) / 57));
};

export function LevelMeter({ peaks, vertical = true, tone = "go" }: { peaks: number[]; vertical?: boolean; tone?: "go" | "pre" }) {
  return (
    <div className={vertical ? "df-lvl" : "df-lvl df-lvl--h"} aria-hidden="true">
      {peaks.map((p, i) => {
        const x = `${((1 - toPart(p)) * 100).toFixed(1)}%`;
        return (
          <span key={i} className={tone === "pre" ? "df-lvl__bar df-lvl__bar--pre" : "df-lvl__bar"}>
            <i style={vertical ? { height: x } : { width: x }} />
          </span>
        );
      })}
    </div>
  );
}
