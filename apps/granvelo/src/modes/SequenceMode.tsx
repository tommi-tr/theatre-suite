import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Button, Icon, Switch } from "@theatre-suite/ui";
import { DecimalInput } from "../common/DecimalInput";
import { fmtNum } from "../lib/format";
import { MAX_TRANSITION, moveInSequence, sequencePositions, setInSequence, setTransition } from "../model/sequence";
import { isMover } from "../model/universe";
import type { Fixture, Memory, Transition } from "../model/types";
import { useDoc } from "../store/doc";
import { useShow } from "../store/show";
import { useUi } from "../store/ui";
import { fromTheTop, switchMode } from "./show/actions";
import "./show/show.css";

/**
 * Sequenza, the page of the order of the show: the order of the memories in the show and, for each one, how the stage goes to it.
 * Everything is typed (seconds with one decimal); every change is one step of Undo. Memories left out of the sequence
 * stay in the show (Banco, Blind) and can be put back.
 */
export function SequenceMode() {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const focusId = useUi((s) => s.sequenceFocusId);
  const liveId = useShow((s) => s.show.liveId);
  const readyId = useShow((s) => s.show.readyId);
  // Every memory of the order, the skipped ones too (they keep their place, GO jumps over them).
  const seq = useMemo(() => doc.sequence.map((id) => doc.memories.find((m) => m.id === id)).filter((m): m is Memory => !!m), [doc]);
  const skip = useMemo(() => new Set(doc.skip ?? []), [doc]);
  const positions = useMemo(() => sequencePositions(doc), [doc]);
  const movers = useMemo(() => doc.fixtures.filter((f) => !f.unused && isMover(f)).sort((a, b) => a.number - b.number), [doc]);
  const out = useMemo(() => doc.memories.filter((m) => !doc.sequence.includes(m.id)).sort((a, b) => a.number - b.number), [doc]);
  const change = (recipe: Parameters<ReturnType<typeof useDoc.getState>["change"]>[0], key?: string) => useDoc.getState().change(recipe, key);

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`gv-seq-${focusId}`);
    el?.scrollIntoView({ block: "center" });
    el?.querySelector<HTMLInputElement>("input")?.focus();
  }, [focusId]);
  // Opened from the selector: nothing in particular to show.
  useEffect(() => () => useUi.getState().setSequenceFocus(null), []);

  // Drag a memory by its number on the left to another place in the order.
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ id: string; from: number; to: number } | null>(null);
  const targetIndex = (clientY: number): number => {
    const rows = [...(listRef.current?.children ?? [])] as HTMLElement[];
    let to = rows.length - 1;
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        to = k;
        break;
      }
    }
    return Math.max(0, to);
  };
  const dragStart = (e: PointerEvent<HTMLElement>, id: string, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, from: i, to: i });
  };
  const dragMove = (e: PointerEvent<HTMLElement>) => {
    if (!drag) return;
    const to = targetIndex(e.clientY);
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const dragEnd = () => {
    if (!drag) return;
    const { id, from, to } = drag;
    setDrag(null);
    if (to !== from) change((d) => moveInSequence(d, id, to - from));
  };

  const set = (m: Memory, patch: Partial<Transition>, key: string) => change((d) => setTransition(d, m.id, patch), `tr:${m.id}:${key}`);
  const name = (m: Memory) => m.label || t("Memory {n}", { n: m.number });

  return (
    <main className="gv-seqpage">
      <header className="gv-seqpage__head">
        <div>
          <h2>{t("Sequence")}</h2>
          <p>{t("The order of the show and how the stage goes to each memory. Up: time of the lights that come on or grow; Down: time of those that go off or dim; Delay: wait before starting. When Up and Down are the same it is a crossfade. Drag a memory by its number on the left to change the order.")}</p>
        </div>
        <Button
          icon="reset"
          title={t("The first memory becomes ready again and the clock of the evening starts again at the next GO. The stage does not change.")}
          onClick={() => fromTheTop(t)}
        >
          {t("From the top")}
        </Button>
      </header>
      {skip.size ? (
        <label className="gv-seq__count">
          <Switch
            checked={!!doc.settings.countSkipped}
            label={t("Count the skipped memories in the numbering")}
            onChange={(v) => change((d) => ({ ...d, settings: { ...d.settings, countSkipped: v || undefined } }))}
          />
          <span>{t("Count the skipped memories in the numbering")}</span>
        </label>
      ) : null}
      <div className="gv-seq">
        <div className="gv-seq__row gv-seq__row--head" aria-hidden>
          <span />
          <span>{t("Memory")}</span>
          <span>{t("Up")}</span>
          <span>{t("Down")}</span>
          <span>{t("Delay")}</span>
          <span>{t("Starts by itself")}</span>
          <span>{t("Moving heads in the dark")}</span>
          <span />
        </div>
        {seq.length === 0 ? (
          <div className="gv-emptypage">
            <p>{doc.memories.length ? t("No memories in the sequence yet.") : t("The sequence is made of memories, and there are none yet: make the first one in the Desk. Each new memory comes here by itself.")}</p>
            {doc.memories.length ? null : (
              <Button variant="primary" icon="bench" onClick={() => void switchMode(t, "desk")}>
                {t("Go to the Desk")}
              </Button>
            )}
          </div>
        ) : null}
        <ol className="gv-seq__list" ref={listRef} data-dragging={drag ? "" : undefined}>
          {seq.map((m, i) => (
            <li
              key={m.id}
              id={`gv-seq-${m.id}`}
              className="gv-seq__row"
              data-live={m.id === liveId ? "" : undefined}
              data-skipped={skip.has(m.id) ? "" : undefined}
              data-ready={m.id === readyId ? "" : undefined}
              data-focus={m.id === focusId ? "" : undefined}
              data-dragged={drag?.id === m.id ? "" : undefined}
              data-drop={drag && drag.to !== drag.from && drag.to === i ? (drag.to > drag.from ? "after" : "before") : undefined}
            >
              <span
                className="gv-seq__pos"
                title={t("Drag to change the order")}
                onPointerDown={(e) => dragStart(e, m.id, i)}
                onPointerMove={dragMove}
                onPointerUp={dragEnd}
                onPointerCancel={() => setDrag(null)}
              >
                <Icon name="grip" size={11} />
                {positions.get(m.id) ?? "–"}
              </span>
              <span className="gv-seq__name ts-ellipsis" title={name(m)}>
                <b>{m.number}</b> {name(m)}
                {skip.has(m.id) ? <span className="gv-seq__tag">{t("skipped")}</span> : null}
                {m.id === liveId ? <span className="gv-seq__tag gv-seq__tag--live">{t("on air")}</span> : m.id === readyId ? <span className="gv-seq__tag gv-seq__tag--ready">{t("ready")}</span> : null}
                {m.transition.fadeIn === m.transition.fadeOut ? (
                  <span className="gv-seq__xf" title={t("Up and Down are the same: a crossfade")}>
                    {t("crossfade")}
                  </span>
                ) : null}
              </span>
              <DecimalInput value={m.transition.fadeIn} min={0} max={MAX_TRANSITION} decimals={1} unit="s" label={t("Up (seconds) for memory {n}", { n: m.number })} onChange={(v) => set(m, { fadeIn: v }, "in")} />
              <DecimalInput value={m.transition.fadeOut} min={0} max={MAX_TRANSITION} decimals={1} unit="s" label={t("Down (seconds) for memory {n}", { n: m.number })} onChange={(v) => set(m, { fadeOut: v }, "out")} />
              <DecimalInput value={m.transition.delay} min={0} max={MAX_TRANSITION} decimals={1} unit="s" label={t("Delay (seconds) for memory {n}", { n: m.number })} onChange={(v) => set(m, { delay: v }, "delay")} />
              <span className="gv-seq__sw">
                <Switch checked={m.transition.autoFollow} label={t("Starts by itself: when the memory before it has finished, this one starts without GO (the delay is the wait)")} onChange={(v) => set(m, { autoFollow: v }, "auto")} />
              </span>
              <span className="gv-seq__sw">
                <Switch checked={m.transition.moveInDark} label={t("Moving heads change position only while they are dark")} onChange={(v) => set(m, { moveInDark: v }, "dark")} />
              </span>
              <span className="gv-seq__tools">
                <Button variant="ghost" iconOnly icon="arrowUp" disabled={i === 0} aria-label={t("Earlier in the show")} title={t("Earlier in the show")} onClick={() => change((d) => moveInSequence(d, m.id, -1))} />
                <Button variant="ghost" iconOnly icon="arrowDown" disabled={i === seq.length - 1} aria-label={t("Later in the show")} title={t("Later in the show")} onClick={() => change((d) => moveInSequence(d, m.id, 1))} />
                {skip.has(m.id) ? (
                  <Button variant="ghost" iconOnly icon="eye" aria-label={t("Play it again")} title={t("Play it again: GO no longer skips it")} onClick={() => change((d) => setInSequence(d, m.id, true))} />
                ) : (
                  <Button variant="ghost" iconOnly icon="eyeOff" aria-label={t("Skip it")} title={t("Skip it: it keeps its place, GO jumps over it (it stays in the show)")} onClick={() => change((d) => setInSequence(d, m.id, false))} />
                )}
              </span>
              {m.transition.moveInDark && movers.length ? <StayLit m={m} movers={movers} onChange={(ids) => set(m, { stayLit: ids }, "stay")} /> : null}
            </li>
          ))}
        </ol>
        {out.length ? (
          <>
            <div className="gv-seq__outhead">{t("Not in the order of the show")}</div>
            <ul className="gv-seq__out">
              {out.map((m) => (
                <li key={m.id} id={`gv-seq-${m.id}`}>
                  <span className="ts-ellipsis">
                    <b>{m.number}</b> {name(m)}
                  </span>
                  <Button variant="sm" icon="plus" onClick={() => change((d) => setInSequence(d, m.id, true))}>
                    {t("Put back at the end")}
                  </Button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="ts-muted gv-seq__note">
          <Icon name="info" size={13} /> {t("New memories take the default crossfade of the Settings ({s} s).", { s: fmtNum(doc.settings.defaultCrossfade, lang, 1) })}
        </p>
      </div>
    </main>
  );
}

/** With "moving heads in the dark": which heads stay lit and move in view (the others go dark to move). */
function StayLit({ m, movers, onChange }: { m: Memory; movers: Fixture[]; onChange: (ids: string[]) => void }) {
  const t = useT();
  const stay = new Set(m.transition.stayLit ?? []);
  const toggle = (id: string) => onChange(stay.has(id) ? [...stay].filter((x) => x !== id) : [...stay, id]);
  return (
    <div className="gv-seq__stay">
      <span className="ts-muted">{t("Moving heads that stay lit and move in view (the others go dark, move, come back):")}</span>
      {movers.map((f) => (
        <button key={f.id} type="button" className="gv-seq__chip" aria-pressed={stay.has(f.id)} onClick={() => toggle(f.id)}>
          <b>{f.number}</b> {f.name}
        </button>
      ))}
    </div>
  );
}
