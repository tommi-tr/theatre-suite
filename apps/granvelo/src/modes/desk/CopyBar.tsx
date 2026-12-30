import { useEffect } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";
import { copySource, endCopy, startCopy, useCopy } from "./copy";

/** Above the faders of the Banco: what is chosen, "Copy", and how to go on while copying. */
export function CopyBar() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const selection = useUi((s) => s.selection);
  const { picked, run } = useCopy();
  useEffect(() => () => void endCopy(), []);
  const src = run ?? copySource(selection, picked);
  const f = src && doc.fixtures.find((x) => x.id === src.from);
  // The light copied is gone (deleted, undone).
  useEffect(() => {
    if ((run || picked) && !f) endCopy();
  }, [run, picked, f]);
  if (!doc.fixtures.length) return null;
  const n = src?.indexes?.length ?? 0;
  const what = !f ? "" : !n ? t("light {n}", { n: f.number }) : n === 1 ? t("1 fader of light {n}", { n: f.number }) : t("{c} faders of light {n}", { c: n, n: f.number });
  if (run)
    return (
      <div className="gv-copybar" data-on="" role="status">
        <Icon name="copy" size={14} />
        <span className="ts-ellipsis">
          <b>{t("Copying {what}.", { what })}</b> {t("Click every light you want to copy it on.")}
        </span>
        <span className="ts-spacer" />
        <Button variant="sm" icon="check" onClick={() => endCopy()}>
          {t("Done")} · Esc
        </Button>
      </div>
    );
  return (
    <div className="gv-copybar">
      <Button variant="sm" icon="copy" disabled={!f} onClick={() => startCopy(t)}>
        {!f || !n ? t("Copy the light") : n === 1 ? t("Copy the fader") : t("Copy {n} faders", { n })}
      </Button>
      <span className="gv-copybar__hint ts-ellipsis">
        {f ? t("Chosen: {what}.", { what }) : selection.length > 1 ? t("Only one light at a time can be copied.") : t("Click the name of a light to copy all of it, or the label under a fader to copy only that one (Ctrl: more than one).")}
      </span>
    </div>
  );
}
