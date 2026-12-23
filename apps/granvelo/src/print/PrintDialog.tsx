import { useMemo, useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, Dialog, Icon, Segmented } from "@theatre-suite/ui";
import { plotLayout } from "../plot/layout";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { ListSheet, PlotSheet, listFitsBeside, type Paper } from "./PrintSheets";
import { listData, sheetDate } from "./printData";
import { printSheets } from "./printLayer";
import "./print.css";

type Choice = "plot" | "list" | "all";

/** "Stampa": preview of the electricians' sheets (light plot, list of lights), then the system print dialog. */
export function PrintDialog() {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const [choice, setChoice] = useState<Choice>("all");
  const [paper, setPaper] = useState<Paper>("a4");
  const [names, setNames] = useState(false);
  const [aim, setAim] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => useUi.getState().closeDialog();
  const date = useMemo(() => sheetDate(new Date(), lang), [lang]);
  const plot = useMemo(() => plotLayout(doc, t, lang, { addresses: true, names, labels: "side" }), [doc, t, lang, names]);
  const list = useMemo(() => listData(doc, t, lang), [doc, t, lang]);
  // On A3 there is room for the list next to the drawing; a long one keeps its own sheet.
  const beside = paper === "a3" && choice === "all" && listFitsBeside(list);
  const withPlot = choice !== "list";
  const withList = choice !== "plot" && !beside;
  const sheets = (
    <>
      {withPlot ? <PlotSheet t={t} lang={lang} title={doc.title} date={date} plot={plot} stage={doc.stage} aim={aim} paper={paper} list={beside ? list : undefined} /> : null}
      {withList ? <ListSheet t={t} title={doc.title} date={date} list={list} /> : null}
    </>
  );
  const print = async () => {
    setBusy(true);
    try {
      await printSheets(sheets);
    } catch (e) {
      useUi.getState().showToast(String(e), "error");
    }
    setBusy(false);
  };
  return (
    <Dialog
      title={t("Print")}
      icon="printer"
      width={940}
      onClose={close}
      closeLabel={t("Close")}
      description={t("The light plot and the list of lights, for the electricians. They read well in black and white too.")}
      footer={
        <>
          <span className="ts-muted gv-printprev__tip">
            <Icon name="info" size={12} /> {t("On Windows, choose “Microsoft Print to PDF” to make a PDF file.")}
          </span>
          <span className="ts-spacer" />
          <Button onClick={close}>{t("Close")}</Button>
          <Button variant="primary" icon="printer" disabled={busy || doc.fixtures.length === 0} onClick={() => void print()}>
            {t("Print…")}
          </Button>
        </>
      }
    >
      <div className="gv-printprev__bar">
        <Segmented<Choice>
          ariaLabel={t("What to print")}
          small
          value={choice}
          onChange={setChoice}
          options={[
            { value: "all", label: t("All") },
            { value: "plot", label: t("Plot") },
            { value: "list", label: t("List") },
          ]}
        />
        {withPlot ? (
          <>
            <Segmented<Paper>
              ariaLabel={t("Paper of the plot")}
              small
              value={paper}
              onChange={setPaper}
              options={[
                { value: "a4", label: "A4" },
                { value: "a3", label: "A3" },
              ]}
            />
            <Button variant="sm" on={names} aria-pressed={names} onClick={() => setNames(!names)}>
              {t("Names")}
            </Button>
            <Button variant="sm" on={aim} aria-pressed={aim} onClick={() => setAim(!aim)}>
              {t("Aiming")}
            </Button>
          </>
        ) : null}
        <span className="ts-spacer" />
        <span className="ts-muted gv-printprev__sizes">{[withPlot ? (paper === "a3" ? t("Plot: A3 landscape") : t("Plot: A4 landscape")) : "", withList ? t("List: A4 portrait") : ""].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="gv-printprev" aria-label={t("Preview of the sheets")}>
        {doc.fixtures.length === 0 ? <p className="gv-printprev__empty">{t("There are no lights in this show yet.")}</p> : sheets}
      </div>
    </Dialog>
  );
}
