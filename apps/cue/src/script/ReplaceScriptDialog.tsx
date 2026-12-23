import { useMemo, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { lineText, type LineChange } from "../bardo/lines";
import { applyReplace, cancelReplace, toCheck, useReplacePlan, type ReplacePlan, type ReplaceRow } from "../lib/script";

const snippet = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * "Sostituisci copione": before anything changes, one row per anchor (note, GO) with where it was and where it
 * is found in the new script. Sure ones are ticked; uncertain ones are amber and unticked until the user ticks
 * them (or picks another place); anchors not found stay where they were (page and height). With a Bardo script it also
 * shows the lines rewritten, added and removed, and the anchors on them come first.
 */
export function ReplaceScriptDialog() {
  const plan = useReplacePlan((s) => s.plan);
  return plan ? <ReplaceDialog key={plan.picked.staged} plan={plan} /> : null;
}

function ReplaceDialog({ plan }: { plan: ReplacePlan }) {
  const t = useT();
  const [rows, setRows] = useState<ReplaceRow[]>(plan.rows);
  const [busy, setBusy] = useState(false);
  const other = rows.filter(toCheck).length;
  const checked = rows.filter((r) => r.checked).length;
  const update = (i: number, patch: Partial<ReplaceRow>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const onlySure = rows.every((r) => !r.checked || (r.relocation.status === "sure" && !r.relocation.why));
  const about = { name: plan.picked.fileName, n: plan.picked.doc.numPages, old: plan.oldPages };
  const byLine = plan.changes !== null;
  const row = (r: ReplaceRow, i: number) => <AnchorRow key={`${r.owner.kind}:${r.owner.id}`} row={r} pages={plan.picked.doc.numPages} onChange={(patch) => update(i, patch)} />;
  const all = rows.map((r, i) => [r, i] as const);
  const still = all.filter(([r]) => !toCheck(r));
  return (
    <Dialog
      title={plan.update ? t("Update the script") : t("Replace the script")}
      icon="pages"
      width={720}
      closeLabel={t("Close")}
      onClose={() => cancelReplace(plan)}
      description={
        byLine
          ? t("{name} · {n} pages (before: {old}). Notes and GOs stay on their line: check only the ones on lines that changed.", about)
          : t("{name} · {n} pages (before: {old}). Notes and GOs are looked for in the new script by their text: check them before applying.", about)
      }
      footer={
        <>
          <span className="ts-muted cue-replace__sum">{t("{sure} sure · {other} to check", { sure: rows.length - other, other })}</span>
          <span className="ts-spacer" />
          <Button onClick={() => cancelReplace(plan)} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button
            variant="primary"
            icon="check"
            onClick={() => {
              setBusy(true);
              void applyReplace(t, { ...plan, rows });
            }}
            disabled={busy}
          >
            {!rows.length ? t("Update the script") : onlySure && checked ? t("Apply {n} sure anchors", { n: checked }) : t("Apply {n} anchors", { n: checked })}
          </Button>
        </>
      }
    >
      <div className="cue-replace">
        {plan.changes ? <Changes changes={plan.changes} /> : null}
        {byLine ? (
          <>
            {other ? <div className="ts-label">{t("Notes and GOs to check")}</div> : null}
            {all.filter(([r]) => toCheck(r)).map(([r, i]) => row(r, i))}
            {still.length ? (
              <details className="cue-replace__still">
                <summary>{still.length === 1 ? t("1 note or GO stays on its line") : t("{n} notes and GOs stay on their line", { n: still.length })}</summary>
                {still.map(([r, i]) => row(r, i))}
              </details>
            ) : null}
          </>
        ) : (
          all.map(([r, i]) => row(r, i))
        )}
      </div>
      <p className="ts-muted cue-replace__note">
        {byLine ? t("Unticked ones keep their page and height, which in the new pages may be another line.") : t("Unticked anchors keep their page and height. The new PDF is saved in the show file at the next save.")}
      </p>
    </Dialog>
  );
}

/** What changed in the Bardo script. */
function Changes({ changes }: { changes: LineChange[] }) {
  const t = useT();
  const count = useMemo(() => (kind: LineChange["kind"]) => changes.filter((c) => c.kind === kind).length, [changes]);
  if (!changes.length) return <p className="cue-replace__nochange">{t("The lines are the same: only the layout or other details changed.")}</p>;
  const parts = [
    count("changed") ? t("{n} rewritten", { n: count("changed") }) : "",
    count("added") ? t("{n} added", { n: count("added") }) : "",
    count("removed") ? t("{n} removed", { n: count("removed") }) : "",
  ].filter(Boolean);
  return (
    <details className="cue-replace__changes" open={changes.length <= 6}>
      <summary>
        {t("Lines of the script:")} {parts.join(" · ")}
      </summary>
      <ul>
        {changes.map((c, i) => (
          <li key={i} data-kind={c.kind}>
            <span className="cue-replace__sign" aria-label={c.kind === "added" ? t("Added") : c.kind === "removed" ? t("Removed") : t("Rewritten")}>
              {c.kind === "added" ? "+" : c.kind === "removed" ? "−" : "~"}
            </span>
            <span className="cue-replace__change">
              {c.old ? <del>{snippet(lineText(c.old), 160)}</del> : null}
              {c.kind === "removed" ? <del>{snippet(lineText(c.line), 160)}</del> : <span>{snippet(lineText(c.line), 160)}</span>}
            </span>
            <span className="mono ts-muted">{c.kind === "removed" ? "" : t("p. {n}", { n: c.line.page })}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function AnchorRow({ row: r, pages, onChange }: { row: ReplaceRow; pages: number; onChange: (patch: Partial<ReplaceRow>) => void }) {
  const t = useT();
  const cand = r.relocation.candidates[r.choice];
  const { status, why } = r.relocation;
  const state = status === "sure" && why ? "unsure" : status;
  return (
    <label className="cue-replace__row" data-state={state} data-checked={r.checked ? "" : undefined}>
      <input type="checkbox" checked={r.checked} disabled={!cand} onChange={(e) => onChange({ checked: e.target.checked })} />
      <span className="cue-replace__what">
        <span className="cue-replace__kind">{r.owner.kind === "note" ? t("Note") : r.owner.kind === "go" ? r.label : t("Speed zone")}</span>
        {r.owner.kind === "note" ? <span className="cue-replace__label">{snippet(r.label || t("Empty note"), 60)}</span> : null}
        <span className="cue-replace__quote">“{snippet(r.old.quote || t("(no text at this point)"))}”</span>
      </span>
      <span className="cue-replace__where">
        <span className="mono">{t("p. {n}", { n: r.old.page })}</span>
        <span className="cue-replace__arrow">→</span>
        {cand ? (
          r.relocation.candidates.length > 1 && status !== "sure" ? (
            <select className="ts-select cue-replace__pick" value={r.choice} onChange={(e) => onChange({ choice: Number(e.target.value), checked: true })} onClick={(e) => e.stopPropagation()}>
              {r.relocation.candidates.map((c, k) => (
                <option key={k} value={k}>
                  {t("p. {n}", { n: c.anchor.page })} · {why === "removed" && k === 0 ? t("line before") : `${Math.round(c.score * 100)}%`}
                </option>
              ))}
            </select>
          ) : (
            <span className="mono">{t("p. {n}", { n: cand.anchor.page })}</span>
          )
        ) : (
          <span className="mono">{t("p. {n}", { n: Math.min(r.old.page, pages) })}</span>
        )}
      </span>
      <span className="cue-replace__state">
        <span className={`ts-dot ${state === "sure" ? "ts-dot--go" : "ts-dot--sb"}`} />
        {why === "changed"
          ? t("Line rewritten: check")
          : why === "removed" && cand
            ? t("Line removed: goes after the one before")
            : status === "sure"
              ? t("Found")
              : status === "unsure"
                ? t("Uncertain: check")
                : t("Not found: stays where it was")}
      </span>
    </label>
  );
}
