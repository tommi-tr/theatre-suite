import { useMemo, useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Segmented } from "@theatre-suite/ui";
import { dropLights, moveTruss, setAims, updateScenery } from "../../model/ops";
import { moveSceneryInMemory } from "../../model/sceneryMemory";
import type { GranveloDoc, Id, Vec3 } from "../../model/types";
import { fmtNum } from "../../lib/format";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { useStageDetail } from "../../store/previewDetail";
import { useUi } from "../../store/ui";
import { StageView, lightPosition, webglAvailable, resolveDrop, type DragAxes, type OnStagePress, type PressInfo, type StageCamera, type StageDrag } from "../../stage";
import { trussName, useSelectedIds } from "./common";
import { isHead } from "../../model/heads";
import { HeadsSection, commitPoint, needsCalibration } from "./PointsPanel";
import { previewPoint } from "../../model/points";
import { useSetup, type StageTool } from "./store";

/** States of the output in which the stage shows the light: what goes to the lights (also simulated). */
const SHOWS_LIGHT = new Set(["connected", "simulated", "lost"]);

/**
 * The centre of Palco and Luci: the stage (3D, or 2D on computers without 3D) and the views Prospettiva / Pianta /
 * Frontale. In Palco trusses, scenery and points are moved and the lights are only a faded reminder; in Luci the lights
 * are placed and aimed (Posiziona, Orienta), the moving heads are calibrated, and everything else stays still. Every change goes through the document store
 * (one step of undo per drag); while dragging, the stage shows a preview of the document.
 */
