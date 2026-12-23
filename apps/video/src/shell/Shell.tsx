import { useCallback, useEffect, useRef, useState } from "react";
import { basename, modKey, useT, type TFunc } from "@theatre-suite/core";
import { AlertBand, AppLogo, Button, ConfirmHost, Segmented, StatusBar, TitleBar, useBackToLauncher, useKeepAwake } from "@theatre-suite/ui";
import { api, appWindow, isDemo, isTauri, onEvent } from "../lib/api";
import { cancelAutosave, confirmDiscard, newDocDialog, openDemo, openDocDialog, openDocPath, restoreAutosave, saveDoc, startAutosave } from "../lib/files";
import { startMedia, useMedia } from "../lib/media";
import { startSlideWatch } from "../lib/slides";
import { startDrops } from "../lib/drops";
import { APP_NAME, LOGO } from "../lib/version";
import { useDoc } from "../store/doc";
import { startStage } from "../store/stage";
import { useStage } from "../store/stage";
import { MODES, useUi, type Mode } from "../store/ui";
import { FileMenu } from "../common/FileMenu";
import { SettingsDialog } from "../common/SettingsDialog";
import { VersionsDialog } from "../common/VersionsDialog";
import { NewShowDialog } from "../common/NewShowDialog";
import { AppToast } from "../common/AppToast";
import { BusyVeil } from "../common/BusyVeil";
import { CheckDialog } from "../check/CheckDialog";
import { SlidesHelp } from "../common/SlidesHelp";
import { ScreensDialog } from "../outputs/ScreensDialog";
import { ScreensPill } from "../outputs/ScreensPill";
import { TextDialog } from "../prepare/TextDialog";
import { PrepareMode, PrepareStatus } from "../prepare/PrepareMode";
import { ShowMode, ShowStatus } from "../show/ShowMode";
import { LockButton, LockVeil, lockBlocks } from "../show/Lock";
import { StartScreen } from "./StartScreen";

