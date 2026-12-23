import { useT } from "@theatre-suite/core";
import { Button } from "@theatre-suite/ui";
import { fixtureType } from "../model/fixtureTypes";
import { useSelectedIds } from "../modes/setup/common";
import { useSetup } from "../modes/setup/store";
import { addressRange } from "../print/printData";
import { useDoc } from "../store/doc";

/** Above the address map: the light chosen, its DMX channels, and the way to (or back to) the light plot. */
export function PlotJumpBar() {
  const t = useT();
  const doc = useDoc((s) => s.doc);
  const selected = useSelectedIds();
  const fromPlot = useSetup((s) => s.fromPlot);
  const f = selected.length === 1 ? doc?.fixtures.find((x) => x.id === selected[0]) : undefined;
  if (!f && !fromPlot) return null;
  return (
    <div className="gv-su-jump">
      {f ? (
        <span>
          <b>
            {f.number} · {f.name || t(fixtureType(f.typeId).name)}
          </b>{" "}
          · {t("DMX channels")} <span className="mono">{addressRange(f)}</span>
        </span>
      ) : null}
      <span className="ts-spacer" />
      <Button variant="sm" icon={fromPlot ? "arrowLeft" : "stage"} onClick={() => useSetup.getState().setCentre("plot")}>
        {fromPlot ? t("Back to the light plot") : t("Show on the light plot")}
      </Button>
    </div>
  );
}
