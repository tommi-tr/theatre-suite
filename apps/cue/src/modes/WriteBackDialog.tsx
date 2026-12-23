import { useMemo, useState } from "react";
import { useT, type TFunc } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { writeChanges, type WriteResult } from "../lib/writeback";
import { fileChanges, suggested, toggleChange, type ChangeField, type CueOnly, type FileChange } from "../model/writeback";
import { useDoc } from "../store/doc";
import { useEvening } from "../store/evening";
import { useLibrary } from "../store/library";
import { useLink } from "../store/link";

const decimal = (v: number, digits: number) => v.toLocaleString(undefined, { maximumFractionDigits: digits });
const valueText = (field: ChangeField, v: number) => (field === "volume" ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${decimal(Math.abs(v), 1)} dB` : `${decimal(v, 2)} s`);

function fieldText(t: TFunc, f: ChangeField): string {
  switch (f) {
    case "volume":
      return t("Volume");
    case "audioFadeIn":
      return t("Fade in");
    case "audioFadeOut":
      return t("Fade out");
    case "lightFadeIn":
      return t("Fade in");
    case "lightFadeOut":
      return t("Fade out");
    case "lightDelay":
      return t("Delay");
  }
}

function onlyText(t: TFunc, c: CueOnly): string {
  switch (c.why) {
    case "audioDelay":
      return t("GO {number} · {item}: the wait before the sound (Diaframma has none)", { number: c.number, item: c.item });
    case "stopAll":
      return t("GO {number}: the fade of “stop every sound”", { number: c.number });
    case "noFadeOut":
      return t("GO {number} · {item}: the fade when it is stopped (this track does not end with a fade out)", { number: c.number, item: c.item });
  }
}

/** The changes Cue makes over the files of the show (to say if there is something to write). */
export function useFileChanges() {
  const gos = useDoc((s) => s.show?.gos);
  const baseline = useEvening((s) => s.baseline);
  const library = useLibrary((s) => s.library);
  return useMemo(() => fileChanges(baseline, gos ?? [], library), [baseline, gos, library]);
}

/** "Scrivi nei file": one tick per change, grouped by file, with the value now in the file and the new one. */
export function WriteBackDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { changes, cueOnly } = useFileChanges();
  const library = useLibrary((s) => s.library);
  const secondary = useLink((s) => s.info.role === "secondary");
  const [ticked, setTicked] = useState(() => suggested(changes));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WriteResult | null>(null);
  const chosen = changes.filter((c) => ticked.has(c.key));
  const files = [...new Set(changes.map((c) => c.ref.sourceId))].map((id) => ({ id, source: library.source(id), list: changes.filter((c) => c.ref.sourceId === id) }));
  const write = async () => {
    setBusy(true);
    const r = await writeChanges(t, chosen);
    setResult(r);
    setTicked(new Set());
    setBusy(false);
    if (!r.failed.length) onClose();
  };
  return (
    <Dialog
      title={t("Write in the files of Diaframma and Granvelo")}
      icon="save"
      width={680}
      onClose={onClose}
      closeLabel={t("Close")}
      description={t("The chosen values go into the files. Before writing, a copy of each file is kept in its versions. If a file is open in its app, open it again there afterwards.")}
      footer={
        <>
          <Button variant="ghost" onClick={() => setTicked(new Set())} disabled={busy || !ticked.size}>
            {t("Untick all")}
          </Button>
          <span className="ts-spacer" />
          <Button onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon="check" onClick={() => void write()} disabled={busy || !chosen.length || secondary}>
            {chosen.length === 1 ? t("Write 1 change") : t("Write {n} changes", { n: chosen.length })}
          </Button>
        </>
      }
    >
      <div className="cue-wb">
        {secondary ? <p className="cue-wb__warn">{t("This is the secondary computer: write from the primary, which has the original files.")}</p> : null}
        {result?.failed.map((f) => (
          <p key={f.file} className="cue-wb__warn" role="alert">
            <strong>{f.file}</strong> · {f.reason}
          </p>
        ))}
        {!changes.length ? <p className="cue-ctl__text">{t("Every value is already the one of the files.")}</p> : null}
        {files.map(({ id, source, list }) => (
          <fieldset key={id} className="cue-wb__file" disabled={busy || secondary}>
            <legend>{source?.absPath?.split(/[\\/]/).pop() ?? source?.title}</legend>
            {list.map((c) => (
              <Row key={c.key} change={c} on={ticked.has(c.key)} onToggle={(on) => setTicked((s) => toggleChange(s, c, changes, on))} />
            ))}
          </fieldset>
        ))}
        {cueOnly.length ? (
          <div className="cue-wb__only">
            <div className="ts-label">{t("These stay only in Cue")}</div>
            <ul>
              {cueOnly.map((c) => (
                <li key={c.key}>{onlyText(t, c)}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

function Row({ change: c, on, onToggle }: { change: FileChange; on: boolean; onToggle: (on: boolean) => void }) {
  const t = useT();
  return (
    <label className="cue-wb__row">
      <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />
      <span className="cue-wb__go">GO {c.number}</span>
      <span className="cue-wb__what">
        <span className="ts-ellipsis">
          <strong>{c.item}</strong> · {fieldText(t, c.field)}
        </span>
        {c.tonight || c.also.length ? (
          <span className="cue-wb__sub">
            {c.tonight ? <span className="cue-wb__tonight">{t("changed tonight")}</span> : null}
            {c.also.length ? <span>{t("changes GO {list} too", { list: c.also.join(", ") })}</span> : null}
          </span>
        ) : null}
      </span>
      <span className="cue-wb__values mono">
        {valueText(c.field, c.from)} → <strong>{valueText(c.field, c.to)}</strong>
      </span>
    </label>
  );
}