export function StagePanel({ page }: { page: "stage" | "lights" }) {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const selected = useSelectedIds();
  const chosen = useSetup((s) => s.tool);
  const camera = useSetup((s) => s.camera);
  const sceneryId = useSetup((s) => s.sceneryId);
  const pointId = useSetup((s) => s.pointId);
  const memoryId = useSetup((s) => s.sceneryMemoryId);
  const trussId = useSetup((s) => s.editingTrussId);
  const building = page === "stage";
  // The calibration is here and not with the addresses: it says how a head is mounted, and stays when the address changes.
  const heads = useMemo(() => doc.fixtures.filter(isHead), [doc.fixtures]);
  const todo = heads.filter(needsCalibration).length;
  const tool: StageTool = chosen === "heads" && !heads.length ? "move" : chosen;
  const calibrating = !building && tool === "heads";
  const detail = useStageDetail();
  const values = useOutput((s) => (SHOWS_LIGHT.has(s.status.link.state) ? s.under : undefined));
  const [preview, setPreview] = useState<GranveloDoc | null>(null);
  const [readout, setReadout] = useState<string | null>(null);
  const [no3D, setNo3D] = useState(false);
  const hot = useMemo(() => (building && pointId ? [pointId] : undefined), [building, pointId]);
  const n = (v: number) => fmtNum(v, lang);
  const xyz = (p: Vec3) => `X ${n(p.x)} · Y ${n(p.y)} · Z ${n(p.z)} m`;

  const onPress: OnStagePress = (hit, info) => {
    const ui = useUi.getState();
    const setup = useSetup.getState();
    if (building && hit.kind === "empty") {
      setup.setSceneryId(null);
      setup.setPointId(null);
      setup.setEditingTruss(null);
      return null;
    }
    if (hit.kind === "scenery") {
      setup.setSceneryId(hit.id);
      const start = useDoc.getState().doc!;
      const piece = start.scenery.find((s) => s.id === hit.id);
      if (!piece) return null;
      // With a memory chosen, the drag moves the piece in that memory only (one undo step).
      const mem = useSetup.getState().sceneryMemoryId;
      const placed = mem ? start.memories.find((m) => m.id === mem)?.scenery.find((p) => p.sceneryId === piece.id) : null;
      if (mem) {
        if (!placed) return null;
        const put = (d: GranveloDoc, to: Vec3) => moveSceneryInMemory(d, mem, piece.id, { position: to });
        return drag(placed.position, (to) => {
          setReadout(`${piece.name || t("Piece")} · ${xyz(to)}`);
          return put(start, to);
        }, put);
      }
      return drag(piece.position, (to) => {
        setReadout(`${piece.name || t("Piece")} · ${xyz(to)}`);
        return updateScenery(start, piece.id, { position: to });
      }, (d, to) => updateScenery(d, piece.id, { position: to }));
    }
    if (hit.kind === "point") {
      const start = useDoc.getState().doc!;
      const p = start.points?.find((x) => x.id === hit.id);
      if (!p) return null;
      setup.setPointId(p.id);
      return {
        from: p.position,
        move: (to) => {
          setReadout(`${p.name} · ${xyz(to)}`);
          setPreview(previewPoint(start, p.id, to));
        },
        end: (to) => {
          setPreview(null);
          setReadout(null);
          if (to) commitPoint(t, p.id, to);
        },
      };
    }
    if (hit.kind === "truss") {
      const start = useDoc.getState().doc!;
      const bar = start.trusses.find((x) => x.id === hit.id);
      return bar ? trussDrag(start, bar) : null;
    }
    if (hit.kind === "empty") {
      if (!info.ctrl && !info.shift) ui.setSelection([]);
      return null;
    }
    if (hit.kind === "light") {
      const was = useUi.getState().selection;
      let ids: Id[];
      if (info.ctrl || info.shift) {
        ids = was.includes(hit.id) ? was.filter((x) => x !== hit.id) : [...was, hit.id];
        ui.setSelection(ids, hit.id, hit.id);
        if (!ids.includes(hit.id)) return null;
      } else {
        ids = was.includes(hit.id) ? was : [hit.id];
        ui.setSelection(ids, hit.id, hit.id);
      }
      const start = useDoc.getState().doc!;
      const pressed = start.fixtures.find((f) => f.id === hit.id)!;
      const from = lightPosition(pressed, start);
      if (tool !== "move") {
        // Orienta: a click selects; the handles move the aim.
        return null;
      }
      const moves = (to: Vec3) => {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dz = to.z - from.z;
        return ids.flatMap((id) => {
          const f = start.fixtures.find((x) => x.id === id);
          if (!f) return [];
          const p = lightPosition(f, start);
          return [{ id, to: { x: p.x + dx, y: p.y + dy, z: p.z + dz } }];
        });
      };
      const base = drag(
        from,
        (to) => {
          const r = resolveDrop(start, pressed.mount, to);
          const where =
            r.mount.kind === "truss"
              ? trussName(t, start, r.mount.trussId)
              : r.mount.kind === "floor"
                ? t("On the floor")
                : t("Floating");
          setReadout(`${where} · ${xyz(r.position)}`);
          return dropLights(start, moves(to));
        },
        (d, to) => dropLights(d, moves(to)),
      );
      return {
        ...base,
        end: (to, axes) => {
          base.end(to, axes);
          // A simple click on a light of a group selects only that light.
          if (!to && !info.ctrl && !info.shift && ids.length > 1) ui.setSelection([hit.id], hit.id, hit.id);
        },
      };
    }
    if (hit.kind === "aim") {
      const start = useDoc.getState().doc!;
      const ids = useUi.getState().selection;
      const pressed = start.fixtures.find((f) => f.id === hit.id);
      if (!pressed) return null;
      const from = pressed.aim;
      const aims = (to: Vec3) => {
        const out: Record<Id, Vec3> = {};
        for (const f of start.fixtures) if (ids.includes(f.id)) out[f.id] = { x: f.aim.x + to.x - from.x, y: f.aim.y + to.y - from.y, z: Math.max(0, f.aim.z + to.z - from.z) };
        return out;
      };
      return drag(from, (to) => {
        setReadout(`${t("Points at")} · ${xyz(aims(to)[hit.id] ?? to)}`);
        return setAims(start, aims(to));
      }, (d, to) => setAims(d, aims(to)));
    }
    return null;
  };

  /**
   * Moving a bar with the mouse: in the plan and in perspective it changes its depth (Y), in the front view its height (Z),
   * in perspective with Shift its height. The lights on it follow. A click without moving opens its editor in the column.
   */
  function trussDrag(start: GranveloDoc, bar: { id: Id; y: number; z: number }): StageDrag {
    const moved = (d: GranveloDoc, to: Vec3, axes: DragAxes) => {
      const lim = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
      const patch = axes === "xz" || axes === "z" ? { z: lim(to.z, 0.5, 30) } : { y: lim(to.y, 0, start.stage.depth + 1) };
      return moveTruss(d, bar.id, patch);
    };
    const name = (d: GranveloDoc) => trussName(t, d, bar.id);
    return {
      from: { x: 0, y: bar.y, z: bar.z },
      move: (to, axes) => {
        const d = moved(start, to, axes);
        const b = d.trusses.find((x) => x.id === bar.id)!;
        setReadout(`${name(start)} · Y ${n(b.y)} · Z ${n(b.z)} m`);
        setPreview(d);
      },
      end: (to, axes) => {
        setPreview(null);
        setReadout(null);
        useSetup.getState().setEditingTruss(bar.id);
        if (to) useDoc.getState().change((d) => moved(d, to, axes));
      },
    };
  }

  /** The lights inside a box drawn on the stage become the selection (Shift or Ctrl adds to it). */
  const onBox = (ids: Id[], info: PressInfo) => {
    const ui = useUi.getState();
    const was = ui.selection;
    const next = info.ctrl || info.shift ? [...was, ...ids.filter((x) => !was.includes(x))] : ids;
    ui.setSelection(next, next[next.length - 1] ?? null, next[0] ?? null);
  };

  /** A drag that shows `preview(to)` while moving and commits `commit(doc, to)` once at the end (one step of undo). */
  function drag(from: Vec3, previewAt: (to: Vec3) => GranveloDoc, commit: (d: GranveloDoc, to: Vec3) => GranveloDoc): StageDrag {
    const done = (to: Vec3 | null) => {
      setPreview(null);
      setReadout(null);
      if (to) useDoc.getState().change((d) => commit(d, to));
    };
    return { from, move: (to) => setPreview(previewAt(to)), end: (to) => done(to) };
  }

  const shown = preview ?? doc;
  // The scenery of the memory chosen in the column (every piece where it was built when none is chosen).
  const sceneryOfMemory = building && memoryId ? (shown.memories.find((m) => m.id === memoryId)?.scenery ?? "all") : "all";
  // Without 3D the perspective is not offered: the plan stands in for it.
  const can3D = !no3D && webglAvailable();
  const cam: StageCamera = !can3D && camera === "perspective" ? "plan" : camera;
  const pick = useMemo(() => (building ? { scenery: true, points: true, trusses: true } : { lights: true, aims: tool === "aim" }), [building, tool]);

  const hint = building
    ? memoryId
      ? t("Drag a piece to move it in this memory only.")
      : cam === "perspective"
        ? t("Drag a truss, a piece of scenery or a point to move it (Shift: up and down). The lights are placed in the next page.")
        : t("Drag a truss, a piece of scenery or a point to move it. The lights are placed in the next page.")
    : tool === "move"
      ? cam === "perspective"
        ? t("Drag a light to place it (Shift: up and down). Near a truss it hangs on it, near the floor it stands on it. Shift + drag on empty space selects several lights.")
        : t("Drag a light to place it. Near a truss it hangs on it, near the floor it stands on it. Shift + drag on empty space selects several lights.")
      : selected.length
        ? t("Drag the round handle to where the selected lights should point.")
        : t("Select one or more lights, then drag the round handle to where they should point.");

  return (
    <section className="gv-su-stagearea" aria-label={t("Stage")}>
      <div className="gv-su-stagebar">
        {building ? (
          <span className="gv-su-stagebar__what">{t("Build the stage: trusses, scenery, points")}</span>
        ) : (
          <Segmented<StageTool>
            ariaLabel={t("Tool")}
            small
            value={tool}
            onChange={(v) => useSetup.getState().setTool(v)}
            options={[
              { value: "move", label: t("Place") },
              { value: "aim", label: t("Aim") },
              ...(heads.length ? [{ value: "heads" as const, label: t("Calibrate the heads"), mark: todo ? (todo === 1 ? t("1 head to calibrate") : t("{n} heads to calibrate", { n: todo })) : undefined }] : []),
            ]}
          />
        )}
        <span className="ts-spacer" />
        {calibrating ? null : (
          <Segmented<StageCamera>
            ariaLabel={t("View")}
            small
            value={cam}
            onChange={(v) => useSetup.getState().setCamera(v)}
            options={[
              ...(can3D ? [{ value: "perspective" as const, label: t("Perspective") }] : []),
              { value: "plan", label: t("Plan") },
              { value: "front", label: t("Front") },
            ]}
          />
        )}
      </div>
      {calibrating ? (
        <HeadsSection />
      ) : (
        <div className="gv-su-stageview">
          <StageView
            doc={shown}
            camera={cam}
            values={values}
            selected={building ? undefined : selected}
            fadedLights={building}
            scenery={sceneryOfMemory}
            selectedScenery={building ? sceneryId : null}
            selectedTruss={building ? trussId : null}
            detail={detail}
            hotPoints={hot}
            drawnAim
            showAims={!building && tool === "aim"}
            pick={pick}
            onPress={onPress}
            onBox={building ? undefined : onBox}
            onNo3D={() => setNo3D(true)}
            className="gv-su-stagebox"
          />
          {readout ? <div className="gv-su-readout">{readout}</div> : null}
          <p className="gv-su-stagehint">
            {hint}
            {cam === "perspective" ? <span className="gv-su-stagehint__nav"> {t("Mouse: left turns, right moves, wheel zooms.")}</span> : null}
            <span className="gv-su-stagehint__nav"> {t("Hold X, Y or Z while dragging: that coordinate stays still.")}</span>
          </p>
        </div>
      )}
    </section>
  );
}
