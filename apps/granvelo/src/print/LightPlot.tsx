import { useMemo, useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, Icon, Segmented } from "@theatre-suite/ui";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { ListSheet, PlanSheet } from "./PrintSheets";
import { listData, planData, sheetTitle } from "./printData";
import { RigSheet } from "./RigSheet";
import { rigData } from "./rigData";
import "./print.css";

/**
* "Schema luci" (Allestimento): the plot of the lights always up to date with the show — the plot by truss (as the one
 * of La Piccola Ribalta), the plan seen from above with
 * every light, its number and its DMX address, and under it the list of lights by position with their addresses. The same
 * sheets as the prints (and as the phone shows to the technicians on stage); "Stampa" prints them.
 */
export function LightPlot() {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const date = useMemo(() => new Date(), []);
  const plan = useMemo(() => planData(doc, t, lang), [doc, t, lang]);
  const list = useMemo(() => listData(doc, t, lang), [doc, t, lang]);
  const rig = useMemo(() => rigData(doc, t), [doc, t]);
  const [zoom, setZoom] = useState("0.8");
  if (doc.fixtures.length === 0)
    return (
      <div className="gv-plot gv-plot--empty">
        <p className="gv-empty">{t("There are no lights in this show yet.")}</p>
      </div>
    );
  return (
    <div className="gv-plot" aria-label={t("Light plot")}>
      <div className="gv-plot__bar">
        <span className="ts-muted">
          <Icon name="info" size={12} /> {t("Every light with its number and DMX address, where it is. It follows the show as you change it.")}
        </span>
        <span className="ts-spacer" />
        <Segmented<string>
          small
          ariaLabel={t("Zoom")}
          value={zoom}
          onChange={setZoom}
          options={[
            { value: "0.55", label: "55%" },
            { value: "0.8", label: "80%" },
            { value: "1", label: "100%" },
            { value: "1.4", label: "140%" },
          ]}
        />
        <Button variant="sm" icon="printer" onClick={() => useUi.getState().openDialog("print")}>
          {t("Print")}
        </Button>
      </div>
      <div className="gv-printprev gv-plot__sheets" style={{ ["--gv-plot-zoom" as string]: zoom }}>
        <RigSheet t={t} title={sheetTitle(doc.title, t("Plot by truss"), date, lang)} rig={rig} />
        <PlanSheet t={t} lang={lang} title={sheetTitle(doc.title, t("Plan of the lights"), date, lang)} plan={plan} />
        <ListSheet t={t} title={sheetTitle(doc.title, t("List of lights"), date, lang)} list={list} />
      </div>
    </div>
  );
}
