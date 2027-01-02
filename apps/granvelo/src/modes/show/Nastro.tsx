import { memo, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLang, useT, type TFunc } from "@theatre-suite/core";
import { Icon } from "@theatre-suite/ui";
import { StageView2D } from "../../stage";
import { isDynamic, memoryPicture } from "@theatre-suite/show-files/granvelo/dynamic";
import { sequenceMemories } from "../../model/sequence";
import { fadeElapsed, fadeProgress, type ShowFade } from "../../model/show";
import type { GranveloDoc, Memory } from "../../model/types";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { useShow } from "../../store/show";
import { transitionParts } from "../transitionText";
import { lockedSays, openSequence, showAction } from "./actions";

/**
 * "Nastro": the strip of the Show. From the left: the memory on air (green), the transition box (fills while the
 * transition runs), the memory ready for the next GO (amber), then the following ones, smaller and fading to the right.
 * On GO the strip slides left in the time of the transition (back: right); Pausa stops it where it is.
 *
 * Every card moves by exactly one place, all in the same direction, so two cards can never meet. When the strip is not
 * one step away from what it showed (another memory was made ready, "From the top"…) nothing moves: the cards are at
 * their place and the running transition fills its box between the first two (`stripStep`).
 */

/** Slot sizes in pixels (the strip is laid out here so that every card can move from its old slot to its new one). */
const LIVE_W = 250;
const TRANS_W = 196;
const READY_W = 216;
const NEXT_W = 150;
const GAP = 10;
const FOLLOWING = 6;

/** The places the strip slides by during a transition: 1 = GO, −1 = Indietro, 0 = it stays still. */
export function stripStep(fade: Pick<ShowFade, "fromId" | "toId" | "back"> | null, readyId: string | null, sequence: readonly string[]): -1 | 0 | 1 {
  if (!fade) return 0;
  if (fade.back) return readyId === fade.fromId ? -1 : 0;
  return readyId === (sequence[sequence.indexOf(fade.toId) + 1] ?? null) ? 1 : 0;
}

/** Rank in the strip: −1 before the live one (gone), 0 live, 1 ready, 2… the following ones. */
function slot(rank: number): { x: number; w: number } {
  if (rank < 0) return { x: -(LIVE_W + GAP), w: LIVE_W };
  if (rank === 0) return { x: 0, w: LIVE_W };
  if (rank === 1) return { x: LIVE_W + TRANS_W + 2 * GAP, w: READY_W };
  return { x: LIVE_W + TRANS_W + READY_W + 3 * GAP + (rank - 2) * (NEXT_W + GAP), w: NEXT_W };
}

const title = (t: TFunc, m: Pick<Memory, "number" | "label">) => m.label || t("Memory {n}", { n: m.number });

/** Minutes:seconds (or h:mm:ss). */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** The current time, refreshed every `ms` while `on` (for elapsed times and bars). */
export function useNow(ms: number, on = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms, on]);
  return now;
}

const fadeElapsedNow = (f: ShowFade) => fadeElapsed(f, Date.now());

/** `live`: the memory on air, which shows the lights as they change, in a transition and in a dynamic memory. */
const Thumb = memo(function Thumb({ doc, m, live = false }: { doc: GranveloDoc; m: Memory; live?: boolean }) {
  const saved = useMemo(() => memoryPicture(doc, m), [doc.fixtures, m.state, m.code]);
  const fading = useOutput((s) => (live && (s.live.fade.active || isDynamic(m)) ? s.under : null));
  const values = fading ?? saved;
  const stageDoc = useMemo(() => ({ stage: doc.stage, trusses: doc.trusses, fixtures: doc.fixtures, scenery: doc.scenery }), [doc.stage, doc.trusses, doc.fixtures, doc.scenery]);
  return (
    <span className="gv-stagebox gv-nastro__thumb" aria-hidden>
      <StageView2D doc={stageDoc} view="plan" values={values} scenery={m.scenery} compact />
    </span>
  );
});

