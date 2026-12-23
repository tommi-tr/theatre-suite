import { useEffect, useMemo, useState } from "react";
import { keysText, useT, type TFunc } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { scriptLines } from "../lib/script";
import { goProposals, withProposals, type GoProposal } from "../model/proposals";
import { numberGos } from "../model/gos";
import { useDoc } from "../store/doc";
import { useLibrary } from "../store/library";
import { useUi } from "../store/ui";
import { gosOf, newId, withGos } from "./actions";
import "./proposals.css";

const deptText = (t: TFunc, p: GoProposal) => (p.dept === "light" ? t("Light cue") : p.dept === "audio" ? t("Sound cue") : t("Video"));

/** "GO dal copione": the lights and sounds marked in Bardo, each with the memory or the track of the same name. */
export function ProposalsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const show = useDoc((s) => s.show);
  const library = useLibrary((s) => s.library);
  const [script, setScript] = useState<Awaited<ReturnType<typeof scriptLines>> | "wait">("wait");
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let gone = false;
    void scriptLines().then(
      (s) => gone || setScript(s),
      () => gone || setScript(null),
    );
    return () => {
      gone = true;
    };
  }, []);
  const gos = useMemo(() => (show ? gosOf(show) : []), [show]);
  const list = useMemo(() => (script && script !== "wait" ? goProposals(script.lines, script.pages, gos, library) : []), [script, gos, library]);
  const numbers = new Map(numberGos(gos).map((n) => [n.id, n.text]));
  const chosen = list.filter((p) => !p.goId && !off.has(p.key));
  const add = () => {
    useDoc.getState().change((s) => withGos(s, withProposals(gosOf(s), chosen, (p) => `${deptText(t, p)}: ${p.name}`, newId)));
    useUi.getState().showToast(chosen.length === 1 ? t("1 proposal added to the script. {keys} takes it away.", { keys: keysText("Ctrl Z") }) : t("{n} proposals added to the script. {keys} takes them away.", { n: chosen.length, keys: keysText("Ctrl Z") }));
    onClose();
  };
  return (
    <Dialog
      title={t("GOs from the script")}
      icon="sparkle"
      width={640}
      onClose={onClose}
      closeLabel={t("Close")}
      description={t("The lights and sounds marked in Bardo. When the library has a memory or a track with the same name, the GO is ready; otherwise it says what is needed.")}
      footer={
        <>
          <Button onClick={onClose}>{t("Cancel")}</Button>
          <Button variant="primary" icon="plus" onClick={add} disabled={!chosen.length}>
            {t("Add {n}", { n: chosen.length })}
          </Button>
        </>
      }
    >
      <div className="cue-prop">
        {script === "wait" ? <p className="ts-muted">{t("Reading the script…")}</p> : !list.length ? <p className="ts-muted">{t("No light or sound is marked in this script. In Bardo, mark a word as Light or Sound, save, then update the script here.")}</p> : null}
        {list.map((p) => (
          <label key={p.key} className="cue-prop__row" data-dept={p.dept} data-there={p.goId ? "" : undefined}>
            <input
              type="checkbox"
              checked={!!p.goId || !off.has(p.key)}
              disabled={!!p.goId}
              onChange={(e) => {
                const next = new Set(off);
                if (e.target.checked) next.delete(p.key);
                else next.add(p.key);
                setOff(next);
              }}
            />
            <span className="cue-prop__what">
              <span>
                <span className="cue-prop__dept">{deptText(t, p)}</span> <strong>{p.name}</strong>
              </span>
              <span className="cue-prop__quote ts-ellipsis">{p.anchor.quote}</span>
            </span>
            <span className="cue-prop__item ts-ellipsis">{p.goId ? t("already in GO {n}", { n: numbers.get(p.goId) ?? "" }) : p.match ? p.match.name : t("to be linked")}</span>
            <span className="mono ts-muted">{t("p. {n}", { n: p.anchor.page })}</span>
          </label>
        ))}
      </div>
    </Dialog>
  );
}
