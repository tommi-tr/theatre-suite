import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { basename, useT } from "@theatre-suite/core";
import { AppLogo, Button, ConfirmHost, Segmented, StatusBar, TitleBar, type SegmentedOption, useBackToLauncher, useKeepAwake } from "@theatre-suite/ui";
import { api, appWindow, isTauri, onEvent } from "../lib/api";
import { confirmDiscard, flushAutosave, newDocDialog, openDocDialog, openDocPath, restoreAutosave, saveDoc, startAutosave } from "../lib/files";
import { APP_NAME, LOGO } from "../lib/version";
import { addressProblems, channelsInUse } from "../model/addresses";
import { useDoc } from "../store/doc";
import { useOutput } from "../store/output";
import { MODES, useUi, type Mode } from "../store/ui";
import { useDesk } from "../store/desk";
import { FileMenu } from "../common/FileMenu";
import { SettingsDialog } from "../common/SettingsDialog";
import { ConnectionsDialog } from "../common/ConnectionsDialog";
import { startPhone } from "../lib/phone";
import { setGroupLevel } from "../model/desk";
import { back, go, pause } from "../modes/show/actions";
import { VersionsDialog } from "../common/VersionsDialog";
import { NewShowDialog } from "../common/NewShowDialog";
import { AppToast } from "../common/AppToast";
import { ConnectionsButton, OutputBanner } from "../common/Connections";
import { StartScreen } from "./StartScreen";
import { PlacesMode } from "../modes/PlacesMode";
import { DeskMode } from "../modes/DeskMode";
import { ShowMode } from "../modes/ShowMode";
import { CheckDialog } from "../modes/check/CheckDialog";
import { GroupsDialog } from "../modes/desk/GroupsDialog";
import { CodeDialog } from "../modes/code/CodeDialog";
import { SequenceMode } from "../modes/SequenceMode";
import { SideHost } from "../side/host";
import { usePadSetup } from "../modes/pad/usePadSetup";
import { lockedSays, switchMode } from "../modes/show/actions";
import { useSettings } from "../store/settings";
import { useShow } from "../store/show";

/** The print dialog (and react-dom/server) only loads when asked for. */
const PrintDialog = lazy(() => import("../print/PrintDialog").then((m) => ({ default: m.PrintDialog })));

/** In Banco, undo/redo act on the desk first (fader moves, memory loads), then on the document (see store/desk.ts). */
const undo = () => (useUi.getState().mode === "desk" ? useDesk.getState().undo() : useDoc.getState().undo());
const redo = () => (useUi.getState().mode === "desk" ? useDesk.getState().redo() : useDoc.getState().redo());

