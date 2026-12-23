import { useEffect, useMemo, useRef, useState } from "react";
import { basename, clamp, formatTime, modKey, useT } from "@theatre-suite/core";
import { AlertBand, Button, Icon, KeyCommand, KeyCommandBar, Range } from "@theatre-suite/ui";
import { KIND_ICON, buildState, composeAt, currentCue, findStep, flatten, goMeans, remaining, stepLength, type Show, type Step } from "@theatre-suite/projection";
import { ScreenView } from "@theatre-suite/projection/view";
import { kindName, layerName, outputName, stageLabels, stepName } from "../lib/labels";
import { useMedia, useStepUrl } from "../lib/media";
import { isTauri } from "../lib/api";
import { useDoc } from "../store/doc";
import { openScreens, useStage, videoFailed } from "../store/stage";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { Thumb } from "../prepare/StepList";
import { ScreenBox } from "../outputs/ScreenBox";
import { showAction, type ShowAction } from "./keys";

const isTyping = (x: EventTarget | null) => !!(x as HTMLElement | null)?.closest?.("input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable='true']");

function act(a: ShowAction): void {
  const p = useStage.getState().projector;
  const s = p?.getState();
  if (a === "lock") useUi.getState().setLocked(!useUi.getState().locked);
  else if (!p || !s) return;
  else if (a === "go") p.go();
  else if (a === "back") p.back();
  else if (a === "pause") p.togglePause();
  else if (a === "safety") p.setSafety(!s.safety);
  else p.setBlack(!s.black);
}

function useShowKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (useUi.getState().dialog || useUi.getState().busy || isTyping(e.target)) return;
      const a = showAction(e, modKey(e));
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) act(a);
    };
    // The space bar must not press a focused button after giving the GO.
    const up = (e: KeyboardEvent) => e.key === " " && !useUi.getState().dialog && !isTyping(e.target) && (e.preventDefault(), e.stopPropagation());
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, []);
}

/** Every 200 ms, for the times. */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  return now;
}

const noFocus = (e: React.MouseEvent) => e.preventDefault();

/** Running the show: what is on, what comes next, the list, and the GO. */
export function ShowMode() {
  const t = useT();
  useShowKeys();
  const show = useDoc((s) => s.show!);
  const play = useStage((s) => s.play);
  const projector = useStage((s) => s.projector);
  const outputs = useStage((s) => s.outputs);
  const pattern = useStage((s) => s.pattern);
  const urlOf = useStepUrl();
  const main = show.outputs.find((o) => o.shows === "program") ?? show.outputs[0]!;

  useEffect(() => {
    if (isTauri && useSettings.getState().settings.openOnShow) void openScreens().catch((e) => useUi.getState().showToast(String(e), "error"));
  }, []);

  const current = findStep(show, play?.current)?.step ?? null;
  const next = findStep(show, play?.standby)?.step ?? null;
  // Drawn again when something changes on the screens; the clock inside runs by itself.
  const now = useMemo(() => projector?.outState(main.id, true) ?? null, [projector, play, main, show, urlOf, outputs, pattern]);
  const then = useMemo(() => (next ? buildState(show, composeAt(show, next.id, Date.now()), main, urlOf, { audio: false, pattern: null, labels: stageLabels(t) }) : null), [show, next, main, urlOf, t]);
  if (!play || !projector) return null;

  const waiting = outputs.filter((o) => !o.windowed && !o.monitor);
  const live = play.live;
  const means = goMeans(play);
  const covered = play.black ? t("Black") : play.safety ? t("Safety image") : null;
  return (
    <div className="vd-show">
      {!outputs.length ? (
        <AlertBand tone="info" title={t("The screens are closed.")} action={{ label: t("Open the screens"), icon: "monitor", onClick: () => void openScreens() }}>
          {t("The GO works all the same, only here: good for a rehearsal without the projector.")}
        </AlertBand>
      ) : waiting.length ? (
        <AlertBand tone="warn" title={t("{name}: no projector.", { name: waiting.map((w) => outputName(t, show.outputs.find((o) => o.id === w.id) ?? main, show.outputs)).join(", ") })} action={{ label: t("Screens…"), onClick: () => useUi.getState().openDialog("screens") }}>
          {t("Connect it: the picture comes back by itself where the show is.")}
        </AlertBand>
      ) : null}
      {live?.status === "failed" ? (
        <AlertBand tone="stop" title={t("PowerPoint did not start.")}>
          {/^missing/.test(live.error ?? "") ? t("The file is no longer there.") : /windows-only|no-powerpoint/.test(live.error ?? "") ? t("It needs PowerPoint for Windows. The GO goes on with the next step.") : t("The GO goes on with the next step.")}
        </AlertBand>
      ) : null}
      <div className="vd-show__in">
        <div className="vd-show__left">
          <div className="vd-now" data-on={current ? true : undefined} data-covered={covered ? true : undefined}>
            <header>
              <span className="vd-tag vd-tag--now">{t("ON SCREEN")}</span>
              <strong className="ts-ellipsis">{current ? stepName(t, current) : t("Nothing yet: the first GO starts the show")}</strong>
              <span className="ts-spacer" />
              {covered ? <span className="vd-tag vd-tag--cover">{covered}</span> : null}
              {play.paused !== null ? <span className="vd-tag vd-tag--cover">{t("Paused")}</span> : null}
              <TimeLeft show={show} />
            </header>
            <ScreenBox output={main}>
              {live && live.status !== "failed" ? (
                <div className="vd-live">
                  <Icon name="slides" size={34} />
                  <strong>{live.status === "starting" ? t("PowerPoint is starting…") : t("PowerPoint · slide {n} of {total}", { n: live.slide, total: live.count })}</strong>
                </div>
              ) : now ? (
                <ScreenView state={now} flat onError={videoFailed} />
              ) : null}
            </ScreenBox>
            <Seek show={show} />
          </div>
          <div className="vd-next">
            <div className="vd-next__pic">{then ? <ScreenBox output={main}><ScreenView state={then} flat /></ScreenBox> : <div className="vd-next__end">{t("End of the show")}</div>}</div>
            <div className="vd-next__text">
              <div className="vd-next__title">
                <span className="vd-tag vd-tag--sb">STANDBY</span>
                <strong className="ts-ellipsis">{next ? stepName(t, next) : "–"}</strong>
              </div>
              <NotesView current={current} next={next} />
            </div>
            <button type="button" className="vd-go" disabled={means === "nothing"} onMouseDown={noFocus} onClick={() => act("go")}>
              GO
              <small>{means === "live" ? t("Next click of PowerPoint") : t("Space")}</small>
            </button>
          </div>
        </div>
        <ShowList show={show} />
      </div>
    </div>
  );
}

