import { useEffect, useMemo, useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { flatten } from "@theatre-suite/projection";
import { Button, confirmYesNo, Dialog, StatusLight, type IconName } from "@theatre-suite/ui";
import { dmxApi, dmxLinkText } from "../lib/dmx";
import { saveDoc, writeVersion } from "../lib/files";
import { useMedia } from "../lib/media";
import { screenName } from "../settings/ScreensPane";
import { openScreens, screensState, useStage } from "../store/stage";
import { stepTitle } from "../lib/steps";
import { linkPanel } from "../model/link";
import {
  addUserCheck,
  AUDIO_CHECK,
  changedTonight,
  checklistCount,
  clock,
  dryRun,
  forgetTonight,
  removeCheck,
  resetChecks,
  toggleCheck,
  withSuggestions,
  type DryRunReport,
} from "../model/evening";
import { usable } from "../model/sources";
import { numberGos } from "../model/gos";
import { sourceStatusText } from "../lib/sources";
import { SoundTestDialog } from "../settings/SoundTestDialog";
import { PadTestDialog, usePadWords } from "../settings/ControllerPane";
import { useSettings } from "../store/settings";
import { useAudioStatus, useDmxStatus } from "../settings/outputStatus";
import { useDoc } from "../store/doc";
import { endInterval, logEvent, resetEvening, startInterval, useEvening } from "../store/evening";
import { useLibrary } from "../store/library";
import { useLink } from "../store/link";
import { useUi, type SettingsTab } from "../store/ui";
import { byName, exportReport, printReport } from "../lib/report";
import { useFileChanges, WriteBackDialog } from "./WriteBackDialog";
import "./controls.css";

type PillState = "ok" | "warn" | "stop" | "info" | "idle";

/** Controlli: one card per output with its state in words and a test, the checklist, the dry run and the evening. */
export function ControlsMode() {
  const t = useT();
  return (
    <div className="cue-ctl">
      <section className="cue-ctl__outputs" aria-label={t("Outputs")}>
        <h2 className="cue-ctl__h">{t("Outputs")}</h2>
        <div className="cue-ctl__grid">
          <AudioCard />
          <DmxCard />
          <ScreensCard />
          <SecondaryCard />
          <PadCard />
        </div>
        <DryRun />
      </section>
      <aside className="cue-ctl__side">
        <Checklist />
        <Evening />
      </aside>
    </div>
  );
}

/**
 * One output (design "Controlli"): title with the settings gear, the state in words and colour (StatusLight, grey when
 * not in use), a line of detail, and the command to try it, full width at the bottom.
 */
function Card(p: { icon: IconName; title: string; state: PillState; label: string; text?: string; action?: { label: string; onClick: () => void; disabled?: boolean }; tab?: SettingsTab }) {
  const t = useT();
  return (
    <div className="cue-ctl__card">
      <div className="cue-ctl__cardhead">
        <strong>{p.title}</strong>
        {p.tab ? (
          <Button variant="ghost" iconOnly icon="settings" aria-label={t("Settings")} title={t("Settings")} onClick={() => useUi.getState().openSettings(p.tab)} />
        ) : null}
      </div>
      {p.state === "idle" ? (
        <span className="ts-light cue-ctl__idle">
          <span className="ts-light__dot" aria-hidden="true" />
          {p.label}
        </span>
      ) : (
        <StatusLight state={p.state} label={p.label} strong />
      )}
      {p.text ? <p className="cue-ctl__text">{p.text}</p> : null}
      {p.action ? (
        <Button className="cue-ctl__cmd" onClick={p.action.onClick} disabled={p.action.disabled}>
          {p.action.label}
        </Button>
      ) : null}
    </div>
  );
}

function AudioCard() {
  const t = useT();
  const { simulated, engine } = useAudioStatus();
  const s: [PillState, string] = engine?.error ? ["stop", t("Problem")] : simulated ? ["idle", t("Simulated output")] : engine?.ready ? ["ok", t("Ready")] : ["warn", t("Starting")];
  const [testing, setTesting] = useState(false);
  return (
    <>
      <Card
        icon="speaker"
        title={t("Audio")}
        state={s[0]}
        label={s[1]}
        text={engine?.device && String(engine.device) !== s[1] ? String(engine.device) : simulated ? t("No sound card here: Cue shows what it would play.") : undefined}
        action={engine?.error ? { label: t("Choose the sound card"), onClick: () => useUi.getState().openSettings("outputs") } : { label: t("Test the sound"), onClick: () => setTesting(true) }}
        tab="outputs"
      />
      {testing ? <SoundTestDialog onClose={() => setTesting(false)} /> : null}
    </>
  );
}

function DmxCard() {
  const t = useT();
  const { status } = useDmxStatus();
  const link = status?.link ?? { state: "idle" as const };
  const state: PillState = link.state === "connected" ? "ok" : link.state === "simulated" ? "idle" : link.state === "lost" || link.state === "error" ? "stop" : link.state === "connecting" ? "warn" : "idle";
  const [testing, setTesting] = useState(false);
  const test = async () => {
    const next = !testing;
    setTesting(next);
    try {
      await (await dmxApi()).testOutput(next);
    } catch (e) {
      setTesting(false);
      useUi.getState().showToast(String(e), "error");
    }
  };
  return (
    <Card
      icon="bench"
      title={t("DMX lights")}
      state={state}
      label={dmxLinkText(t, link)}
      text={testing ? t("Test on: every light at half. Press again to stop.") : undefined}
      action={
        link.state === "connected" || link.state === "simulated"
          ? { label: testing ? t("Stop the test") : t("Test the lights"), onClick: () => void test() }
          : { label: t("Connect the interface"), onClick: () => useUi.getState().openSettings("outputs") }
      }
      tab="outputs"
    />
  );
}

function ScreensCard() {
  const t = useT();
  const show = useStage((s) => s.show);
  const outputs = useStage((s) => s.outputs);
  const pattern = useStage((s) => s.pattern);
  const projector = useStage((s) => s.projector);
  const state = useStage(screensState);
  // The secondary receives the Video file but not the videos: nothing to report there.
  const troubles = useMedia((s) => s.missing.length + s.broken.length) && state !== "away";
  const look: Record<typeof state, [PillState, string, string?]> = {
    none: ["idle", t("Not in use"), t("Link a Video file in Prepare to project images, videos and slides.")],
    away: ["info", t("On the primary"), t("Only the primary computer projects.")],
    closed: ["idle", t("Closed"), t("They open on the projector when you go to Show.")],
    lost: ["stop", t("The projector is no longer connected"), t("Plug it back in: the picture comes back by itself.")],
    waiting: ["warn", t("No projector found"), t("Connect it: the picture goes there by itself.")],
    pattern: ["ok", t("Test grid on")],
    on: ["ok", t("Open (state)"), show?.outputs.filter((o) => outputs.some((x) => x.id === o.id)).map((o) => screenName(t, o, show.outputs)).join(", ")],
  };
  const open = () =>
    void openScreens().catch((e) => {
      console.error("screens", e);
      useUi.getState().showToast(t("The screen did not open: check the projector and try again."), "error");
    });
  const first = outputs[0]?.id;
  return (
    <Card
      icon="monitor"
      title={t("Screens")}
      state={troubles && look[state][0] !== "stop" ? "warn" : look[state][0]}
      label={look[state][1]}
      text={troubles ? t("Some files of the Video show are missing or do not play: see the settings.") : look[state][2]}
      action={
        state === "none" || state === "away"
          ? undefined
          : first
            ? { label: pattern ? t("Take the grid away") : t("Test grid"), onClick: () => projector?.setPattern(pattern ? null : first) }
            : { label: t("Open the screens"), onClick: open }
      }
      tab={state === "none" || state === "away" ? undefined : "screens"}
    />
  );
}

function SecondaryCard() {
  const t = useT();
  const info = useLink((s) => s.info);
  const lang = useLang();
  const p = linkPanel(info, t, lang, Date.now());
  const state: PillState = info.status === "stable" ? "ok" : info.status === "unstable" || info.status === "backup" ? "warn" : info.status === "lost" ? "stop" : info.status === "unavailable" ? "info" : "idle";
  const action = info.role === "none" || !info.pairedWith ? { label: t("Pair a computer"), onClick: () => useUi.getState().openSettings("link") } : undefined;
  return <Card icon="plug" title={t("Secondary")} state={state} label={p.title} text={p.detail || undefined} action={action} tab="link" />;
}

function PadCard() {
  const t = useT();
  const on = useSettings((s) => s.settings.gamepad);
  const pad = usePadWords();
  const [testing, setTesting] = useState(false);
  return (
    <>
      <Card
        icon="gamepad"
        title={t("PlayStation controller")}
        state={on ? pad.state : "idle"}
        label={on ? pad.label : t("Not in use")}
        text={!on ? t("Turn it on in the settings to give the GO from the controller.") : pad.state === "ok" ? undefined : t("Connect it by USB or Bluetooth and press any button on it.")}
        action={on ? { label: t("Try the buttons"), onClick: () => setTesting(true) } : { label: t("Open the settings"), onClick: () => useUi.getState().openSettings("controller") }}
        tab="controller"
      />
      {testing ? <PadTestDialog onClose={() => setTesting(false)} /> : null}
    </>
  );
}

/* ------------------------------------------------------------------ */

function Checklist() {
  const t = useT();
  const show = useDoc((s) => s.show);
  const list = useMemo(() => withSuggestions(show?.checklist ?? [], t), [show?.checklist, t]);
  const [testing, setTesting] = useState(false);
  const [text, setText] = useState("");
  const c = checklistCount(list);
  const set = (next: typeof list, key?: string) => useDoc.getState().change((s) => ({ ...s, checklist: next }), key);
  if (!show) return null;
  const toggle = (id: string) => {
    const item = list.find((i) => i.id === id);
    set(toggleCheck(list, id));
    if (item && !item.done) logEvent("check", `${t("Checked")}: ${item.text}`);
  };
  const add = () => {
    set(addUserCheck(list, `u-${Date.now().toString(36)}`, text));
    setText("");
  };
  return (
    <section className="cue-ctl__box">
      <div className="cue-ctl__boxhead">
        <h2 className="cue-ctl__h">{t("Before the curtain")}</h2>
        <span className={c.done === c.total ? "cue-ctl__count cue-ctl__count--ok" : "cue-ctl__count"}>{t("{done} of {total}", { done: c.done, total: c.total })}</span>
      </div>
      <ul className="cue-ctl__list">
        {list.map((i) => (
          <li key={i.id} className={i.done ? "cue-ctl__item cue-ctl__item--done" : "cue-ctl__item"}>
            <label>
              <input type="checkbox" checked={i.done} onChange={() => toggle(i.id)} />
              <span>{i.text}</span>
            </label>
            {i.id === AUDIO_CHECK && !i.done ? (
              <Button variant="ghost" onClick={() => setTesting(true)}>
                {t("Try")}
              </Button>
            ) : null}
            {i.origin === "user" ? (
              <>
                <span className="cue-ctl__yours">{t("yours")}</span>
                <Button variant="ghost" iconOnly icon="x" title={t("Remove")} aria-label={t("Remove")} onClick={() => set(removeCheck(list, i.id))} />
              </>
            ) : null}
          </li>
        ))}
      </ul>
      <form
        className="cue-ctl__add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input className="ts-input" value={text} placeholder={t("Add your own item…")} onChange={(e) => setText(e.target.value)} />
        <Button variant="sm" icon="plus" type="submit" disabled={!text.trim()}>
          {t("Add")}
        </Button>
      </form>
      <Button variant="ghost" onClick={() => set(resetChecks(list))}>
        {t("Untick all")}
      </Button>
      {testing ? <SoundTestDialog onClose={() => setTesting(false)} /> : null}
    </section>
  );
}

/* ------------------------------------------------------------------ */

function DryRun() {
  const t = useT();
  const show = useDoc((s) => s.show);
  const library = useLibrary((s) => s.library);
  const [report, setReport] = useState<DryRunReport | null>(null);
  useEffect(() => setReport(null), [show?.gos, library]);
  if (!show) return null;
  const run = () => {
    // The secondary receives the Video file, not the videos: only the primary can look for them.
    const { away } = useStage.getState();
    const { missing, broken } = useMedia.getState();
    const r = dryRun(show.gos, {
      hasLight: (sourceId, itemId) => !!library.light({ sourceId, itemId }),
      hasAudio: (sourceId, itemId) => !!library.track({ sourceId, itemId }),
      sourceProblem: (id) => {
        const s = library.source(id);
        if (!s) return t("The linked file is missing from the show");
        return usable(s) ? null : sourceStatusText(t, s);
      },
      hasVideo: !!library.videoSource,
      videoProblem: (ref) => {
        const step = library.video(ref);
        if (!step) return t("The image or video is no longer in the Video file");
        const file = flatten(library.videoSource!.video!.show).find((f) => f.step.id === ref.itemId)?.step.video?.path;
        if (!file || away) return null;
        if (missing.includes(file)) return t("{name}: the video file is missing", { name: stepTitle(t, step) });
        return broken.includes(file) ? t("{name}: the video does not play on this computer", { name: stepTitle(t, step) }) : null;
      },
      t,
    });
    setReport(r);
    logEvent("check", r.problems.length ? t("Dry run: {n} problems", { n: r.problems.length }) : t("Dry run: everything in place"));
  };
  return (
    <section className="cue-ctl__box">
      <div className="cue-ctl__boxhead">
        <h2 className="cue-ctl__h">{t("Dry run")}</h2>
        <Button variant="sm" icon="playF" onClick={run}>
          {t("Run in silence")}
        </Button>
      </div>
      <p className="cue-ctl__text">{t("Goes through every GO in order without sending anything to lights, sound or projector, and checks that each memory, track and image is still there.")}</p>
      {report ? (
        report.problems.length === 0 ? (
          <p className="cue-ctl__ok">{t("{gos} GO and {actions} actions: everything in place.", { gos: report.gos, actions: report.actions })}</p>
        ) : (
          <ul className="cue-ctl__problems">
            {report.problems.map((p, i) => (
              <li key={i}>
                <strong>GO {p.number}</strong> · {p.text}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ */

function Evening() {
  const t = useT();
  const log = useEvening((s) => s.log);
  const interval = useEvening((s) => s.intervalSince);
  const [end, setEnd] = useState(false);
  const [write, setWrite] = useState(false);
  const pending = useFileChanges().changes.length;
  return (
    <section className="cue-ctl__box cue-ctl__box--grow">
      <div className="cue-ctl__boxhead">
        <h2 className="cue-ctl__h">{t("Log of the evening")}</h2>
        <span className="cue-ctl__count">{log.length}</span>
      </div>
      <div className="cue-ctl__row">
        {interval ? (
          <Button variant="sm" onClick={() => endInterval(t("Interval ended"))}>
            {t("End of interval")}
          </Button>
        ) : (
          <Button variant="sm" onClick={() => startInterval(t("Interval"))}>
            {t("Interval")}
          </Button>
        )}
        <Button variant="sm" onClick={() => void exportReport(t)} disabled={!log.length}>
          {t("Export report")}
        </Button>
        <Button variant="sm" onClick={() => printReport(t)} disabled={!log.length}>
          {t("Print")}
        </Button>
        <Button variant="sm" onClick={() => setWrite(true)} disabled={!pending} title={t("Values changed in Cue (levels, fades, times) go into the files of Diaframma and Granvelo")}>
          {t("Write in the files…")}
        </Button>
        <Button variant="primary" onClick={() => setEnd(true)}>
          {t("End of show")}
        </Button>
      </div>
      <ol className="cue-ctl__log">
        {log.length === 0 ? <li className="cue-ctl__text">{t("Nothing yet: the log starts with the first GO.")}</li> : null}
        {[...log].reverse().map((e, i) => (
          <li key={i} className={`cue-ctl__entry cue-ctl__entry--${e.kind}`}>
            <span className="cue-ctl__time">{clock(e.at)}</span> {e.text}
            {e.by ? <span className="cue-ctl__by"> · {byName(t, e.by)}</span> : null}
          </li>
        ))}
      </ol>
      {write ? <WriteBackDialog onClose={() => setWrite(false)} /> : null}
      {end ? <EndOfShow onClose={() => setEnd(false)} /> : null}
    </section>
  );
}

/** End of show: what to do with the changes made during the evening, once for both computers (the primary decides). */
function EndOfShow({ onClose }: { onClose: () => void }) {
  const t = useT();
  const show = useDoc((s) => s.show);
  const baseline = useEvening((s) => s.baseline);
  const changed = show ? changedTonight(baseline, show.gos) : [];
  const numbers = new Map(numberGos(show?.gos ?? []).map((n) => [n.id, n.text]));
  const [note, setNote] = useState("");
  const [write, setWrite] = useState(false);
  const pending = useFileChanges().changes.filter((c) => c.tonight).length;
  const finish = (text: string) => {
    logEvent("end", text);
    onClose();
  };
  const apply = async () => {
    const path = useDoc.getState().filePath;
    if (path) await writeVersion(path, "auto", t("Before the changes of the evening")).catch(() => undefined);
    if (await saveDoc(t)) finish(t("End of show · changes kept"));
  };
  const asVersion = async () => {
    if (!(await saveDoc(t))) return;
    const path = useDoc.getState().filePath;
    if (path) await writeVersion(path, "named", note.trim() || t("Changes of the evening"));
    finish(t("End of show · saved as a new version"));
  };
  const forget = async () => {
    if (!baseline) return finish(t("End of show"));
    if (!(await confirmYesNo({ title: t("Forget the changes?"), message: t("The GOs go back to how they were at the first GO of the evening."), cancel: t("Cancel"), confirm: t("Forget"), danger: true }))) return;
    useDoc.getState().change((s) => ({ ...s, gos: forgetTonight(baseline, s.gos) }));
    finish(t("End of show · changes forgotten"));
  };
  const newEvening = () => {
    resetEvening();
    onClose();
  };
  if (write) return <WriteBackDialog onClose={() => setWrite(false)} />;
  return (
    <Dialog title={t("End of show")} icon="flag" onClose={onClose} closeLabel={t("Close")}>
      <div className="cue-ctl__end">
        {changed.length === 0 ? (
          <p>{t("No GO was changed during the show.")}</p>
        ) : (
          <>
            <p>{t("{n} GO changed during the show (marked in amber):", { n: changed.length })}</p>
            <ul className="cue-ctl__problems">
              {changed.map((g) => (
                <li key={g.id}>GO {numbers.get(g.id) ?? "?"}</li>
              ))}
            </ul>
            <div className="cue-ctl__row">
              <Button variant="primary" onClick={() => void apply()}>
                {t("Keep the changes")}
              </Button>
              <Button variant="sm" onClick={() => void forget()}>
                {t("Forget")}
              </Button>
            </div>
            <div className="cue-ctl__row">
              <input className="ts-input" value={note} placeholder={t("Note for the version")} onChange={(e) => setNote(e.target.value)} />
              <Button variant="sm" onClick={() => void asVersion()}>
                {t("Save as a new version")}
              </Button>
            </div>
            {pending ? (
              <div className="cue-ctl__row">
                <Button variant="sm" icon="save" onClick={() => setWrite(true)}>
                  {t("Write in the files of Diaframma and Granvelo…")}
                </Button>
              </div>
            ) : null}
            <p className="cue-ctl__text">{t("“Keep the changes” keeps them in this Cue show. To have them also when you open Diaframma or Granvelo, write them in their files: you choose which ones.")}</p>
          </>
        )}
        <div className="cue-ctl__row">
          <Button variant="ghost" onClick={() => finish(t("End of show"))}>
            {t("Just log the end")}
          </Button>
          <Button variant="ghost" onClick={newEvening}>
            {t("Start a new evening")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
