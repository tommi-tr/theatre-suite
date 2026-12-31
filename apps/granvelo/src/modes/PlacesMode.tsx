import { useEffect } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Segmented } from "@theatre-suite/ui";
import { listOrder } from "../model/ops";
import { LightPlot } from "../plot/LightPlot";
import { isHead } from "../model/heads";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { isTyping, questionOpen } from "./desk/parts";
import { AddDialog } from "./setup/AddDialog";
import { AddressMap } from "./setup/AddressMap";
import { HeadDialog } from "./setup/HeadDialog";
import { LightsList, numberClick } from "./setup/LightsList";
import { HeadsSection, needsCalibration } from "./setup/PointsPanel";
import { NumberingBar } from "./setup/NumberingBar";
import { Properties } from "./setup/Properties";
import { StageColumn } from "./setup/StageColumn";
import { StagePanel } from "./setup/StagePanel";
import { deleteLights, deletePiece, deletePoint, deleteTruss, duplicateLights } from "./setup/actions";
import { useSelectedIds } from "./setup/common";
import { useSetup, type AddressCentre } from "./setup/store";
import "./setup/setup.css";

/**
 * The three pages where the show is put together: Palco (size, trusses, scenery, points), Luci (which lights, where they
 * are, where they point) and Indirizzi (DMX addresses, light plot, trying each light). Everything edits the document
 * through the store (undo/redo, "changed" mark), so what is changed in one page is changed in all the others.
 */
export function PlacesMode({ page }: { page: "stage" | "lights" | "addresses" }) {
  const t = useT();
  const addOpen = useSetup((s) => s.addOpen);

  // Leaving the page (or opening another show) ends what was in progress.
  useEffect(
    () => () => {
      const s = useSetup.getState();
      s.setNumbering(null);
      s.setNumberingAsk(false);
      s.setAddOpen(false);
      s.setRenaming(null);
      s.setSceneryMemoryId(null);
    },
    [],
  );

  // Keyboard, wherever the focus is in the page (the list handles its own keys first).
  // Palco: Canc deletes what is selected. Luci: Canc deletes, Ctrl D duplicates, Ins adds, M / O choose the tool.
  // Luci and Indirizzi: Ctrl A selects all, F2 renames. Everywhere: Esc deselects.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || questionOpen() || isTyping(e.target) || useUi.getState().dialog) return;
      const st = useSetup.getState();
      if (st.addOpen || st.numbering || st.headId) return;
      const ui = useUi.getState();
      const sel = ui.selection;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key;
      const plain = !mod && !e.altKey && !e.shiftKey;
      const del = (k === "Delete" || k === "Backspace") && !mod;
      if (page === "stage") {
        if (del) {
          e.preventDefault();
          if (st.editingTrussId) void deleteTruss(t, st.editingTrussId).then((gone) => gone && useSetup.getState().setEditingTruss(null));
          else if (st.sceneryId) void deletePiece(t, st.sceneryId);
          else if (st.pointId) void deletePoint(t, st.pointId);
        } else if (k === "Escape") {
          st.setEditingTruss(null);
          st.setSceneryId(null);
          st.setPointId(null);
        }
        return;
      }
      if (mod && !e.shiftKey && k.toLowerCase() === "a") {
        e.preventDefault();
        const order = listOrder(useDoc.getState().doc!);
        ui.setSelection(order, order[order.length - 1] ?? null, order[0] ?? null);
      } else if (k === "F2" && ui.fixtureId) {
        e.preventDefault();
        st.setRenaming(ui.fixtureId);
      } else if (k === "Escape" && sel.length) {
        ui.setSelection([]);
      } else if (page === "lights") {
        if (del && sel.length) {
          e.preventDefault();
          void deleteLights(t, sel);
        } else if (mod && !e.shiftKey && k.toLowerCase() === "d" && sel.length) {
          e.preventDefault();
          duplicateLights(t, sel);
        } else if (k === "Insert" || (plain && k === "+")) {
          e.preventDefault();
          st.setAddOpen(true);
        } else if (plain && (e.code === "KeyM" || e.code === "KeyO")) {
          e.preventDefault();
          st.setTool(e.code === "KeyM" ? "move" : "aim");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [t, page]);

  if (page === "stage")
    return (
      <div className="gv-setup gv-su gv-su--stage">
        <StageColumn />
        <main className="gv-su-centre gv-su-centre--stage">
          <StagePanel page="stage" />
        </main>
      </div>
    );
  return (
    <div className="gv-setup gv-su">
      <LightsList page={page} />
      {page === "lights" ? (
        <main className="gv-su-centre gv-su-centre--stage">
          <StagePanel page="lights" />
        </main>
      ) : (
        <AddressesCentre />
      )}
      <Properties page={page} />
      <HeadDialog />
      {addOpen ? <AddDialog /> : null}
    </div>
  );
}

/** Indirizzi, centre: the map of the 512 addresses, the light plot or the moving heads to calibrate; light check and print. */
function AddressesCentre() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const selected = useSelectedIds();
  const chosen = useSetup((s) => s.centre);
  const numbering = useSetup((s) => s.numbering);
  const none = doc.fixtures.length === 0;
  const heads = doc.fixtures.filter(isHead);
  const todo = heads.filter(needsCalibration).length;
  const centre = chosen === "heads" && !heads.length ? "map" : chosen;
  return (
    <main className={`gv-su-centre${centre === "plot" ? " gv-su-centre--stage" : ""}`}>
      <div className="gv-su-stage gv-su-stage__row">
        <Segmented<AddressCentre>
          ariaLabel={t("What the centre shows")}
          small
          value={centre}
          onChange={(v) => useSetup.getState().setCentre(v)}
          options={[
            { value: "map", label: t("Address map") },
            { value: "plot", label: t("Light plot") },
            ...(heads.length ? [{ value: "heads" as const, label: t("Calibrate the heads"), mark: todo ? (todo === 1 ? t("1 head to calibrate") : t("{n} heads to calibrate", { n: todo })) : undefined }] : []),
          ]}
        />
        <span className="ts-spacer" />
        <Button
          variant="ghost"
          icon="bulb"
          disabled={!!numbering || none}
          aria-label={t("Light check")}
          title={t("Light check: turn on the lights one at a time and note the ones that do not work")}
          onClick={() => useUi.getState().openDialog("check")}
        >
          <span className="gv-su-stage__btn">{t("Light check")}</span>
        </Button>
        <Button variant="ghost" icon="printer" disabled={none} aria-label={t("Print")} title={t("Print the plan and the list of lights")} onClick={() => useUi.getState().openDialog("print")}>
          <span className="gv-su-stage__btn">{t("Print")}</span>
        </Button>
      </div>
      {centre === "plot" ? (
        <LightPlot />
      ) : centre === "heads" ? (
        <HeadsSection />
      ) : (
          <AddressMap
            doc={doc}
            selected={selected}
            onSelect={(id, e) => {
              if (numbering) return numberClick(t, id);
              const ui = useUi.getState();
              if (e.ctrlKey || e.metaKey) ui.setSelection(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id], id, id);
              else ui.setSelection([id], id, id);
            }}
          />
      )}
      <NumberingBar />
    </main>
  );
}
