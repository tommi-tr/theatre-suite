import { useEffect, useState } from "react";
import { useT, type TFunc } from "@theatre-suite/core";
import { Button, Icon, confirmYesNo } from "@theatre-suite/ui";
import { byNumber } from "../../model/desk";
import { headSetup, isHead, POOR_ERROR, type RecalcReport } from "../../model/heads";
import { addPoint, headsTiedTo, memoriesTiedTo, movePoint, removePoint, renamePoint } from "../../model/points";
import type { Fixture, GranveloDoc, Id, StagePoint, Vec3 } from "../../model/types";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";
import { FieldNumber, Section, lightName } from "./common";
import { useSetup } from "./store";

const change = (recipe: (d: GranveloDoc) => GranveloDoc, key?: string) => useDoc.getState().change(recipe, key);

const lightNumbers = (doc: GranveloDoc, ids: readonly Id[]) =>
  doc.fixtures
    .filter((f) => ids.includes(f.id))
    .map((f) => f.number)
    .sort((a, b) => a - b)
    .join(", ");

/** What moving a point (or calibrating a head) did, for the person: which lights in which memories, and who cannot reach. */
export function reportText(t: TFunc, r: RecalcReport): { text: string; warn: boolean } | null {
  if (!r.memories.length) return null;
  const memories = r.doc.memories
    .filter((m) => r.memories.includes(m.id))
    .map((m) => m.number)
    .sort((a, b) => a - b);
  const text = t("Pan and tilt recalculated: lights {lights}, memories {memories}. Undo (Ctrl Z) puts everything back.", { lights: lightNumbers(r.doc, r.heads), memories: memories.join(", ") });
  return r.missed.length ? { text: `${text} ${t("Out of reach for light {lights}: it is as near as it can get.", { lights: lightNumbers(r.doc, r.missed) })}`, warn: true } : { text, warn: false };
}

/** Runs a change that recalculates heads as one undo step, and says what it did. */
export function applyReport(t: TFunc, run: (d: GranveloDoc) => RecalcReport, key?: string) {
  const doc = useDoc.getState().doc;
  if (!doc) return;
  const r = run(doc);
  change(() => r.doc, key);
  const said = reportText(t, r);
  useSetup.getState().setPointNews(said && { ...said, doc: useDoc.getState().doc! });
  if (said) useUi.getState().showToast(said.text, said.warn ? "error" : "info");
}

export const commitPoint = (t: TFunc, id: Id, to: Vec3, key?: string) => applyReport(t, (d) => movePoint(d, id, to), key);

