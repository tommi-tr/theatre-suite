import { useEffect, useState } from "react";
import { useT, type TFunc } from "@theatre-suite/core";
import { AlertBand, Button, OutputPill, SettingsRow as Row, SettingsSection, Switch, type OutputPillState } from "@theatre-suite/ui";
import { flatten, native, type MonitorInfo, type Output } from "@theatre-suite/projection";
import { ScreenView } from "@theatre-suite/projection/view";
import { isTauri } from "../lib/api";
import { useMedia } from "../lib/media";
import { useSettings } from "../store/settings";
import { chooseMonitor, closeScreen, openScreen, useStage } from "../store/stage";
import { useUi } from "../store/ui";
import "./settings.css";

/** The name of a screen of the Video show: the one given in Video, else "Schermo" (with its number when there are more). */
export function screenName(t: TFunc, o: Output, all: readonly Output[]): string {
  if (o.name.trim()) return o.name.trim();
  const same = all.filter((x) => x.shows === o.shows);
  const base = o.shows === "stage" ? t("Stage monitor") : t("Screen");
  return same.length > 1 ? `${base} ${same.indexOf(o) + 1}` : base;
}

const monitorLabel = (t: TFunc, m: MonitorInfo, i: number) => `${m.name.replace(/^\\\\\.\\/, "").replace(/^DISPLAY(\d+)$/, (_, n: string) => t("Monitor {n}", { n })) || t("Monitor {n}", { n: i + 1 })} · ${m.width} × ${m.height}`;

/** Settings → Schermi: which monitor each screen of the Video file goes to, opening them and the test grid. What they show is made in Video. */
export function ScreensPane() {
  const t = useT();
  const show = useStage((s) => s.show);
  const away = useStage((s) => s.away);
  const monitors = useStage((s) => s.monitors);
  const openScreens = useSettings((s) => s.settings.openScreens);
  const update = useSettings((s) => s.update);
  // The test grid stays only while someone is looking at this page.
  useEffect(() => () => useStage.getState().projector?.setPattern(null), []);
  if (!show)
    return (
      <SettingsSection title={t("Screens")}>
        <AlertBand tone="info" title={t("No Video file is linked to the show")}>
          {t("Images, videos and slides are prepared in Video. Link its file in Prepare: Cue projects it by itself.")}
        </AlertBand>
      </SettingsSection>
    );
  if (away)
    return (
      <SettingsSection title={t("Screens")}>
        <AlertBand tone="info" title={t("Only the primary computer projects.")}>
          {t("Choose the monitors there.")}
        </AlertBand>
      </SettingsSection>
    );
  return (
    <>
      <SettingsSection title={t("Screens")} description={t("What they show, the shape of the picture and other screens are set in Video.")}>
        {monitors.every((m) => m.current) ? (
          <AlertBand tone="info" title={t("There is only one monitor.")}>
            {t("Connect the projector and, in the settings of the computer, choose “Extend” the screen. Meanwhile you can try in a window.")}
          </AlertBand>
        ) : null}
        <div className="cue-screens">
          {show.outputs.map((o) => (
            <ScreenCard key={o.id} output={o} />
          ))}
        </div>
        <Row label={t("Open the screens in Show")} hint={t("They open by themselves on the projector when you go to Show, never on the monitor of Cue.")}>
          <Switch checked={openScreens} label={t("Open the screens in Show")} onChange={(v) => update({ openScreens: v })} />
        </Row>
      </SettingsSection>
      <Files />
    </>
  );
}

