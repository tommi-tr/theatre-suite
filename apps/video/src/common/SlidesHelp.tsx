import { useT } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { addSlides } from "../lib/importer";
import { useUi } from "../store/ui";

const close = () => useUi.getState().closeDialog();

/** Neither PowerPoint nor LibreOffice is here: how to go through a PDF. */
export function SlidesHelp() {
  const t = useT();
  return (
    <Dialog
      title={t("This computer cannot open PowerPoint files")}
      icon="slides"
      onClose={close}
      closeLabel={t("Close")}
      width={520}
      footer={
        <>
          <Button onClick={close}>{t("Close")}</Button>
          <Button
            variant="primary"
            icon="folderOpen"
            onClick={() => {
              close();
              void addSlides(t);
            }}
          >
            {t("Choose the PDF…")}
          </Button>
        </>
      }
    >
      <p className="vd-text">{t("Where the presentation was made, choose File → Save as (or Export) → PDF, then drop the PDF here: every page becomes a slide.")}</p>
      <p className="vd-text ts-muted">{t("With PowerPoint or the free LibreOffice installed on this computer, the file goes in as it is, with titles and notes.")}</p>
    </Dialog>
  );
}
