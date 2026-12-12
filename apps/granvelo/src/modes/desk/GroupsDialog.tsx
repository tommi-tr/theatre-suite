import { useMemo } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog, Icon } from "@theatre-suite/ui";
import { addGroup, renameGroup, setGroupLights } from "../../model/desk";
import type { Id } from "../../model/types";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";
import { lightName } from "../setup/common";
import { deleteGroupAsk } from "./actions";
import "./groups.css";

/**
 * Which lights are in which group, all in one table: a row per light, a column per group, a tick where the
 * light belongs to the group. A light can be in more groups. The lights selected on the Banco are highlighted
 * and can be put in (or taken out of) a group with one click.
 */
export function GroupsDialog() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const selection = useUi((s) => s.selection);
  const close = () => useUi.getState().closeDialog();
  const lights = useMemo(() => [...doc.fixtures].sort((a, b) => a.number - b.number), [doc.fixtures]);
  const selected = new Set(selection);
  const change = (fn: Parameters<ReturnType<typeof useDoc.getState>["change"]>[0]) => useDoc.getState().change(fn);
  const toggle = (gid: Id, ids: Id[], on: boolean) => change((d) => setGroupLights(d, gid, ids, on));
  const newGroup = () => change((d) => addGroup(d, t("Group {n}", { n: d.groups.length + 1 }), selection).doc);

  return (
    <Dialog
      title={t("Groups")}
      icon="sliders"
      width={Math.min(1100, 360 + doc.groups.length * 120)}
      closeLabel={t("Close")}
      onClose={close}
      description={t("Tick the lights of each group. A light can be in more than one group. The group fader scales the lights in it.")}
      footer={
        <>
          <Button icon="plus" onClick={newGroup}>
            {selection.length ? t("New group with the selected lights") : t("New group")}
          </Button>
          <span className="ts-spacer" />
          <Button variant="primary" onClick={close}>
            {t("Done")}
          </Button>
        </>
      }
    >
      {doc.groups.length === 0 ? (
        <p className="ts-muted">{t("No groups yet. Make one with the button below.")}</p>
      ) : (
        <div className="gv-grp">
          <table className="gv-grp__table">
            <thead>
              <tr>
                <th className="gv-grp__light">{t("Lights")}</th>
                {doc.groups.map((g) => {
                  const all = g.fixtureIds.length === lights.length && lights.length > 0;
                  return (
                    <th key={g.id} className="gv-grp__col">
                      <input
                        className="ts-input gv-grp__name"
                        defaultValue={g.name}
                        aria-label={t("Group name")}
                        onBlur={(e) => {
                          const v = e.currentTarget.value.trim();
                          if (v && v !== g.name) change((d) => renameGroup(d, g.id, v));
                          else e.currentTarget.value = g.name;
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                      />
                      <div className="gv-grp__tools">
                        <span className="gv-grp__count">{t("{n} lights", { n: g.fixtureIds.length })}</span>
                        {selection.length ? (
                          <>
                            <button type="button" title={t("Put the selected lights in this group")} aria-label={t("Put the selected lights in this group")} onClick={() => toggle(g.id, selection, true)}>
                              <Icon name="plus" size={12} />
                            </button>
                            <button type="button" title={t("Take the selected lights out of this group")} aria-label={t("Take the selected lights out of this group")} onClick={() => toggle(g.id, selection, false)}>
                              <Icon name="minus" size={12} />
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          title={all ? t("Take all the lights out") : t("Put all the lights in")}
                          aria-label={all ? t("Take all the lights out") : t("Put all the lights in")}
                          onClick={() => toggle(g.id, lights.map((f) => f.id), !all)}
                        >
                          <Icon name={all ? "x" : "check"} size={12} />
                        </button>
                        <button type="button" title={t("Delete the group")} aria-label={t("Delete the group")} onClick={() => void deleteGroupAsk(t, g.id)}>
                          <Icon name="trash" size={12} />
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {lights.map((f) => (
                <tr key={f.id} data-selected={selected.has(f.id) || undefined}>
                  <th className="gv-grp__light" scope="row">
                    <b>{f.number}</b> <span className="ts-ellipsis">{lightName(t, f)}</span>
                  </th>
                  {doc.groups.map((g) => {
                    const on = g.fixtureIds.includes(f.id);
                    return (
                      <td key={g.id} className="gv-grp__cell">
                        <input type="checkbox" checked={on} aria-label={t("{light} in {group}", { light: `${f.number} ${lightName(t, f)}`, group: g.name })} onChange={() => toggle(g.id, [f.id], !on)} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}
