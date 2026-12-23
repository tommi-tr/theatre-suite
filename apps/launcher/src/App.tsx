import { useEffect, useState } from "react";
import { I18nProvider, useApplyTheme, useT } from "@theatre-suite/core";
import { Button, TitleBar, Toast } from "@theatre-suite/ui";
import { DICTS, setStaticLang } from "./i18n";
import { api, appWindow } from "./lib/api";
import { useStore } from "./state/store";
import { LauncherMark } from "./components/AppLogos";
import { AppsScreen } from "./screens/Apps";
import { Dialogs } from "./dialogs/Dialogs";

export function App() {
  const preferences = useStore((s) => s.preferences);
  useApplyTheme(preferences?.theme ?? "system");
  useEffect(() => {
    void useStore.getState().init();
    // Coming back to the launcher: an app may have been installed or removed in the meantime.
    const onFocus = () => void useStore.getState().refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  useEffect(() => {
    if (preferences) document.documentElement.lang = preferences.language;
  }, [preferences?.language]);
  if (!preferences) return null;
  setStaticLang(preferences.language);
  return (
    <I18nProvider dicts={DICTS} lang={preferences.language}>
      <Shell />
    </I18nProvider>
  );
}

function Shell() {
  const t = useT();
  const toast = useStore((s) => s.toast);
  const preferences = useStore((s) => s.preferences)!;
  const [maximized, setMaximized] = useState(false);
  const [version, setVersion] = useState("");

  useEffect(() => {
    void api.appInfo().then((i) => setVersion(i.version)).catch(() => {});
  }, []);

  useEffect(() => {
    const w = appWindow();
    if (!w) return;
    const refresh = () => void w.isMaximized().then(setMaximized);
    refresh();
    const stop = w.onResized(refresh);
    return () => {
      void stop.then((f) => f());
    };
  }, []);

  return (
    <div className="ln-shell">
      <TitleBar
        logo={<LauncherMark size={20} />}
        appName="Theatre Suite"
        version={version || undefined}
        actions={<Button variant="ghost" iconOnly icon="settings" aria-label={t("Settings")} title={t("Settings")} onClick={() => useStore.getState().setDialog({ kind: "settings" })} />}
        windowActions={{
          minimize: () => void appWindow()?.minimize(),
          toggleMaximize: () => void appWindow()?.toggleMaximize(),
          close: () => void appWindow()?.close(),
          maximized,
        }}
        labels={{ minimize: t("Minimize"), maximize: t("Maximize"), restore: t("Restore"), close: t("Close") }}
      />
      {preferences.weeklyCheck && !preferences.updateNoticeSeen ? <UpdateNotice /> : null}
      <main className="ln-main">
        <AppsScreen />
      </main>
      <Dialogs />
      {toast ? <Toast message={toast.message} kind={toast.kind} onDone={() => useStore.getState().clearToast()} ms={toast.kind === "error" ? 7000 : 3500} /> : null}
    </div>
  );
}

/** Shown once: the weekly check only looks for news, and starts only after this is read. */
function UpdateNotice() {
  const t = useT();
  const save = useStore((s) => s.savePreferences);
  return (
    <div className="ts-banner" role="status">
      <span className="ts-dot ts-dot--sb" />
      <span style={{ flex: 1 }}>{t("Once a week Theatre Suite looks for new versions on the internet. It only looks: it never downloads or installs anything by itself.")}</span>
      <Button
        variant="sm"
        onClick={async () => {
          await save({ updateNoticeSeen: true });
          void useStore.getState().checkUpdates();
        }}
      >
        {t("OK")}
      </Button>
      <Button variant="sm" onClick={() => void save({ updateNoticeSeen: true, weeklyCheck: false })}>
        {t("Turn off")}
      </Button>
    </div>
  );
}