function NotesView({ current, next }: { current: Step | null; next: Step | null }) {
  const t = useT();
  return (
    <div className="vd-next__notes">
      {current?.notes ? <p>{current.notes}</p> : null}
      {next?.notes ? (
        <p className="vd-next__then">
          <span className="ts-label">{t("Next")}</span> {next.notes}
        </p>
      ) : null}
      {!current?.notes && !next?.notes ? <p className="ts-muted">{t("No notes")}</p> : null}
    </div>
  );
}

/** Time left of what is on the screen, or how long until the next step comes by itself. */
function TimeLeft({ show }: { show: Show }) {
  const t = useT();
  const now = useNow();
  const play = useStage((s) => s.play)!;
  const step = findStep(show, play.current)?.step;
  const cue = currentCue(play);
  const left = step && cue ? remaining(step, cue.at, play, now) : null;
  const auto = play.followAt !== null ? Math.max(0, (play.followAt - (play.paused ?? now)) / 1000) : null;
  return (
    <span className="vd-times">
      {left !== null && left > 0 ? <span className="vd-times__left" data-soon={left < 10 || undefined}>−{formatTime(Math.ceil(left))}</span> : null}
      {auto !== null ? <span className="vd-times__auto">{t("by itself in {n} s", { n: Math.ceil(auto) })}</span> : null}
    </span>
  );
}

/** Where a video is; it can be dragged. */
function Seek({ show }: { show: Show }) {
  const t = useT();
  const now = useNow();
  const play = useStage((s) => s.play)!;
  const step = findStep(show, play.current)?.step;
  const cue = currentCue(play);
  const drag = useRef(false);
  const length = step?.kind === "video" ? (stepLength(step) ?? (step.video ? (((step.play?.out ?? step.video.duration) - (step.play?.in ?? 0)) / (step.play?.speed || 1)) : 0)) : 0;
  if (!step || !cue || length <= 0) return <div className="vd-seek vd-seek--off" />;
  const raw = Math.max(0, ((play.paused ?? now) - cue.at) / 1000);
  const at = step.play?.end === "loop" ? raw % length : Math.min(raw, length);
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    useStage.getState().projector?.seek(clamp((e.clientX - b.left) / b.width, 0, 0.995) * length);
  };
  return (
    <div
      className="vd-seek"
      role="slider"
      aria-label={t("Position of the video")}
      aria-valuemin={0}
      aria-valuemax={length}
      aria-valuenow={at}
      title={t("Position of the video")}
      onPointerDown={(e) => {
        drag.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e);
      }}
      onPointerMove={(e) => drag.current && seek(e)}
      onPointerUp={() => (drag.current = false)}
      onPointerCancel={() => (drag.current = false)}
    >
      <span style={{ width: `${(at / length) * 100}%` }} />
    </div>
  );
}