export function Nastro() {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const st = useShow((s) => s.show);
  const locked = useShow((s) => s.locked);
  const seq = useMemo(() => sequenceMemories(doc), [doc]);
  const byId = useMemo(() => new Map(doc.memories.map((m) => [m.id, m])), [doc.memories]);
  const fade = st.fade;
  const running = !!fade && fade.pausedAt === null;
  const now = useNow(running ? 50 : 1000);
  const live = st.liveId ? byId.get(st.liveId) : undefined;
  const ready = st.readyId ? byId.get(st.readyId) : undefined;
  const progress = fadeProgress(fade, now);

  // What the strip shows now: live, ready, following (a memory may be there twice: on air and again later on).
  const after = (id: string | null | undefined, n: number) => {
    const i = id ? seq.findIndex((m) => m.id === id) : -1;
    return i >= 0 ? seq.slice(i + 1, i + 1 + n).map((m) => m.id) : [];
  };
  const shown: Array<string | null> = [st.liveId, st.readyId, ...after(st.readyId, FOLLOWING)];
  const step = stripStep(fade, st.readyId, seq.map((m) => m.id));
  const gone = step === 1 ? fade!.fromId : null;

  // Every card moves from its old slot to its new one in the time of the transition (Pausa stops it). The start is
  // taken once, when the transition starts (or when the Show is opened during one), so the strip is where the lights are.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const startOffset = useMemo(() => (fade ? Math.min(fade.durationMs, fadeElapsedNow(fade)) : 0), [fade?.toId, fade?.startedAt]);
  const motion = (rank: number): CSSProperties => {
    // The one leaving goes as far as the transition box that follows it, which would otherwise run over it.
    const to = rank < 0 ? { x: -(LIVE_W + TRANS_W + 2 * GAP), w: LIVE_W } : slot(rank);
    const base: CSSProperties = { left: to.x, width: to.w };
    if (!fade || !step) return base;
    const from = slot(rank + step);
    return {
      ...base,
      ["--gv-dx" as string]: `${from.x - to.x}px`,
      ["--gv-w0" as string]: `${from.w}px`,
      animationName: "gv-nastro-move",
      animationDuration: `${Math.max(1, fade.durationMs)}ms`,
      animationDelay: `-${startOffset}ms`,
      animationPlayState: fade.pausedAt !== null ? "paused" : "running",
    };
  };
  const moveKey = fade ? `:${fade.startedAt}` : "";

  const choose = (m: Memory) => {
    if (lockedSays(t)) return;
    showAction(t, { type: "setReady", id: m.id });
  };
  const edit = (m: Memory | undefined) => {
    if (lockedSays(t)) return;
    openSequence(t, m?.id ?? null);
  };

  const card = (m: Memory, rank: number) => {
    const role = rank === 0 ? "live" : rank === 1 ? "ready" : rank < 0 ? "past" : "next";
    if (role === "past")
      return (
        <div key={rank + moveKey} className="gv-nastro__box gv-nastro__card" style={{ ...motion(rank), opacity: 0.6 }} aria-hidden>
          <Thumb doc={doc} m={m} />
          <span className="gv-nastro__name ts-ellipsis">
            <b>{m.number}</b> {title(t, m)}
          </span>
        </div>
      );
    if (role === "next")
      return (
        <button
          key={rank + moveKey}
          type="button"
          className="gv-nastro__next gv-nastro__card"
          style={{ ...motion(rank), opacity: Math.max(0.25, 0.9 - (rank - 2) * 0.14) }}
          disabled={locked}
          title={locked ? undefined : t("Make it the next memory")}
          onClick={() => choose(m)}
        >
          <span className="gv-nastro__name ts-ellipsis">
            <b>{m.number}</b> {title(t, m)}
          </span>
          <span className="gv-nastro__meta ts-ellipsis">{transitionParts(t, lang, m.transition).main}</span>
        </button>
      );
    return (
      <div key={rank + moveKey} className={`gv-nastro__box gv-nastro__card gv-nastro__box--${role}`} style={motion(rank)} aria-live={role === "live" ? "polite" : undefined}>
        {role === "live" ? (
          <span className="gv-nastro__tag gv-nastro__tag--live">
            <span className="ts-dot ts-dot--go" />
            {t("ON AIR")}
            {st.liveSince !== null ? <span className="gv-nastro__since">{t("for {time}", { time: clock(now - st.liveSince) })}</span> : null}
          </span>
        ) : (
          <span className="gv-nastro__tag gv-nastro__tag--ready">
            <span className="ts-dot ts-dot--sb" />
            {t("READY")}
            <span className="gv-nastro__since">{t("at the next GO")}</span>
          </span>
        )}
        <Thumb doc={doc} m={m} live={role === "live"} />
        <span className="gv-nastro__name ts-ellipsis" title={title(t, m)}>
          <b>{m.number}</b> {title(t, m)}
        </span>
      </div>
    );
  };

  /**
   * A transition box between two cards. While the strip moves, the running one travels with the memory it brings on
   * stage (it slides out on the left as it fills; on Indietro it opens between the two), and the box of the next GO
   * opens between the new live and ready cards (on Indietro, the old one closes): nothing ever covers the cards.
   */
  const tMove = (x0: number, w0: number, x1: number, w1: number, kind: "travel" | "open" | "close" = "travel"): CSSProperties => {
    if (!fade || (x0 === x1 && w0 === w1)) return { left: x1, width: w1 };
    // A box that opens or closes is only seen when it is (nearly) open: a half-open one would squeeze its text, also while paused.
    const names = kind === "travel" ? "gv-nastro-move" : `gv-nastro-move, gv-nastro-${kind}`;
    const rep = (v: string) => (kind === "travel" ? v : `${v}, ${v}`);
    return {
      left: x1,
      width: w1,
      ["--gv-dx" as string]: `${x0 - x1}px`,
      ["--gv-w0" as string]: `${w0}px`,
      animationName: names,
      animationDuration: rep(`${Math.max(1, fade.durationMs)}ms`),
      animationDelay: rep(`-${startOffset}ms`),
      animationPlayState: rep(fade.pausedAt !== null ? "paused" : "running"),
    };
  };
  const transBox = (m: Memory | undefined, isRunning: boolean, style: CSSProperties, key: string) => {
    const parts = m ? transitionParts(t, lang, m.transition) : null;
    const paused = isRunning && fade?.pausedAt != null;
    return (
      <div key={key + moveKey} className="gv-nastro__trans gv-nastro__card" style={style} data-paused={paused ? "" : undefined} data-running={isRunning ? "" : undefined}>
        <div className="gv-nastro__trin">
          {parts ? (
            <>
              <span className="gv-nastro__trmain">{parts.main}</span>
              <span className="gv-nastro__bar" role={isRunning ? "progressbar" : undefined} aria-valuemin={0} aria-valuemax={100} aria-valuenow={isRunning ? Math.round(progress * 100) : undefined} aria-label={t("Transition")}>
                <span style={{ width: `${(isRunning ? progress : 0) * 100}%` }} />
              </span>
              <span className="gv-nastro__trstate">{isRunning ? (paused ? t("PAUSED · P to go on") : t("in progress · {p} %", { p: Math.round(progress * 100) })) : t("at the next GO")}</span>
              <span className="gv-nastro__trextra" title={parts.extra.join(" · ")}>
                {parts.extra.length ? parts.extra.join(" · ") : t("no delay, no options")}
              </span>
              {!locked && m ? (
                <button type="button" className="gv-nastro__edit" onClick={() => edit(m)} title={t("Change the transition")} aria-label={t("Change the transition")}>
                  <Icon name="pencil" size={13} />
                </button>
              ) : null}
            </>
          ) : (
            <span className="gv-nastro__trstate">{t("No transition")}</span>
          )}
        </div>
      </div>
    );
  };

  const goneMemory = gone ? byId.get(gone) : undefined;
  return (
    <section className="gv-nastro" aria-label={t("Sequence")} data-locked={locked ? "" : undefined}>
      <div className="gv-nastro__track">
        {goneMemory ? card(goneMemory, -1) : null}
        {live ? (
          card(live, 0)
        ) : (
          <div className="gv-nastro__box gv-nastro__card gv-nastro__box--live" style={{ left: 0, width: LIVE_W }}>
            <span className="gv-nastro__tag gv-nastro__tag--live">
              <span className="ts-dot ts-dot--go" />
              {t("ON AIR")}
            </span>
            <span className="gv-nastro__empty">{t("Nothing called yet: press GO to start.")}</span>
          </div>
        )}
        {ready ? (
          card(ready, 1)
        ) : (
          <div className="gv-nastro__box gv-nastro__card gv-nastro__box--ready" style={{ left: slot(1).x, width: READY_W }}>
            <span className="gv-nastro__tag gv-nastro__tag--ready">
              <span className="ts-dot ts-dot--sb" />
              {t("READY")}
            </span>
            <span className="gv-nastro__empty">{seq.length ? t("End of the sequence: no more memories.") : t("The sequence is empty.")}</span>
          </div>
        )}
        {shown.slice(2).map((id, i) => {
          const m = id ? byId.get(id) : undefined;
          return m ? card(m, i + 2) : null;
        })}

        {fade && !step ? (
          transBox(byId.get(fade.toId), true, { left: LIVE_W + GAP, width: TRANS_W }, "still")
        ) : fade ? (
          <>
            {transBox(byId.get(fade.toId), true, fade.back ? tMove(0, 0, LIVE_W + GAP, TRANS_W) : tMove(LIVE_W + GAP, TRANS_W, -(TRANS_W + GAP), TRANS_W), "run")}
            {fade.back
              ? transBox(byId.get(after(fade.fromId, 1)[0] ?? ""), false, tMove(LIVE_W + GAP, TRANS_W, slot(2).x - GAP, 0, "close"), "old")
              : transBox(ready, false, tMove(slot(1).x + READY_W + GAP, 0, LIVE_W + GAP, TRANS_W, "open"), "next")}
          </>
        ) : (
          transBox(ready, false, { left: LIVE_W + GAP, width: TRANS_W }, "idle")
        )}
      </div>
    </section>
  );
}
