import { useT } from "@theatre-suite/core";
import { Button, Dialog, Icon } from "@theatre-suite/ui";
import { appDef } from "../lib/apps";
import { InstallDialogBody } from "../screens/Suite";
import { useStore, type QueuedInstall } from "../state/store";

const close = () => useStore.getState().setDialog(null);

/** Asks before installing a version: nothing is downloaded or installed without this "yes". */
export function InstallDialog({ app, version }: { app: string; version: string }) {
  const t = useT();
  const name = app === "launcher" ? "Theatre Suite" : (appDef(app)?.name ?? app);
  return (
    <Dialog
      title={t("Install {name} {v}?", { name, v: version })}
      icon="download"
      width={500}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{t("Cancel")}</Button>
          <Button
            variant="primary"
            icon="download"
            onClick={() => {
              close();
              void useStore.getState().install(app, version);
            }}
          >
            {t("Install")}
          </Button>
        </>
      }
    >
      <InstallDialogBody app={app} version={version} />
    </Dialog>
  );
}

/** "Aggiorna tutto": one "yes" for every update, installed one at a time. */
export function InstallAllDialog({ items }: { items: QueuedInstall[] }) {
  const t = useT();
  const name = (app: string) => (app === "launcher" ? "Theatre Suite" : (appDef(app)?.name ?? app));
  const ordered = [...items.filter((i) => i.app !== "launcher"), ...items.filter((i) => i.app === "launcher")];
  return (
    <Dialog
      title={t("Update everything?")}
      icon="download"
      width={500}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{t("Cancel")}</Button>
          <Button
            variant="primary"
            icon="download"
            onClick={() => {
              close();
              void useStore.getState().installAll(ordered);
            }}
          >
            {t("Update everything")}
          </Button>
        </>
      }
    >
      <div className="ln-form">
        <p>{t("These updates will be installed one after the other. You can keep working on your shows in the meantime.")}</p>
        <ul className="ln-queue-list">
          {ordered.map((i) => (
            <li key={i.app}>
              <strong>{name(i.app)}</strong> {i.version}
            </li>
          ))}
        </ul>
        <p className="ln-note">
          <Icon name="info" size={14} />
          <span>
            {ordered.some((i) => i.app === "launcher")
              ? t("Each app that is open will be closed before its update: save your work first. Theatre Suite updates last, then opens again by itself.")
              : t("Each app that is open will be closed before its update: save your work first.")}
          </span>
        </p>
      </div>
    </Dialog>
  );
}