export function Shell() {
  const t = useT();
  const show = useDoc((s) => s.show);
  const filePath = useDoc((s) => s.filePath);
  const dirty = useDoc((s) => s.dirty);
  const band = useDoc((s) => s.band);
  const mode = useUi((s) => s.mode);
  const dialog = useUi((s) => s.dialog);
  const projecting = useStage((s) => s.outputs.length > 0);
  useKeepAwake(mode === "show" || projecting);
  const banner = useUi((s) => s.banner);
  const missing = useMedia((s) => s.missing);
  const broken = useMedia((s) => s.broken);
  const [maximized, setMaximized] = useState(false);

  // Addresses of the media, the projector of the open show, files dropped on the window, changed presentations.
  // They start once: a change of language must not touch what is on the screens.
  const said = useRef(t);
  said.current = t;
  useEffect(() => {
    const tr: TFunc = (key, vars) => said.current(key, vars);
    const stops = [startMedia(), startStage(tr), startDrops(tr), startSlideWatch()];
    return () => stops.forEach((f) => f());
  }, []);

  // Startup: file passed on the command line, crash recovery offered ("Recupera"); the demo show with /?demo.
  useEffect(() => {
    let disposed = false;
    const stops: Array<() => void> = [];
    (async () => {
      if (isTauri) {
        try {
          const s = await api.sessionStart();
          if (disposed) return;
          if (s.openFile) await openDocPath(t, s.openFile);
          // After a crash the last state is offered, never applied by itself; after a normal exit there is nothing to recover.
          if (s.crashed && s.autosave) useUi.getState().setBanner("crashRestoreAvailable", s.autosave);
          else if (s.autosave) await api.autosaveClear().catch(() => {});
        } catch (e) {
          useUi.getState().showToast(String(e), "error");
        }
        stops.push(
          await onEvent<string>("open-file", async (path) => {
            if (await confirmDiscard(t)) await openDocPath(t, path);
          }),
        );
        stops.push(startAutosave());
      } else if (isDemo && !new URLSearchParams(location.search).has("start")) {
        await openDemo();
      }
    })();
    return () => {
      disposed = true;
      stops.forEach((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Window state and safe close: unsaved changes are asked about, then the autosave is no longer needed.
  useEffect(() => {
    const stops: Array<Promise<() => void>> = [];
    const refresh = () => appWindow.isMaximized().then(setMaximized);
    refresh();
    stops.push(appWindow.onResized(refresh));
    stops.push(
      appWindow.onCloseRequested(async (event) => {
        event.preventDefault();
        if (!(await confirmDiscard(t))) return;
        // No pending autosave may land after the clear: it is cancelled, not flushed.
        await cancelAutosave();
        await api.autosaveClear().catch(() => {});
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
      const mod = modKey(e);
      const typing = !!(e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");
      const hasDoc = !!useDoc.getState().show;
      // Lock (Show): no other file, settings, undo or mode; saving still works.
      if (lockBlocks(e)) {
        e.preventDefault();
        return;
      }
      if (mod && !e.shiftKey && k === "s") {
        e.preventDefault();
        // A key held down repeats: one save is enough.
        if (hasDoc && !e.repeat) void saveDoc(t);
      } else if (mod && e.shiftKey && e.code === "KeyS") {
        e.preventDefault();
        if (hasDoc && !e.repeat) void saveDoc(t, true);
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
        useDoc.getState().undo();
      } else if (mod && ((k === "y" && !typing) || (e.shiftKey && e.code === "KeyZ" && !typing))) {
        e.preventDefault();
        useDoc.getState().redo();
      } else if (mod && !e.shiftKey && /^Digit[12]$/.test(e.code) && hasDoc) {
        e.preventDefault();
        ui.setMode(MODES[Number(e.code.slice(5)) - 1]!);
      }
    },
    [t],
  );
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  const home = useBackToLauncher(
    band,
    { available: api.launcherAvailable, open: api.openLauncher, onError: (e) => useUi.getState().showToast(String(e), "error") },
    (name) => t("Back to Theatre Suite · {show}", { show: name }),
  );
  const docLabel = show?.title.trim() || t("Untitled show");
  const fileLabel = !show ? undefined : filePath ? basename(filePath).replace(/\.tvideo$/i, "") : `${docLabel} · ${t("not saved yet")}`;
  // The file name already says "not saved yet": the state on its right only says what is kept.
  const saveState = !show
    ? undefined
    : dirty
      ? { text: isTauri ? t("Unsaved changes · copy kept") : t("Unsaved changes"), dirty }
      : filePath
        ? { text: t("Saved"), dirty }
        : undefined;
  return (
    <div className="ts-app vd-app" data-mode={show ? mode : undefined}>
      <TitleBar
        logo={<AppLogo accentPath={LOGO.accent} inkPath={LOGO.ink} label="Video" size={20} strokeWidth={LOGO.stroke(20)} />}
        appName=""
        show={band}
        {...home}
        fileName={fileLabel}
        saveState={saveState}
        version={APP_NAME}
        center={
          show ? (
            <Segmented<Mode>
              ariaLabel={t("Mode")}
              value={mode}
              onChange={(m) => useUi.getState().setMode(m)}
              options={[
                { value: "prepare", label: t("Prepare"), icon: "pencil" },
                { value: "show", label: t("Show (mode)"), icon: "curtain" },
              ]}
            />
          ) : null
        }
        actions={
          <>
            {show ? <ScreensPill /> : null}
            {show && mode === "show" ? <LockButton /> : null}
            <FileMenu />
            <Button variant="ghost" iconOnly icon="settings" title={`${t("Settings")} · Ctrl ,`} aria-label={t("Settings")} onClick={() => useUi.getState().openSettings()} />
          </>
        }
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
            ? t("Video was closed unexpectedly. Your work has been recovered: nothing was sent to the screens.")
            : t("Video was closed unexpectedly. The show as it was a moment before can be recovered.")}
          <span className="ts-spacer" />
          {banner.kind === "crashRestoreAvailable" && banner.data ? (
            <Button
              variant="sm"
              icon="reset"
              onClick={async () => {
                if (!(await confirmDiscard(t))) return;
                const ok = await restoreAutosave(banner.data!);
                useUi.getState().setBanner(ok ? "crashRestored" : null);
              }}
            >
              {t("Recover")}
            </Button>
          ) : null}
          <Button variant="sm" icon="x" onClick={() => useUi.getState().setBanner(null)}>
            {t("Dismiss")}
          </Button>
        </div>
      ) : null}
      {show && missing.length ? (
        <AlertBand tone="stop" title={missing.length === 1 ? t("A file is missing:") : t("{n} files are missing:", { n: missing.length })} action={{ label: t("Check everything"), icon: "check", onClick: () => useUi.getState().openDialog("check") }}>
          {missing.slice(0, 3).map((m) => basename(m)).join(", ")}
        </AlertBand>
      ) : null}
      {show && broken.length ? (
        <AlertBand tone="stop" title={broken.length === 1 ? t("{name} does not play on this computer", { name: basename(broken[0]!) }) : t("{n} videos do not play on this computer", { n: broken.length })} action={{ label: t("Check everything"), icon: "check", onClick: () => useUi.getState().openDialog("check") }}>
          {broken.length > 1 ? broken.slice(0, 3).map((m) => basename(m)).join(", ") : t("On the screens it stays black. The check says what to do.")}
        </AlertBand>
      ) : null}
      <main className="vd-body">{!show ? <StartScreen /> : mode === "prepare" ? <PrepareMode /> : <ShowMode />}</main>
      <StatusBar>{!show ? <span className="ts-muted">{t("No show open")}</span> : mode === "prepare" ? <PrepareStatus /> : <ShowStatus />}</StatusBar>
      {dialog === "settings" ? <SettingsDialog /> : null}
      {dialog === "versions" ? <VersionsDialog /> : null}
      {dialog === "newShow" ? <NewShowDialog /> : null}
      {dialog === "slidesHelp" ? <SlidesHelp /> : null}
      {show && dialog === "screens" ? <ScreensDialog /> : null}
      {show && dialog === "check" ? <CheckDialog /> : null}
      {show && dialog === "text" ? <TextDialog /> : null}
      <BusyVeil />
      <LockVeil />
      <ConfirmHost />
      <AppToast />
    </div>
  );
}
