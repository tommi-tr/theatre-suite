import { useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog, Icon, Switch } from "@theatre-suite/ui";
import { LAUNCHER_ID, appName } from "../lib/apps";
import { compareVersions, isBeta, newestVersion, type Install } from "../lib/view";
import { useStore } from "../state/store";
import { closeDialog } from "./closeDialog";

/** Asks before installing a version: nothing is downloaded or installed without this "yes". */
export function InstallDialog({ app, version }: { app: string; version: string }) {
  const t = useT();
  const status = useStore((s) => (app === LAUNCHER_ID ? s.apps?.launcher : s.apps?.apps.find((a) => a.id === app)));
  const name = appName(app);
  const installed = status?.version ?? null;
  const change = installed ? compareVersions(version, installed) : 1;
  const newest = status ? newestVersion(status) : null;
  const old = !!newest && compareVersions(version, newest) < 0;
  const [keep, setKeep] = useState(true);
  const action = change === 0 ? t("Reinstall") : installed && change > 0 ? t("Update") : t("Install");
  return (
    <Dialog
      title={`${action} ${name} ${version}`}
      icon="download"
      width={480}
      closeLabel={t("Close")}
      onClose={closeDialog}
      footer={
        <>
          <span className="ts-spacer" />
          <Button onClick={closeDialog}>{t("Cancel")}</Button>
          <Button
            variant="primary"
            icon="download"
            onClick={() => {
              closeDialog();
              void useStore.getState().install([{ app, version, keep: old && keep }]);
            }}
          >
            {action}
          </Button>
        </>
      }
    >
      <div className="ln-form">
        {installed && change !== 0 ? <p className="ln-p">{t("Now you have {cur}: it will be replaced by {v}.", { cur: installed, v: version })}</p> : null}
        <p className="ln-p">
          {app === LAUNCHER_ID
            ? t("Theatre Suite closes, updates and opens again by itself in a moment.")
            : status?.installed
              ? t("If {name} is open it will be closed: save your work first. Your files and its settings are not touched.", { name })
              : t("{name} is downloaded and installed only for you on this computer.", { name })}
        </p>
        {isBeta(status, version) ? (
          <p className="ln-note">
            <Icon name="alert" size={14} />
            <span>{t("It is a Beta, to try before it comes out for everybody: work on a copy of your files. You can go back to the earlier version from “All versions and what's new”.")}</span>
          </p>
        ) : null}
        {change < 0 ? (
          <p className="ln-note">
            <Icon name="alert" size={14} />
            <span>{t("It is an older version: files saved with a newer one may not open. Make a copy of them first.")}</span>
          </p>
        ) : null}
        {old ? (
          <label className="ln-keep">
            <Switch checked={keep} onChange={setKeep} label={t("Stay on {v}", { v: version })} />
            <span>
              {t("Stay on {v}", { v: version })}
              <small>{t("No update is proposed until you turn this off.")}</small>
            </span>
          </label>
        ) : null}
      </div>
    </Dialog>
  );
}

/** "Update everything": one "yes" for every update, installed one at a time. */
export function InstallAllDialog({ items }: { items: Install[] }) {
  const t = useT();
  const all = useStore((s) => s.apps);
  const statusOf = (id: string) => (id === LAUNCHER_ID ? all?.launcher : all?.apps.find((a) => a.id === id));
  return (
    <Dialog
      title={t("Update everything?")}
      icon="download"
      width={480}
      closeLabel={t("Close")}
      onClose={closeDialog}
      footer={
        <>
          <span className="ts-spacer" />
          <Button onClick={closeDialog}>{t("Cancel")}</Button>
          <Button
            variant="primary"
            icon="download"
            onClick={() => {
              closeDialog();
              void useStore.getState().install(items);
            }}
          >
            {t("Update everything")}
          </Button>
        </>
      }
    >
      <div className="ln-form">
        <ul className="ln-list">
          {items.map((i) => (
            <li key={i.app}>
              <strong>{appName(i.app)}</strong> {i.version} {isBeta(statusOf(i.app), i.version) ? <span className="ln-beta">Beta</span> : null}
            </li>
          ))}
        </ul>
        <p className="ln-p">
          {t("They are installed one after the other. The apps that are open will be closed: save your work first.")}{" "}
          {items.some((i) => i.app === LAUNCHER_ID) ? t("Theatre Suite goes last, then opens again by itself.") : null}
        </p>
      </div>
    </Dialog>
  );
}
