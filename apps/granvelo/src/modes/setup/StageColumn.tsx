import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { StageSizeFields } from "../../common/StageSizeFields";
import { fmtNum } from "../../lib/format";
import { addTruss, lightsOnTruss, moveTruss, nextTrussSpot, renameTruss, setStage, trussesInOrder } from "../../model/ops";
import type { GranveloDoc, Id } from "../../model/types";
import { useDoc } from "../../store/doc";
import { deleteTruss } from "./actions";
import { FieldNumber, Section, trussName } from "./common";
import { PointsPanel } from "./PointsPanel";
import { SceneryPanel } from "./SceneryPanel";
import { useSetup } from "./store";

/** Palco, left: everything the stage is made of. Size, trusses, scenery, points; what is selected opens under its list. */
export function StageColumn() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const chosen = useSetup((s) => s.editingTrussId ?? s.sceneryId ?? s.pointId);
  const ref = useRef<HTMLElement>(null);
  // Something clicked on the stage opens here: bring it into view.
  useEffect(() => {
    if (chosen) ref.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
  }, [chosen]);
  return (
    <aside ref={ref} className="gv-props gv-su-props gv-su-column" aria-label={t("Stage")}>
      <div className="gv-propsbox gv-su-box">
        <Section title={t("Size of the stage")}>
          <StageSizeFields stage={doc.stage} onChange={(s) => useDoc.getState().change((d) => setStage(d, s), "stage")} />
          {doc.fixtures.length ? <p className="gv-su-hint">{t("The lights stay where they are: check their positions after changing the size.")}</p> : null}
        </Section>
        <Trusses doc={doc} />
        <SceneryPanel />
        <PointsPanel />
      </div>
    </aside>
  );
}

function Trusses({ doc }: { doc: GranveloDoc }) {
  const t = useT();
  const lang = useLang();
  const editing = useSetup((s) => s.editingTrussId);
  const list = trussesInOrder(doc);
  const add = () => {
    let id: Id = "";
    useDoc.getState().change((d) => {
      const r = addTruss(d, nextTrussSpot(d));
      id = r.id;
      return r.doc;
    });
    useSetup.getState().setEditingTruss(id);
  };
  return (
    <Section title={t("Trusses")}>
      <p className="gv-su-hint">{t("The bars the lights hang on. The lights go on them in the next page, Lights.")}</p>
      {list.length ? (
        <ul className="gv-su-pieces">
          {list.map((tr) => {
            const n = lightsOnTruss(doc, tr.id).length;
            return (
              <li key={tr.id}>
                <button type="button" className="gv-su-piece" aria-pressed={tr.id === editing} onClick={() => useSetup.getState().setEditingTruss(tr.id === editing ? null : tr.id)}>
                  <Icon name="minus" size={15} />
                  <span className="ts-ellipsis">{trussName(t, doc, tr.id)}</span>
                  <span className="gv-su-place__pos" title={t("Depth from the proscenium and height above the stage")}>
                    {n ? `${n === 1 ? t("1 light") : t("{n} lights", { n })} · ` : ""}Y {fmtNum(tr.y, lang)} · Z {fmtNum(tr.z, lang)}
                  </span>
                </button>
                {tr.id === editing ? <TrussEditor doc={doc} trussId={tr.id} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <Button variant="sm" icon="plus" onClick={add}>
        {t("Add a truss")}
      </Button>
    </Section>
  );
}

function TrussEditor({ doc, trussId }: { doc: GranveloDoc; trussId: Id }) {
  const t = useT();
  const tr = doc.trusses.find((x) => x.id === trussId)!;
  const [name, setName] = useState(tr.name ?? "");
  useEffect(() => setName(tr.name ?? ""), [tr.name]);
  const count = lightsOnTruss(doc, trussId).length;
  const commitName = () => {
    if (name.trim() !== (tr.name ?? "")) useDoc.getState().change((d) => renameTruss(d, trussId, name));
  };
  return (
    <div className="gv-su-truss">
      <label className="gv-su-truss__f gv-su-truss__f--name">
        <span className="ts-label">{t("Name")}</span>
        <input
          className="ts-input"
          value={name}
          placeholder={t("Automatic name")}
          aria-label={t("Name of the truss")}
          onChange={(e) => setName(e.currentTarget.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
            else if (e.key === "Escape") {
              setName(tr.name ?? "");
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
        />
      </label>
      <label className="gv-su-truss__f">
        <span className="ts-label">{t("Depth Y")}</span>
        <FieldNumber value={tr.y} min={-50} max={200} unit="m" label={t("Depth of the truss")} onCommit={(y) => useDoc.getState().change((d) => moveTruss(d, trussId, { y }), `truss:${trussId}`)} />
      </label>
      <label className="gv-su-truss__f">
        <span className="ts-label">{t("Height Z")}</span>
        <FieldNumber value={tr.z} min={0} max={100} unit="m" label={t("Height of the truss")} onCommit={(z) => useDoc.getState().change((d) => moveTruss(d, trussId, { z }), `truss:${trussId}`)} />
      </label>
      <div className="gv-su-truss__foot">
        <span className="ts-muted">{count === 0 ? t("No lights hang here.") : count === 1 ? t("1 light hangs here.") : t("{n} lights hang here.", { n: count })}</span>
        <span className="ts-spacer" />
        <Button
          variant="sm"
          icon="trash"
          onClick={async () => {
            if (await deleteTruss(t, trussId)) useSetup.getState().setEditingTruss(null);
          }}
        >
          {t("Delete the truss")}
        </Button>
      </div>
    </div>
  );
}
