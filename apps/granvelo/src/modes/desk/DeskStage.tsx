import { useMemo } from "react";
import { useT } from "@theatre-suite/core";
import { isDynamic } from "@theatre-suite/show-files/granvelo/dynamic";
import { liveKeys } from "@theatre-suite/show-files/granvelo/liveKeys";
import { heldUniverse, shownUniverse } from "../../model/desk";
import { applyMasters } from "../../model/universe";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { useStageDetail } from "../../store/previewDetail";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { StageView, StageView2D, type OnStagePress, type StageCamera, type StageTouch } from "../../stage";
import { selectLight } from "./DeskFaders";
import { scrollCardIntoView } from "./parts";
import { usePlayed } from "../code/usePlayed";

const PICK = { lights: true };

/**
 * The preview of the Banco: the stage fed with the desk (pools and lens colours follow the faders, groups and Grand Master),
 * seen from the audience, from above, both or in 3D (chosen in the strip above it).
 * In Blind it shows the memory being edited with a blue border ("only you see it") and, in a small green inset, what is
 * really on stage. A click on a light selects it and brings its card into view (Shift adds).
 */
export function DeskStage() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const values = useDesk((s) => s.values);
  const blind = useDesk((s) => s.blind);
  const gm = useDesk((s) => s.grandMaster);
  const override = useDesk((s) => s.override);
  const selection = useUi((s) => s.selection);
  const detail = useStageDetail();
  const dynamic = useDesk((s) => isDynamic(s));
  const seen = useSettings((s) => s.settings.deskSeen);
  const views: readonly StageCamera[] = seen === "both" ? ["front", "plan"] : seen === "free" ? ["perspective"] : [seen];
  // During a transition, or with a dynamic memory: what is going out, step by step. While ○ or △ is held the picture does what the stage does.
  const under = useOutput((s) => (s.live.fade.active || dynamic ? s.under : null));
  const fading = useMemo(() => under && applyMasters({ fixtures: doc.fixtures, groups: [] }, under, { grandMaster: gm }), [doc.fixtures, under, gm]);
  // In Blind the memory being changed plays here alone.
  const played = usePlayed(doc, blind?.values ?? null, blind?.code ?? "", gm);
  const shown = useMemo(
    () => (played ? played : fading && !blind ? fading : override && !blind ? heldUniverse(doc, override(doc, values), gm) : shownUniverse(doc, blind ? blind.values : values, gm)),
    [doc.fixtures, doc.groups, blind ? blind.values : values, gm, override, !!blind, fading, played],
  );
  const real = useMemo(() => (blind ? (fading ?? shownUniverse(doc, values, gm)) : null), [doc.fixtures, doc.groups, values, gm, !!blind, fading]);
  const live = useDesk((s) => s.liveMemoryId);
  const liveMemory = doc.memories.find((m) => m.id === live);
  const blindMemory = blind ? doc.memories.find((m) => m.id === blind.memoryId) : null;
  const onPress: OnStagePress = (hit, info) => {
    if (hit.kind === "light") {
      selectLight(hit.id, info.shift || info.ctrl ? "add" : "one");
      scrollCardIntoView(hit.id);
    } else if (hit.kind === "empty" && !info.shift && !info.ctrl) useUi.getState().setSelection([]);
    return null;
  };
  // The dynamic memory on stage may be played with the mouse, here.
  const withMouse = useOutput((s) => liveKeys.wantsMouse(s.padUses));
  const onPlay = (at: StageTouch | null) => liveKeys.drag(at && { x: at.x / doc.stage.width + 0.5, depth: at.y === null ? null : at.y / doc.stage.depth, up: at.up });
  const stageDoc = useMemo(() => ({ stage: doc.stage, trusses: doc.trusses, fixtures: doc.fixtures, scenery: doc.scenery, points: doc.points }), [doc.stage, doc.trusses, doc.fixtures, doc.scenery, doc.points]);
  const ties = useDesk((s) => (s.blind ? s.blind.ties : s.ties));
  // The points the selected heads are tied to stand out.
  const hotPoints = useMemo(() => [...new Set(selection.flatMap((id) => (ties[id] ? [ties[id]] : [])))], [selection, ties]);
  const scenery = (blindMemory ?? liveMemory)?.scenery ?? "all";
  return (
    <div className="gv-dstage" data-blind={blind ? "" : undefined}>
      {views.map((camera) => (
        <StageView
          key={camera}
          doc={stageDoc}
          camera={camera}
          margin={0.3}
          values={shown}
          selected={selection}
          scenery={scenery}
          detail={detail}
          hotPoints={hotPoints}
          pick={PICK}
          onPress={onPress}
          onPlay={withMouse && !blind ? onPlay : undefined}
          className="gv-dstage__view"
          label={camera === "plan" ? t("Stage seen from above") : camera === "front" ? t("Stage seen from the audience") : t("Stage in 3D")}
        />
      ))}
      {blind && real ? (
        <>
          <span className="gv-dstage__badge">{t("BLIND · only you can see this")}</span>
          <div className="gv-dstage__inset" aria-label={t("What is really on stage")}>
            <StageView2D doc={stageDoc} view="front" margin={0.3} values={real} scenery={liveMemory?.scenery ?? "all"} compact />
            <span className="gv-dstage__insetlabel">{t("On stage")}</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