/** The right panel with the "Punti" tool: the places of the stage the moving heads follow, and the calibration of the heads. */
export function PointsPanel() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const pointId = useSetup((s) => s.pointId);
  // Only while the document is the one it speaks of: after Undo it would be false.
  const news = useSetup((s) => (s.pointNews?.doc === doc ? s.pointNews : null));
  const points = doc.points ?? [];
  const point = points.find((p) => p.id === pointId) ?? null;
  const heads = byNumber(doc.fixtures.filter(isHead));
  const ready = heads.filter((f) => !f.unused && f.address !== null).map((f) => f.id);
  const add = () => {
    let id = "";
    change((d) => {
      const n = d.points?.length ?? 0;
      const r = addPoint(d, n ? t("Point {n}", { n: n + 1 }) : t("Centre"), n ? { x: (((n + 1) % 5) - 2) * 0.9, y: d.stage.depth / 2, z: 1.3 } : undefined);
      id = r.id;
      return r.doc;
    });
    useSetup.getState().setPointId(id);
  };
  return (
    <aside className="gv-props gv-su-props" aria-label={t("Points of the stage")}>
      <div className="gv-propsbox gv-su-box">
        <Section title={t("Points of the stage")}>
          <p className="gv-su-hint">{t("Give a name to the places where the heads look: Centre, Lectern, Desk. In the Desk you tie a head to a point; if you move the point here, the heads tied to it are recalculated in every memory.")}</p>
          {points.length ? (
            <ul className="gv-su-pieces">
              {points.map((p) => {
                const n = memoriesTiedTo(doc, p.id).length;
                return (
                  <li key={p.id} className="gv-su-pieceRow">
                    <button type="button" className="gv-su-piece" aria-pressed={p.id === pointId} onClick={() => useSetup.getState().setPointId(p.id === pointId ? null : p.id)}>
                      <Icon name="pin" size={15} />
                      <span className="ts-ellipsis">{p.name || t("Unnamed")}</span>
                      {n ? <span className="gv-su-change gv-su-change--moves">{n === 1 ? t("1 memory") : t("{n} memories", { n })}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <Button variant="sm" icon="plus" onClick={add}>
            {t("Add a point")}
          </Button>
        </Section>
        {news ? (
          <div className={`gv-note${news.warn ? " gv-note--stop" : ""}`}>
            <Icon name={news.warn ? "alert" : "check"} size={13} /> <span className="gv-su-note__text">{news.text}</span>
          </div>
        ) : null}
        {point ? <PointEditor key={point.id} doc={doc} point={point} /> : null}
        <Section title={t("Moving heads")}>
          {heads.length ? (
            <>
              <p className="gv-su-hint">{t("To hit the points for real, each head must be calibrated once in every theatre: you aim it at three marks on the floor, and from those Granvelo works out how it is mounted. Then it finds every point by itself.")}</p>
              {ready.length > 1 ? (
                <Button variant="sm" icon="pin" onClick={() => useSetup.getState().openHead(ready[0], ready.slice(1))}>
                  {t("Calibrate them all, one after the other")}
                </Button>
              ) : null}
              <ul className="gv-su-pieces">
                {heads.map((f) => (
                  <li key={f.id} className="gv-su-pieceRow">
                    <HeadLine f={f} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="gv-su-hint">{t("There are no moving heads in this show.")}</p>
          )}
        </Section>
      </div>
    </aside>
  );
}

/** Name of a head, whether it is calibrated, the button to do it. */
export function HeadLine({ f }: { f: Fixture }) {
  const t = useT();
  const c = headSetup(f).calibration;
  const poor = !!c && c.error > POOR_ERROR;
  return (
    <div className="gv-headline">
      <b>{f.number}</b>
      <span className="gv-headline__text">
        <span className="ts-ellipsis">{lightName(t, f)}</span>
        <span className="gv-headline__state" data-state={!c ? "none" : poor ? "poor" : "ok"}>
          {!c ? t("not calibrated") : poor ? t("calibrated, not precise") : t("calibrated")}
        </span>
      </span>
      <Button variant="sm" disabled={f.unused || f.address === null} title={f.unused || f.address === null ? t("It needs an address and must be used in this production.") : undefined} onClick={() => useSetup.getState().openHead(f.id)}>
        {c ? t("Again") : t("Calibrate")}
      </Button>
    </div>
  );
}

function PointEditor({ doc, point }: { doc: GranveloDoc; point: StagePoint }) {
  const t = useT();
  const [name, setName] = useState(point.name);
  useEffect(() => setName(point.name), [point.name]);
  const memories = memoriesTiedTo(doc, point.id);
  const lights = headsTiedTo(doc, point.id);
  const del = async () => {
    if (memories.length) {
      const ok = await confirmYesNo({
        title: t("Delete this point?"),
        message: t("The heads tied to it stay where they are now, but no longer follow it (memories {memories}).", { memories: memories.map((m) => m.number).join(", ") }),
        confirm: t("Delete"),
        cancel: t("Cancel"),
        close: t("Close"),
        danger: true,
      });
      if (!ok) return;
    }
    change((d) => removePoint(d, point.id));
    useSetup.getState().setPointId(null);
  };
  return (
    <Section title={t("This point")}>
      <label className="gv-su-f">
        <span className="ts-label">{t("Name")}</span>
        <input
          className="ts-input"
          value={name}
          aria-label={t("Name of the point")}
          onChange={(e) => setName(e.currentTarget.value)}
          onBlur={() => name.trim() !== point.name && change((d) => renamePoint(d, point.id, name))}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") e.currentTarget.blur();
            else if (e.key === "Escape") setName(point.name);
          }}
        />
      </label>
      <div className="gv-su-xyz">
        {(["x", "y", "z"] as const).map((axis) => (
          <label key={axis} className="gv-su-xyz__f">
            <span className="gv-su-xyz__axis">{axis.toUpperCase()}</span>
            <FieldNumber value={point.position[axis]} min={axis === "z" ? 0 : -100} max={100} unit="m" label={`${t("Position")} ${axis.toUpperCase()}`} onCommit={(v) => commitPoint(t, point.id, { ...point.position, [axis]: v })} />
          </label>
        ))}
      </div>
      <p className="gv-su-hint">{t("X from left to right seen from the audience, Y depth from the front edge, Z the height the beam aims at (1.3 m is the chest of a person standing).")}</p>
      <p className="gv-su-hint">{memories.length ? t("Tied to it: lights {lights}, in memories {memories}.", { lights: lightNumbers(doc, lights), memories: memories.map((m) => m.number).join(", ") }) : t("No head is tied to it yet: do it in the Desk, on the card of the head.")}</p>
      <Button variant="sm" icon="trash" onClick={() => void del()}>
        {t("Delete the point")}
      </Button>
    </Section>
  );
}
