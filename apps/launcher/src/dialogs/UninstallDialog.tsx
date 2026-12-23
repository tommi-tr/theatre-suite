import { useT } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { appName } from "../lib/apps";
import { useStore } from "../state/store";
import { closeDialog } from "./closeDialog";

export function UninstallDialog({ app }: { app: string }) {
  const t = useT();
  const name = appName(app);
  return (
    <Dialog
      title={t("Uninstall {name}?", { name })}
      icon="trash"
      width={460}
      closeLabel={t("Close")}
      onClose={closeDialog}
      footer={
        <>
          <span className="ts-spacer" />
          <Button onClick={closeDialog}>{t("Cancel")}</Button>
          <Button
            variant="danger"
            onClick={() => {
              closeDialog();
              void useStore.getState().uninstall(app);
            }}
          >
            {t("Uninstall")}
          </Button>
        </>
      }
    >
      <p className="ln-p">{t("Only the program is removed: your files and its settings stay on the computer, and you can install it again whenever you want. If {name} is open it will be closed: save your work first.", { name })}</p>
    </Dialog>
  );
}
