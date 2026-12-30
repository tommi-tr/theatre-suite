import { useMemo } from "react";
import { controlledLights } from "@theatre-suite/show-files/granvelo/dynamic";
import { Button } from "@theatre-suite/ui";
import { useT } from "@theatre-suite/core";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { copyTargets, fadingValues, setGroupLevel } from "../../model/desk";
import { Masters, LightCards, type Density, type SelectMode } from "./Faders";
import { createGroupFromSelection, deleteGroupAsk, renameGroupTo } from "./actions";
import { usePadActive } from "../pad/Hud";
import { stopFor, tiePoint, usePad } from "../pad/engine";
import { copyOn, pickFader, useCopy } from "./copy";
import { scrollCardIntoView } from "./parts";
import { switchMode } from "../show/actions";
import { openCodeFor } from "../code/actions";

/** Selects a light of the desk (click: only it, or nothing if it was the only one; Shift/Ctrl: add or remove). Shared by the cards and the stage. */
export function selectLight(id: string, mode: SelectMode) {
  const ui = useUi.getState();
  useCopy.setState({ picked: null });
  if (mode === "add") ui.setSelection(ui.selection.includes(id) ? ui.selection.filter((x) => x !== id) : [...ui.selection, id]);
  else ui.selectFixture(ui.selection.length === 1 && ui.selection[0] === id ? null : id);
}

/** The lights selected together with `id` (when it is one of them): a fader moved on one moves the same channel on all. */
function linkedTo(id: string): string[] {
  const sel = useUi.getState().selection;
  return sel.length > 1 && sel.includes(id) ? sel.filter((x) => x !== id) : [];
}

/**
 * The faders of the live desk (the cards of the lights and, on the right, groups and Grand Master) connected to
 * `useDesk` / the document. `density`: `extended` (every channel), `compact` (one intensity per light), `mini`
 * (groups + Grand Master only). Banco uses `extended`; Show the three. `editable` adds the group tools; `disabled`
 * (Show: Lock, emergency) keeps every fader still.
 */
export function DeskFaders({ density, editable = false, disabled = false }: { density: Density; editable?: boolean; disabled?: boolean }) {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const units = useSettings((s) => s.settings.units);
  // "Gruppi" is the desk of the groups and the Grand Master: there both are always shown.
  const showGroups = useSettings((s) => s.settings.deskGroups) || density === "mini";
  const showMain = useSettings((s) => s.settings.deskMain) || density === "mini";
  const selection = useUi((s) => s.selection);
  const set = useDesk((s) => (s.blind ? s.blind.values : s.values));
  const gm = useDesk((s) => s.grandMaster);
  // During a transition the faders go with the lights, instead of jumping to the end of it.
  const target = useDesk((s) => (s.blind ? null : s.fadeTarget));
  const blind = useDesk((s) => !!s.blind);
  const code = useDesk((s) => (s.blind ? s.blind.code : s.code));
  const controlled = useMemo(() => controlledLights(doc, set, code), [doc.fixtures, doc.groups, doc.stage, doc.trusses, set, code]);
  const moves = controlled.size > 0 && !blind;
  const fading = useOutput((s) => s.live.fade.active);
  const under = useOutput((s) => (density !== "mini" && ((target && s.live.fade.active) || moves) ? s.under : null));
  const values = useMemo(() => {
    if (!target || !under || !fading) return set;
    const out = fadingValues(doc, set, target, under);
    // What the code moves shows it with its fill: the handle stays where it is.
    for (const [id, channels] of controlled) if (out[id]) out[id] = out[id].map((v, i) => (channels.has(i) ? (set[id]?.[i] ?? 0) : v));
    return out;
  }, [doc.fixtures, doc.groups, set, target, under, fading, controlled]);
  const moving = useMemo(() => (moves && under ? fadingValues(doc, set, set, under) : null), [doc.fixtures, doc.groups, set, under, moves]);
  const ties = useDesk((s) => (s.blind ? s.blind.ties : s.ties));
  const loose = useDesk((s) => (s.blind ? s.blind.loose : s.loose));
  const padActive = usePadActive();
  const chosen = usePad((s) => s.stop);
  const cursor = useUi((s) => s.fixtureId);
  const light = padActive ? doc.fixtures.find((f) => f.id === cursor && !f.unused) : undefined;
  const stop = light && stopFor(light, chosen, !!doc.points?.length);
  const picked = useCopy((s) => s.picked);
  const run = useCopy((s) => s.run);
  const copy = useMemo(
    () => (editable && run ? { from: run.from, targets: copyTargets(doc, run.from, run.indexes), done: new Set(run.done), onCopy: (id: string) => copyOn(t, id) } : null),
    [editable, run, doc, t],
  );
  return (
    <div className={`gv-faders gv-faders--${density}`}>
      {density !== "mini" ? (
        <div className="gv-faders__cards" onClick={(e) => {
          if ((e.target as Element).closest(".gv-lcard") || run) return;
          useCopy.setState({ picked: null });
          useUi.getState().setSelection([]);
        }}>
          {doc.fixtures.length === 0 ? (
            <div className="gv-emptypage">
              <p>{t("There are no lights yet. Add them in the Lights page: their faders appear here.")}</p>
              {disabled ? null : (
                <Button variant="primary" icon="bulb" onClick={() => void switchMode(t, "lights")}>
                  {t("Go to Lights")}
                </Button>
              )}
            </div>
          ) : null}
          <LightCards
            fixtures={doc.fixtures}
            values={values}
            selection={selection}
            density={density}
            units={units}
            disabled={disabled}
            points={doc.points}
            ties={ties}
            loose={loose}
            onTie={(id, point) => tiePoint(t, [id, ...linkedTo(id)], point)}
            current={light && stop ? { id: light.id, stop } : null}
            picked={editable ? picked : null}
            onPick={editable ? pickFader : undefined}
            copy={copy}
            controlled={controlled}
            moving={moving}
            onCode={editable ? (id) => openCodeFor(id) : undefined}
            onSelect={selectLight}
            onChannel={(id, i, v) => useDesk.getState().setChannel(id, i, v, linkedTo(id))}
            onIntensity={(id, v) => useDesk.getState().setIntensity(id, v, linkedTo(id))}
          />
        </div>
      ) : null}
      {showGroups || showMain ? (
      <Masters
        showGroups={showGroups}
        showMain={showMain}
        groups={doc.groups}
        grandMaster={gm}
        density={density}
        units={units}
        disabled={blind || disabled}
        onGroupLevel={(id, v) => useDoc.getState().change((d) => setGroupLevel(d, id, v), `group:${id}`)}
        onGrandMaster={(v) => useDesk.getState().setGrandMaster(v)}
        onSelectGroup={(id) => {
          const g = doc.groups.find((x) => x.id === id);
          if (!g?.fixtureIds.length) return;
          const now = useUi.getState().selection;
          // The same group again: nothing selected.
          if (now.length === g.fixtureIds.length && g.fixtureIds.every((x) => now.includes(x))) return useUi.getState().setSelection([]);
          useUi.getState().setSelection(g.fixtureIds);
          scrollCardIntoView(g.fixtureIds[0]);
        }}
        onCreate={editable ? () => createGroupFromSelection(t) : undefined}
        onEditGroups={editable ? () => useUi.getState().openDialog("groups") : undefined}
        canCreate={selection.length > 0}
        onRename={editable ? renameGroupTo : undefined}
        onDelete={editable ? (id) => void deleteGroupAsk(t, id) : undefined}
      />
      ) : null}
    </div>
  );
}
