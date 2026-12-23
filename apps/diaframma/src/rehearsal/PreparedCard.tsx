import { useMemo } from "react";
import { basename, formatTime, useT } from "@theatre-suite/core";
import { Button, Icon, NumberField, Range } from "@theatre-suite/ui";
import { LevelMeter } from "../common/Meter";
import type { RhOutput } from "../lib/api";
import type { ToneSet } from "../lib/tone";
import { usePlayerDecks } from "../state/decks";
import { useDoc } from "../state/doc";
import { patchPrepared, removePrepared, retryPrepared, rewindPrepared, seekPrepared, sourceId, togglePrepared, usePrepared } from "../state/prepared";
import type { PreparedSource } from "../state/settings";
import { wavePath } from "../show/WaveEditor";
import { EqButton } from "../tone/TonePanel";

const pctText = (v: number) => `${Math.round(v * 100)}%`;
export const pctParse = (x: string) => {
  const n = Number(x.replace(",", ".").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n / 100 : null;
};

/** An audio file opened in Diaframma: everything can be changed, while it plays too. */
export function PreparedCard({
  p,
  outputs,
  output,
  spectrum,
  onSpectrum,
  onRoute,
  onStar,
  onStartDrag,
  dragging,
}: {
  p: PreparedSource;
  outputs: RhOutput[];
  output: RhOutput | null;
  spectrum: number[] | null;
  onSpectrum: (deck: number | null) => void;
  onRoute: (o: RhOutput) => void;
  onStar: () => void;
  onStartDrag: (e: React.PointerEvent<HTMLElement>) => void;
  dragging: boolean;
}) {
  const t = useT();
  const deck = usePrepared((s) => s.deck[p.id]);
  const failed = usePrepared((s) => !!s.failed[p.id]);
  const live = usePlayerDecks((s) => (deck === undefined ? null : s.live.decks[deck] ?? null));
  const loading = usePlayerDecks((s) => (deck === undefined ? false : !!s.slots[deck]?.loading));
  const info = useDoc((s) => s.infos[p.path]);
  const peaks = info && typeof info === "object" ? info.peaks : null;
  const name = basename(p.path);
  const dur = live?.duration || (info && typeof info === "object" ? info.durationSec : 0);
  const pos = live?.pos ?? 0;
  const BARS = 110;
  const split = dur ? Math.round(Math.min(1, pos / dur) * BARS) : 0;
  const played = useMemo(() => (peaks && split ? wavePath(peaks, BARS, 0, split) : ""), [peaks, split]);
  const rest = useMemo(() => (peaks ? wavePath(peaks, BARS, split, BARS) : ""), [peaks, split]);
  const playing = !!live?.playing;
  const held = !!live?.pausedByAll;
  const lostOutput = p.params.output !== null && !outputs.some((o) => o.name === p.params.output);
  const speed = p.params.speed;
  const setSpeed = (v: number) => patchPrepared(p.id, {}, { speed: Math.max(0.5, Math.min(1.5, Math.round(v * 100) / 100)) });
  const tone = (patch: Partial<ToneSet>) => Object.keys(patch).length && patchPrepared(p.id, {}, patch);
  const paused = held || (!playing && pos > 0.05);
  return (
    <div className={["df-source df-source--file", playing ? "df-source--playing" : paused ? "df-source--paused" : ""].join(" ")} data-source-id={sourceId(p.id)}>
      <div className="df-source__head">
        <label className="df-tick" title={t("Ticked: starts together with the others")}>
          <input type="checkbox" checked={p.group} aria-label={t("“{name}” starts together with the others", { name })} onChange={(e) => patchPrepared(p.id, { group: e.currentTarget.checked })} />
        </label>
        <div className="ts-ellipsis" style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600 }} title={p.path}>
          {name}
        </div>
        {failed || loading || playing || paused ? <span className={failed ? "ts-pill ts-pill--stop" : playing ? "ts-pill ts-pill--go" : paused ? "ts-pill ts-pill--sb" : "ts-pill"} style={{ height: 18 }}>
          {failed ? t("NOT FOUND") : loading ? t("LOADING") : playing ? t("PLAYING") : t("PAUSED")}
        </span> : null}
        <Button variant="sm" iconOnly icon="x" aria-label={t("Remove")} title={t("Remove from the prepared sources (the file stays where it is)")} onClick={() => removePrepared(p.id)} />
      </div>
      <div
        className="df-filewave"
        title={t("Click to move the play position")}
        onClick={(e) => {
          if (!dur) return;
          const r = e.currentTarget.getBoundingClientRect();
          seekPrepared(p.id, ((e.clientX - r.left) / r.width) * dur);
        }}
      >
        <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">
          <path d={played} stroke="var(--go)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
          <path d={rest} stroke="var(--wave-hi)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
        </svg>
        {dur ? <i style={{ left: `${Math.min(100, (pos / dur) * 100)}%` }} /> : null}
        {failed ? <span>{t("The file cannot be read. Is the disk or the USB stick connected?")}</span> : !peaks ? <span>{info === "error" ? t("The waveform is not available") : t("Reading the file…")}</span> : null}
      </div>
      <div className="df-source__controls">
        <Button variant="sm" iconOnly icon="prevF" aria-label={t("Back to the start")} title={t("Back to the start")} disabled={!live} onClick={() => (playing ? seekPrepared(p.id, 0) : rewindPrepared([p.id]))} />
        {failed ? (
          <Button variant="sm" icon="reset" onClick={() => retryPrepared(p.id)}>
            {t("Try again")}
          </Button>
        ) : (
          <Button variant="sm" icon={playing ? "pauseF" : "playF"} disabled={loading} onClick={() => togglePrepared(p.id)}>
            {playing ? t("Pause") : t("Play")}
          </Button>
        )}
        <Button variant="sm" iconOnly icon="repeat" on={p.loop} aria-pressed={p.loop} aria-label={t("Loop")} title={t("Repeats the whole file")} onClick={() => patchPrepared(p.id, { loop: !p.loop })} />
        <EqButton className="df-source__eq" short value={p.params} spectrum={spectrum} onChange={tone} onOpen={(open) => onSpectrum(open && deck !== undefined ? deck : null)} />
        <span className="ts-spacer" />
        <Button variant="sm" iconOnly icon="star" aria-label={t("Add to favorites")} title={t("Add to favorites")} onClick={onStar} />
      </div>
      <div className="df-source__meter">
        <LevelMeter peaks={live?.peak ?? [0, 0]} vertical={false} />
        <span className="mono">
          {formatTime(pos)} / {formatTime(dur)}
        </span>
      </div>
      <div className="df-srcrow">
        <Icon name="volume" size={13} />
        <span className="df-srcrow__label">{t("Volume")}</span>
        <Range label={t("Volume of {name}", { name })} value={Math.round(p.level * 100)} min={0} max={100} width={0} onChange={(v) => patchPrepared(p.id, { level: v / 100 })} />
        <NumberField className="mono df-srcrow__val" value={p.level} text={pctText(p.level)} label={t("Volume of {name}", { name })} parse={pctParse} min={0} max={1} onCommit={(level) => patchPrepared(p.id, { level })} />
        <button type="button" className="df-srcrow__reset" disabled={Math.round(p.level * 100) === 100} onClick={() => patchPrepared(p.id, { level: 1 })} title={t("Back to 100%")}>
          100
        </button>
      </div>
      <div className="df-srcrow">
        <Icon name="gauge" size={13} />
        <span className="df-srcrow__label">{t("Speed")}</span>
        <Range label={t("Speed of {name}", { name })} value={Math.round(speed * 100)} min={50} max={150} width={0} onChange={(v) => setSpeed(v / 100)} />
        <NumberField className="mono df-srcrow__val" value={speed} text={pctText(speed)} label={t("Speed of {name}", { name })} parse={pctParse} min={0.5} max={1.5} onCommit={setSpeed} />
        <button type="button" className="df-srcrow__reset" disabled={Math.round(speed * 100) === 100} onClick={() => setSpeed(1)} title={t("Back to 100%")}>
          100
        </button>
      </div>
      <label className="df-srcrow df-srcrow--check" title={t("On: only the speed changes. Off: the voice gets lower or higher, like a record")}>
        <input type="checkbox" checked={p.params.keepPitch} onChange={(e) => patchPrepared(p.id, {}, { keepPitch: e.currentTarget.checked })} />
        {t("Keep pitch when the speed changes")}
      </label>
      <div className="df-srcrow">
        <Icon name={lostOutput ? "alert" : "speaker"} size={13} color={lostOutput ? "var(--stop)" : undefined} />
        <span className="df-srcrow__label">{t("Output")}</span>
        <select
          className="ts-select df-srcrow__select"
          aria-label={t("Output of {name}", { name })}
          title={lostOutput ? t("This output is not connected: choose another one") : undefined}
          value={lostOutput ? "lost" : output?.id ?? ""}
          onChange={(e) => {
            const o = outputs.find((x) => x.id === e.currentTarget.value);
            if (o) onRoute(o);
          }}
        >
          {lostOutput ? <option value="lost">{`${p.params.output} · ${t("Not connected")}`}</option> : output ? null : <option value="">{t("Windows default")}</option>}
          {outputs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className={dragging ? "df-source__dot df-source__dot--drag" : "df-source__dot"} aria-label={t("Drag onto an output")} title={t("Drag onto an output")} onPointerDown={onStartDrag} />
    </div>
  );
}