function ShowList({ show }: { show: Show }) {
  const t = useT();
  const play = useStage((s) => s.play)!;
  const list = useRef<HTMLDivElement>(null);
  const volume = play.volume;
  const { missing, broken } = useMedia();
  // The current step stays in sight, with what comes after it.
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>("[data-sb]") ?? list.current?.querySelector<HTMLElement>("[data-now]");
    if (el && list.current) list.current.scrollTo({ top: el.offsetTop - list.current.clientHeight * 0.4, behavior: "smooth" });
  }, [play.standby, play.current]);
  const flat = flatten(show);
  return (
    <aside className="vd-show__list">
      <div ref={list} className="vd-list vd-list--show">
        {flat.map(({ step: s, group, index }, i) => (
          <div key={s.id}>
            {group && index === 0 ? <div className="vd-grouplabel ts-ellipsis">{group.name || t("Group")}</div> : null}
            <div className="vd-row" data-now={play.current === s.id || undefined} data-sb={play.standby === s.id || undefined} data-skip={s.skip || undefined} data-in={group ? true : undefined}>
              <button type="button" className="vd-row__pick" title={t("Put it in standby")} onMouseDown={noFocus} onClick={() => useStage.getState().projector?.standby(s.id)} onDoubleClick={() => useStage.getState().projector?.playStep(s.id)}>
                <span className="vd-row__n">{i + 1}</span>
                <Thumb step={s} />
                <span className="vd-row__main">
                  <span className="vd-row__name ts-ellipsis">{stepName(t, s)}</span>
                  <span className="vd-row__sub">
                    <Icon name={KIND_ICON[s.kind]} size={12} />
                    {missing.includes(s.video?.path ?? s.live?.path ?? "\0") ? (
                      <span className="vd-row__bad">{t("file missing")}</span>
                    ) : broken.includes(s.video?.path ?? "\0") ? (
                      <span className="vd-row__bad">{t("does not play")}</span>
                    ) : <span className="ts-ellipsis">{s.kind === "live" ? basename(s.live?.path ?? "") : stepLength(s) !== null ? formatTime(stepLength(s)) : s.layer !== "background" ? layerName(t, s.layer) : kindName(t, s.kind)}</span>}
                  </span>
                </span>
                {play.current === s.id ? <span className="vd-onair">{t("ON SCREEN")}</span> : play.standby === s.id ? <span className="vd-sbtag">STANDBY</span> : null}
              </button>
            </div>
          </div>
        ))}
        {!flat.length ? <p className="vd-side__none">{t("The show is empty: add the steps in Prepare.")}</p> : null}
      </div>
      <div className="vd-show__foot">
        <Icon name="volume" size={15} title={t("Volume of the videos")} />
        <Range label={t("Volume of the videos")} value={Math.round(volume * 100)} min={0} max={100} width={150} onChange={(v) => useStage.getState().projector?.setVolume(v / 100)} />
        <span className="vd-num">{Math.round(volume * 100)}%</span>
        <span className="ts-spacer" />
        <Button variant="sm" icon="reset" title={t("Nothing on the screens, the first step waits for the GO")} onMouseDown={noFocus} onClick={() => useStage.getState().projector?.reset()}>
          {t("From the top")}
        </Button>
      </div>
    </aside>
  );
}

export function ShowStatus() {
  const t = useT();
  const show = useDoc((s) => s.show!);
  const play = useStage((s) => s.play);
  const now = useNow();
  if (!play) return null;
  const flat = flatten(show);
  const n = flat.findIndex((f) => f.step.id === play.current) + 1;
  const d = new Date(now);
  return (
    <>
      <span className="mono">{`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`}</span>
      <span className="ts-muted">{t("Step {n} of {total}", { n, total: flat.length })}</span>
      <span className="ts-spacer" />
      <KeyCommandBar>
        <KeyCommand keys="Backspace" onMouseDown={noFocus} onClick={() => act("back")}>
          {t("Back")}
        </KeyCommand>
        <KeyCommand keys="P" active={play.paused !== null} onMouseDown={noFocus} onClick={() => act("pause")}>
          {t("Pause")}
        </KeyCommand>
        <KeyCommand keys="T" active={play.safety} title={t("The safety image covers everything; the show goes on underneath")} onMouseDown={noFocus} onClick={() => act("safety")}>
          {t("Safety image")}
        </KeyCommand>
        <KeyCommand keys="B" active={play.black} title={t("Fade to black and back")} onMouseDown={noFocus} onClick={() => act("black")}>
          {t("Black")}
        </KeyCommand>
      </KeyCommandBar>
    </>
  );
}
