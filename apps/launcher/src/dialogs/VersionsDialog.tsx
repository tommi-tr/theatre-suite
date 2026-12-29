import { useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, Dialog, Switch } from "@theatre-suite/ui";
import { LAUNCHER_ID, appName } from "../lib/apps";
import { fmtDate, plainNotes } from "../lib/format";
import type { VersionInfo } from "../lib/types";
import { isBusy, useStore } from "../state/store";
import { closeDialog } from "./closeDialog";

/** Notes longer than this start closed. */
const LONG_NOTES = 220;

/** Every published version of an app: what's new in each, and the button to install it (older ones too). */
export function VersionsDialog({ app }: { app: string }) {
  const t = useT();
  const busy = useStore(isBusy);
  const status = useStore((s) => (app === LAUNCHER_ID ? s.apps?.launcher : s.apps?.apps.find((a) => a.id === app)));
  const { setDialog, hold } = useStore.getState();
  if (!status) return null;
  return (
    <Dialog
      title={t("Versions of {name}", { name: appName(app) })}
      icon="history"
      width={600}
      closeLabel={t("Close")}
      onClose={closeDialog}
      description={t("You can go back to an earlier version and return to the newest one whenever you want.")}
      footer={
        <>
          {status.version ? (
            <label className="ln-keep">
              <Switch checked={status.held} onChange={(v) => void hold(app, v)} label={t("Stay on {v}", { v: status.version })} />
              <span>
                {t("Stay on {v}", { v: status.version })}
                <small>{t("No update is proposed until you turn this off.")}</small>
              </span>
            </label>
          ) : null}
          <span className="ts-spacer" />
          <Button onClick={closeDialog}>{t("Close")}</Button>
        </>
      }
    >
      <ul className="ln-versions">
        {status.versions.map((v) => (
          <VersionRow key={v.version} v={v} current={status.version === v.version} busy={busy} onInstall={() => setDialog({ kind: "install", app, version: v.version })} />
        ))}
      </ul>
    </Dialog>
  );
}

function VersionRow({ v, current, busy, onInstall }: { v: VersionInfo; current: boolean; busy: boolean; onInstall: () => void }) {
  const t = useT();
  const lang = useLang();
  const notes = plainNotes(v.notes);
  const long = notes.length > LONG_NOTES;
  const [all, setAll] = useState(false);
  return (
    <li className={current ? "ln-versions__row ln-versions__row--current" : "ln-versions__row"}>
      <div className="ln-versions__line">
        <strong>{v.version}</strong>
        {v.beta ? <span className="ln-beta">Beta</span> : null}
        <span className="ln-versions__date">{v.published ? fmtDate(new Date(v.published), lang) : ""}</span>
        {current ? <span className="ln-state ln-state--ok">{t("Installed")}</span> : null}
        {v.kept && !current ? <span className="ln-state" title={t("The installer is already on this computer.")}>{t("Ready without internet")}</span> : null}
        <span className="ln-grow" />
        {v.installable ? (
          <Button variant="sm" icon="download" disabled={busy} onClick={onInstall}>
            {current ? t("Reinstall") : t("Install")}
          </Button>
        ) : (
          <span className="ln-state">{t("Not for this computer")}</span>
        )}
      </div>
      {notes ? <p className={long && !all ? "ln-versions__notes ln-versions__notes--cut" : "ln-versions__notes"}>{notes}</p> : null}
      {long ? (
        <button type="button" className="ln-textlink" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("Show less") : t("Read all")}
        </button>
      ) : null}
    </li>
  );
}