export function Shell() {
  const t = useT();
  const doc = useDoc((s) => s.doc);
  const filePath = useDoc((s) => s.filePath);
  const dirty = useDoc((s) => s.dirty);
  const show = useDoc((s) => s.show);
  const mode = useUi((s) => s.mode);
  // During the show, or with a real cable connected, the computer must not go to sleep.
  const onAir = useOutput((s) => s.status.link.state === "connected" || s.status.link.state === "lost");
  useKeepAwake(mode === "show" || onAir);
  usePadSetup();
  const dialog = useUi((s) => s.dialog);
  const sound = useSettings((s) => s.settings.sound);
  useEffect(() => void api.soundSetSource(sound).catch(() => {}), [sound]);
  const banner = useUi((s) => s.banner);
  const [maximized, setMaximized] = useState(false);

  // Startup: crash recovery, file passed on the command line, autosave; the demo show with /?demo.
  useEffect(() => {
    let disposed = false;
    const stops: Array<() => void> = [];
    (async () => {
      if (isTauri) {
        try {
          const s = await api.sessionStart();
          if (disposed) return;
          if (s.openFile) {
            await openDocPath(t, s.openFile);
            if (s.crashed && s.autosave) useUi.getState().setBanner("crashRestoreAvailable", s.autosave);
          } else if (s.autosave) {
            const ok = restoreAutosave(s.autosave);
            if (ok && s.crashed) useUi.getState().setBanner("crashRestored");
          }
        } catch (e) {
          useUi.getState().showToast(String(e), "error");
        }
        stops.push(
          await onEvent<string>("open-file", async (path) => {
            if (await confirmDiscard(t)) await openDocPath(t, path);
          }),
        );
        stops.push(startAutosave());
        stops.push(
          startPhone({
            go: () => go(t),
            back: () => back(t),
            pause: () => pause(t),
            setChannel: (id, i, v) => useDesk.getState().setChannel(id, i, v),
            setIntensity: (id, v) => useDesk.getState().setIntensity(id, v),
            setGroup: (id, v) => useDoc.getState().change((d) => setGroupLevel(d, id, v), `group:${id}`),
            setGrandMaster: (v) => useDesk.getState().setGrandMaster(v),
          }),
        );
      } else if (location.search.includes("demo")) {
        const { demoDoc, DEMO_SHOW } = await import("../model/demo");
        if (disposed) return;
        useDoc.getState().load(demoDoc(), { filePath: null, dirty: false });
        useDoc.getState().setShow(DEMO_SHOW);
        if (location.search.includes("start")) useDoc.getState().close();
      }
    })();
    return () => {
      disposed = true;
      stops.forEach((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Window state and safe close.
  useEffect(() => {
    const stops: Array<Promise<() => void>> = [];
    const refresh = () => appWindow.isMaximized().then(setMaximized);
    refresh();
    stops.push(appWindow.onResized(refresh));
    stops.push(
      appWindow.onCloseRequested(async (event) => {
        event.preventDefault();
        if (!(await confirmDiscard(t))) return;
        flushAutosave();
        if (!useDoc.getState().dirty) await api.autosaveClear().catch(() => {});
        await appWindow.destroy();
      }),
    );
    return () => {
      stops.forEach((p) => p.then((f) => f()));
    };
  }, [t]);

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      const ui = useUi.getState();
      if (ui.dialog) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const typing = !!(e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");
      const hasDoc = !!useDoc.getState().doc;
      // Lock (Show) leaves only the show commands and saving: no undo, no other file, no settings, no other page.
      const locked = useShow.getState().locked;
      if (locked && mod && !typing && (k === "z" || k === "y" || k === "o" || k === "n" || k === "," || /^Digit[1-6]$/.test(e.code))) {
        e.preventDefault();
        lockedSays(t);
        return;
      }
      if (mod && !e.shiftKey && k === "s") {
        e.preventDefault();
        if (hasDoc) void saveDoc(t);
      } else if (mod && e.shiftKey && e.code === "KeyS") {
        e.preventDefault();
        if (hasDoc) void saveDoc(t, true);
      } else if (mod && !e.shiftKey && k === "o") {
        e.preventDefault();
        void openDocDialog(t);
      } else if (mod && !e.shiftKey && k === "n") {
        e.preventDefault();
        void newDocDialog(t);
      } else if (mod && k === ",") {
        e.preventDefault();
        ui.openSettings();
      } else if (mod && !e.shiftKey && k === "z" && !typing) {
        e.preventDefault();
        undo();
      } else if (mod && ((k === "y" && !typing) || (e.shiftKey && e.code === "KeyZ" && !typing))) {
        e.preventDefault();
        redo();
      } else if (mod && !e.shiftKey && /^Digit[1-6]$/.test(e.code) && hasDoc) {
        e.preventDefault();
        void switchMode(t, MODES[Number(e.code.slice(5)) - 1]);
      }
    },
    [t],
  );
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  const home = useBackToLauncher(
    show,
    { available: api.launcherAvailable, open: api.openLauncher, onError: (e) => useUi.getState().showToast(String(e), "error") },
    (name) => t("Back to Theatre Suite · {show}", { show: name }),
  );
  const docLabel = doc?.title.trim() || t("Lights");
  const fileLabel = !doc ? undefined : filePath ? basename(filePath).replace(/\.granvelo$/i, "") : `${docLabel} · ${t("not saved yet")}`;
  // The file name already says "not saved yet": the state on its right only says what is kept.
  const saveState = !doc
    ? undefined
    : dirty
      ? { text: isTauri ? t("Unsaved changes · copy kept") : t("Unsaved changes"), dirty }
      : filePath
        ? { text: t("Saved"), dirty }
        : isTauri
          ? { text: t("Copy kept"), dirty }
          : undefined;
  return (
    <div className="ts-app gv-app">
      <TitleBar
        logo={<AppLogo accentPath={LOGO.accent} inkPath={LOGO.ink} label="Granvelo" size={20} strokeWidth={LOGO.stroke(20)} />}
        appName=""
        show={show}
        {...home}
        fileName={fileLabel}
        saveState={saveState}
        version={APP_NAME}
        actions={<FileMenu />}
        windowActions={{
          minimize: () => appWindow.minimize(),
          toggleMaximize: () => appWindow.toggleMaximize(),
          close: () => appWindow.close(),
          maximized,
        }}
        labels={{ minimize: t("Minimize"), maximize: t("Maximize"), restore: t("Restore"), close: t("Close") }}
      />
      {banner ? (
        <div className="ts-banner" role="status">
          <span className="ts-dot ts-dot--sb" />
          {banner.kind === "crashRestored"
            ? t("Granvelo was closed unexpectedly. Your work has been restored.")
            : t("Granvelo was closed unexpectedly. Unsaved work from the last session is available.")}
          <span className="ts-spacer" />
          {banner.kind === "crashRestoreAvailable" && banner.data ? (
            <Button
              variant="sm"
              icon="reset"
              onClick={async () => {
                if (await confirmDiscard(t)) restoreAutosave(banner.data!);
                useUi.getState().setBanner(null);
              }}
            >
              {t("Restore it")}
            </Button>
          ) : null}
          <Button variant="sm" icon="x" onClick={() => useUi.getState().setBanner(null)}>
            {t("Dismiss")}
          </Button>
        </div>
      ) : null}
      <TopBar hasDoc={!!doc} mode={mode} />
      <OutputBanner />
      <div className="gv-body">{!doc ? <StartScreen /> : mode === "desk" ? <DeskMode /> : mode === "sequence" ? <SequenceMode /> : mode === "show" ? <ShowMode /> : <PlacesMode key={mode} page={mode} />}</div>
      <StatusBar>
        <StatusLine />
      </StatusBar>
      {dialog === "settings" ? <SettingsDialog /> : null}
      {dialog === "versions" ? <VersionsDialog /> : null}
      {dialog === "connections" ? <ConnectionsDialog /> : null}
      {dialog === "newShow" ? <NewShowDialog /> : null}
      {dialog === "check" && doc ? <CheckDialog /> : null}
      {dialog === "groups" && doc ? <GroupsDialog /> : null}
      {dialog === "code" && doc ? <CodeDialog /> : null}
      {dialog === "print" && doc ? (
        <Suspense fallback={null}>
          <PrintDialog />
        </Suspense>
      ) : null}
      <SideHost />
      <ConfirmHost />
      <AppToast />
    </div>
  );
}

const PAGE_TABS: SegmentedOption<Mode>[] = [
  { value: "stage", label: "Stage", icon: "stage" },
  { value: "lights", label: "Lights", icon: "bulb" },
  { value: "addresses", label: "Addresses", icon: "grid" },
  { value: "desk", label: "Desk", icon: "bench" },
  { value: "sequence", label: "Sequence", icon: "listNum" },
  { value: "show", label: "Show (mode)", icon: "curtain" },
];

/**
 * Under the title bar, only what is always available: the connections on the left, the six pages in the centre, Undo/Redo
 * and Settings on the right. What belongs to one page is inside that page.
 */
function TopBar({ hasDoc, mode }: { hasDoc: boolean; mode: Mode }) {
  const t = useT();
  const deskUndo = useDesk((s) => s.canUndo);
  const deskRedo = useDesk((s) => s.canRedo);
  const locked = useShow((s) => s.locked);
  const canUndo = (useDoc((s) => s.canUndo) || (mode === "desk" && deskUndo)) && !locked;
  const canRedo = (useDoc((s) => s.canRedo) || (mode === "desk" && deskRedo)) && !locked;
  const doc = useDoc((s) => s.doc);
  const mark = useMemo(() => {
    if (!doc) return undefined;
    const p = addressProblems(doc);
    const n = new Set([...p.conflicts.keys(), ...p.outOfRange, ...doc.fixtures.filter((f) => !f.unused && f.address === null).map((f) => f.id)]).size;
    return n ? (n === 1 ? t("1 light has no address or shares it") : t("{n} lights have no address or share it", { n })) : undefined;
  }, [doc, t]);
  return (
    <div className="gv-topbar">
      <div className="gv-topbar__side">
        <ConnectionsButton />
      </div>
      {hasDoc ? (
        <Segmented<Mode>
          ariaLabel={t("Page")}
          value={mode}
          onChange={(m) => void switchMode(t, m)}
          options={PAGE_TABS.map((x) => ({ ...x, label: t(x.label), mark: x.value === "addresses" ? mark : undefined }))}
        />
      ) : (
        <span />
      )}
      <div className="gv-topbar__side gv-topbar__side--end">
        <Button variant="ghost" iconOnly icon="undo" disabled={!canUndo} aria-label={t("Undo")} title={`${t("Undo")} · Ctrl Z`} onClick={undo} />
        <Button variant="ghost" iconOnly icon="redo" disabled={!canRedo} aria-label={t("Redo")} title={`${t("Redo")} · Ctrl Y`} onClick={redo} />
        <Button variant="ghost" icon="settings" disabled={locked} title={`${t("Settings")} · Ctrl ,`} aria-label={t("Settings")} onClick={() => useUi.getState().openSettings()}>
          <span className="gv-bl">{t("Settings")}</span>
        </Button>
      </div>
    </div>
  );
}

/** Bottom line: lights, channels used of 512, conflicts in amber. */
function StatusLine() {
  const t = useT();
  const doc = useDoc((s) => s.doc);
  const info = useMemo(() => {
    if (!doc) return null;
    const p = addressProblems(doc);
    const conflictLights = new Set([...p.conflicts.keys(), ...p.outOfRange]);
    return { lights: doc.fixtures.length, unused: doc.fixtures.filter((f) => f.unused).length, channels: channelsInUse(doc), problems: conflictLights.size, memories: doc.memories.length };
  }, [doc]);
  if (!info) return <span className="ts-muted">{t("No show open")}</span>;
  return (
    <>
      <span>{info.lights === 1 ? t("1 light") : t("{n} lights", { n: info.lights })}</span>
      {info.unused ? <span className="ts-muted">{info.unused === 1 ? t("1 not used") : t("{n} not used", { n: info.unused })}</span> : null}
      <span>{t("{n} channels used of 512", { n: info.channels })}</span>
      {info.problems ? (
        <span className="gv-status-warn">
          <span className="ts-dot ts-dot--sb" />
          {info.problems === 1 ? t("1 light with an address problem") : t("{n} lights with an address problem", { n: info.problems })}
        </span>
      ) : (
        <span className="ts-muted">{t("No address conflicts")}</span>
      )}
      <span className="ts-spacer" />
      <span className="ts-muted">{info.memories === 1 ? t("1 memory") : t("{n} memories", { n: info.memories })}</span>
    </>
  );
}
