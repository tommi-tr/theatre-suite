import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, Icon, Segmented } from "@theatre-suite/ui";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { useSelectedIds } from "../modes/setup/common";
import { useSetup } from "../modes/setup/store";
import { addressRange } from "./printData";
import { fixtureType } from "../model/fixtureTypes";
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
  const hit = useSelectedIds();
  const sheetsRef = useRef<HTMLDivElement>(null);
  // Coming back from the address map: the chosen light in view.
  useEffect(() => {
    sheetsRef.current?.querySelector(".gv-sheet__hit")?.scrollIntoView({ block: "center", inline: "nearest" });
  }, []);
  /** A light touched on the sheets: its DMX channels on the address map (with the way back). */
  const onSheets = (e: MouseEvent) => {
    const id = (e.target as Element).closest("[data-light]")?.getAttribute("data-light");
    if (!id) return;
    useUi.getState().setSelection([id], id, id);
    useSetup.getState().setCentre("map", true);
  };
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
          <Icon name="info" size={12} /> {t("Every light with its number and DMX address, where it is. It follows the show as you change it.")}{" "}
          {t("Click a light to see its DMX channels.")}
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
      <div ref={sheetsRef} className="gv-printprev gv-plot__sheets" style={{ ["--gv-plot-zoom" as string]: zoom }} onClick={onSheets}>
        <RigSheet t={t} title={sheetTitle(doc.title, t("Plot by truss"), date, lang)} rig={rig} hit={hit} />
        <PlanSheet t={t} lang={lang} title={sheetTitle(doc.title, t("Plan of the lights"), date, lang)} plan={plan} hit={hit} />
        <ListSheet t={t} title={sheetTitle(doc.title, t("List of lights"), date, lang)} list={list} hit={hit} />
      </div>
    </div>
  );
}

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
