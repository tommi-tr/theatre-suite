import { useEffect, useRef } from "react";
import { formatTime, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { onAir } from "../lib/decks";
import { effectiveIn, effectiveOut, trackDuration, useDoc } from "../state/doc";
import { DECK_NAMES, useConsole } from "../state/decks";
import { loadTrack } from "../state/consoleActions";
import { noSpace } from "./Deck";

/** The cue list as Show mode has it. Here it is only read: tracks go from it to the decks. */
export function ConsoleList({ decks, numbers, selected, onSelect, onDrag }: { decks: number; numbers: Map<string, number>; selected: string | null; onSelect: (id: string) => void; onDrag: (id: string, e: React.PointerEvent<HTMLElement>) => void }) {
  const t = useT();
  const tracks = useDoc((s) => s.tracks);
  const infos = useDoc((s) => s.infos);
  const missing = useDoc((s) => s.missing);
  const locked = useDoc((s) => s.locked);
  const voices = useDoc((s) => s.live.voices);
  const slots = useConsole((s) => s.slots);
  // Only what changes the chips, not every position of every deck.
  const states = useConsole((s) => s.live.decks.map((d) => (onAir(d) ? "g" : d.private ? "p" : d.pausedByAll ? "h" : "-")).join(""));
  const list = tracks.filter((x) => !x.hidden && x.file);
  const letters = DECK_NAMES.slice(0, decks);

  // What comes next: the first track, after the last one put on a deck, that is not on a deck yet.
  const on = new Map<string, number[]>();
  slots.forEach((s, i) => s?.trackId && on.set(s.trackId, [...(on.get(s.trackId) ?? []), i]));
  const lastOn = list.reduce((m, x, i) => (on.has(x.id) ? i : m), -1);
  const next = list.slice(lastOn + 1).find((x) => !on.has(x.id) && !missing[x.id])?.id ?? null;

  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) ref.current?.querySelector(`[data-ctrack="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  return (
    <div className="df-clist" ref={ref} role="listbox" aria-label={t("Cue list")}>
      {list.length ? (
        list.map((tr) => {
          const here = on.get(tr.id) ?? [];
          const air = here.some((i) => states[i] === "g");
          const inShow = voices.some((v) => v.trackId === tr.id);
          const dur = trackDuration(tr, infos);
          const out = effectiveOut(tr, dur);
          return (
            <div
              key={tr.id}
              data-ctrack={tr.id}
              role="option"
              aria-selected={selected === tr.id}
              className={["df-crow", air ? "df-crow--air" : here.length ? "df-crow--on" : "", selected === tr.id ? "df-crow--sel" : ""].join(" ")}
              onClick={() => onSelect(tr.id)}
              onDoubleClick={(e) => !(e.target as HTMLElement).closest("button") && loadTrack(t, tr.id)}
              onPointerDown={(e) => !locked && !missing[tr.id] && !(e.target as HTMLElement).closest("button") && onDrag(tr.id, e)}
            >
              <span className="df-crow__n mono">{numbers.get(tr.id) ?? "–"}</span>
              <span className="df-crow__name ts-ellipsis">{tr.file!.name}</span>
              <span className="df-crow__chips">
                {missing[tr.id] ? (
                  <span className="ts-pill ts-pill--stop">{t("NOT FOUND")}</span>
                ) : null}
                {inShow ? (
                  <span className="ts-pill ts-pill--go">
                    <Icon name="curtain" size={9} />
                    {t("SHOW")}
                  </span>
                ) : null}
                {tr.id === next ? <span className="ts-pill ts-pill--sb">{t("NEXT")}</span> : null}
              </span>
              <span className="df-crow__time mono">{formatTime(out !== null ? out - effectiveIn(tr) : dur)}</span>
              <span className="df-crow__load">
                {letters.map((l, i) => (
                  <Button
                    key={l}
                    variant="sm"
                    className={here.includes(i) ? (states[i] === "g" ? "df-loadbtn df-loadbtn--air" : "df-loadbtn df-loadbtn--on") : "df-loadbtn"}
                    disabled={locked || !!missing[tr.id]}
                    title={here.includes(i) ? t("On deck {deck} · click: load it again as it is in the cue list", { deck: l }) : t("Load on deck {deck}", { deck: l })}
                    aria-label={t("Load on deck {deck}", { deck: l })}
                    onClick={() => loadTrack(t, tr.id, i)}
                    onKeyDown={noSpace}
                  >
                    {l}
                  </Button>
                ))}
              </span>
            </div>
          );
        })
      ) : (
        <div className="df-empty">{t("The cue list is empty. Open one, add tracks in Show mode, or open an audio file on a deck.")}</div>
      )}
    </div>
  );
}