function ScreenCard({ output: o }: { output: Output }) {
  const t = useT();
  const show = useStage((s) => s.show)!;
  const projector = useStage((s) => s.projector);
  const win = useStage((s) => s.outputs.find((x) => x.id === o.id));
  const pattern = useStage((s) => s.pattern === o.id);
  const monitors = useStage((s) => s.monitors);
  // Drawn again with every change of what is on.
  useStage((s) => s.play);
  useMedia((s) => s.urls);
  const own = useSettings((s) => s.settings.screens[`${show.id}/${o.id}`] ?? null);
  const hint = own ?? o.monitor;
  const index = hint ? monitors.findIndex((m) => m.name === hint.name && m.width === hint.width && m.height === hint.height) : -1;
  const fail = (e: unknown) => {
    console.error("screen", e);
    useUi.getState().showToast(t("The screen did not open: check the projector and try again."), "error");
  };
  const state: [OutputPillState, string] = !win ? ["idle", t("Closed")] : win.windowed ? ["ok", t("In a window")] : win.monitor ? ["ok", t("Open (state)")] : ["warn", t("Waiting for its monitor")];
  const name = screenName(t, o, show.outputs);
  const out = projector?.outState(o.id, true);
  return (
    <div className="cue-screen">
      <div className="cue-screen__view">{out ? <ScreenView state={out} /> : null}</div>
      <div className="cue-screen__side">
        <div className="cue-screen__head">
          <strong className="ts-ellipsis">{name}</strong>
          <OutputPill state={state[0]} label={state[1]} />
        </div>
        <select
          className="ts-select"
          aria-label={`${t("Monitor")} · ${name}`}
          value={hint ? (index >= 0 ? String(index) : "gone") : "auto"}
          onChange={(e) => {
            const m = monitors[Number(e.target.value)];
            void chooseMonitor(o.id, m ? { name: m.name, width: m.width, height: m.height, x: m.x, y: m.y } : null).catch(fail);
          }}
        >
          <option value="auto">{o.monitor ? t("As chosen in Video") : t("The first one free")}</option>
          {hint && index < 0 ? <option value="gone">{t("{name} (not connected)", { name: `${hint.width} × ${hint.height}` })}</option> : null}
          {monitors.map((m, i) =>
            m.current ? null : (
              <option key={i} value={i}>
                {monitorLabel(t, m, i)}
              </option>
            ),
          )}
        </select>
        <div className="cue-screen__cmds">
          {win ? (
            <>
              <Button variant="sm" icon="x" onClick={() => void closeScreen(o.id).catch(fail)}>
                {t("Close")}
              </Button>
              <Button variant="sm" icon="grid" aria-pressed={pattern} onClick={() => projector?.setPattern(pattern ? null : o.id)} title={t("On the screen: its borders must all be seen and the circle must look round.")}>
                {pattern ? t("Take the grid away") : t("Test grid")}
              </Button>
            </>
          ) : (
            <>
              <Button variant="sm" icon="monitor" onClick={() => void openScreen(o.id).catch(fail)}>
                {t("Open")}
              </Button>
              <Button variant="sm" icon="window" onClick={() => void openScreen(o.id, true).catch(fail)}>
                {t("In a window")}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Videos that are not where the file says, or do not play here; and PowerPoint, only when the show drives it live. */
function Files() {
  const t = useT();
  const show = useStage((s) => s.show)!;
  const missing = useMedia((s) => s.missing);
  const broken = useMedia((s) => s.broken);
  const live = flatten(show).some((f) => f.step.kind === "live");
  const [ppt, setPpt] = useState<boolean | null>(null);
  useEffect(() => {
    if (!live || !isTauri) return;
    void native
      .slideTools()
      .then((x) => setPpt(x.powerpoint))
      .catch(() => setPpt(false));
  }, [live]);
  if (!missing.length && !broken.length && !(live && ppt === false)) return null;
  return (
    <SettingsSection title={t("To check")}>
      {missing.length ? (
        <AlertBand tone="warn" title={t("Files not found:")}>
          {missing.join(", ")}. {t("Open the show in Video and find them again.")}
        </AlertBand>
      ) : null}
      {broken.length ? (
        <AlertBand tone="warn" title={t("Videos that do not play on this computer:")}>
          {broken.join(", ")}. {t("In Video, “Check everything” says why.")}
        </AlertBand>
      ) : null}
      {live && ppt === false ? (
        <AlertBand tone="warn" title={t("PowerPoint is not on this computer.")}>
          {t("The live presentation cannot start here: in Video, add it as slides.")}
        </AlertBand>
      ) : null}
    </SettingsSection>
  );
}
