import { useLang, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { AppIcon, LauncherMark } from "../components/AppLogos";
import { Menu, type MenuItem } from "../components/Menu";
import { APPS, type AppDef, LAUNCHER_ID } from "../lib/apps";
import { plural } from "../lib/text";
import type { AppStatus, AppsView, InstallProgress } from "../lib/types";
import { headline, isBeta, newestVersion, updateOf, updatesOf } from "../lib/view";
import { isBusy, useStore } from "../state/store";

/** The only page: how the suite is, one card per app, the launcher itself. */
export function AppsScreen() {
  const t = useT();
  const apps = useStore((s) => s.apps);
  if (!apps) return null;
  return (
    <div className="ln-page">
      <Header apps={apps} />
      <div className="ln-grid">
        {APPS.map((def) => {
          const app = apps.apps.find((a) => a.id === def.id);
          return app ? <AppCard key={def.id} def={def} app={app} checked={apps.checkedAt > 0} /> : null;
        })}
      </div>
      <LauncherRow app={apps.launcher} />
      <footer className="ln-foot">
        <p>
          <Icon name="lock" size={12} />
          {t("Works without internet. Your files stay on your computer and do not train AI.")}
        </p>
        <p>
          {t("Designed by Tommaso Ruscitti, built together with Claude (Anthropic).")} {t("Found a problem, or have an idea?")}{" "}
          <button type="button" className="ln-textlink" onClick={() => useStore.getState().setDialog({ kind: "feedback" })}>
            {t("Tell us")}
          </button>
        </p>
      </footer>
    </div>
  );
}

function Header({ apps }: { apps: AppsView }) {
  const t = useT();
  const lang = useLang();
  const checking = useStore((s) => s.checking);
  const busy = useStore(isBusy);
  const waiting = useStore((s) => s.queue.length);
  const { checkUpdates, setDialog } = useStore.getState();
  const h = headline(t, lang, apps, checking);
  const updates = updatesOf(apps);
  return (
    <header className="ln-head">
      <span className={`ln-head__sign ln-head__sign--${h.tone}`}>
        <Icon name={h.tone === "ok" ? "check" : h.tone === "new" ? "download" : h.tone === "off" ? "wifi" : "grid"} size={18} strokeWidth={2.2} />
      </span>
      <div className="ln-head__text" role="status">
        <h1>{h.title}</h1>
        <p>{h.detail}</p>
      </div>
      <Button icon="sync" disabled={busy} onClick={() => void checkUpdates()}>
        {t("Check now")}
      </Button>
      {waiting > 0 ? (
        <Button variant="primary" icon="download" disabled>
          {plural(t, waiting, "1 more update waiting", "{n} more updates waiting")}
        </Button>
      ) : updates.length > 1 && h.tone !== "off" ? (
        <Button variant="primary" icon="download" disabled={busy} onClick={() => setDialog({ kind: "installAll", items: updates })}>
          {t("Update everything ({n})", { n: updates.length })}
        </Button>
      ) : null}
    </header>
  );
}

function AppCard({ def, app, checked }: { def: AppDef; app: AppStatus; checked: boolean }) {
  const t = useT();
  return (
    <article className={app.installed ? "ln-card" : "ln-card ln-card--out"} style={{ ["--app-dark" as string]: def.accent.dark, ["--app-light" as string]: def.accent.light }}>
      <div className="ln-card__top">
        <AppIcon id={def.id} size={44} />
        <div className="ln-card__titles">
          <h2>{def.name}</h2>
          <p>{t(def.about)}</p>
        </div>
        <AppMenu app={app} />
      </div>
      <div className="ln-card__state">
        <State app={app} checked={checked} />
      </div>
      <div className="ln-card__actions">
        <Actions app={app} />
      </div>
    </article>
  );
}

/** Theatre Suite itself: the same information in one line, below the apps. */
function LauncherRow({ app }: { app: AppStatus }) {
  const t = useT();
  return (
    <section className="ln-self" aria-label="Theatre Suite">
      <LauncherMark size={30} />
      <div className="ln-self__text">
        <strong>Theatre Suite</strong>
        <span>{t("This program")}</span>
      </div>
      <State app={app} checked />
      <span className="ln-grow" />
      <Actions app={app} />
      <AppMenu app={app} />
    </section>
  );
}

/** Installed version and state, always in words. */
function State({ app, checked }: { app: AppStatus; checked: boolean }) {
  const t = useT();
  const st = app.status;
  if (!app.installed) return <span className="ln-state">{checked && !newestVersion(app) ? t("Not published yet") : t("Not installed")}</span>;
  return (
    <>
      <span className="ln-version">{app.version ?? t("Installed")}</span>
      {isBeta(app, app.version) ? <span className="ln-beta">Beta</span> : null}
      {st.state === "upToDate" ? (
        <span className="ln-state ln-state--ok">
          <Icon name="check" size={12} strokeWidth={2.8} />
          {t("Up to date")}
        </span>
      ) : st.state === "available" ? (
        <span className="ln-state ln-state--new">{isBeta(app, st.latest) ? t("Beta {v} to try", { v: st.latest }) : t("Version {v} is ready", { v: st.latest })}</span>
      ) : st.state === "held" ? (
        <span className="ln-state" title={t("You chose to stay on this version. There is {v} too.", { v: st.latest })}>
          <Icon name="lock" size={12} />
          {t("You stay on this one")}
        </span>
      ) : null}
    </>
  );
}

function Actions({ app }: { app: AppStatus }) {
  const t = useT();
  const busy = useStore(isBusy);
  const installing = useStore((s) => (s.installing?.app === app.id ? s.installing : null));
  const queued = useStore((s) => s.queue.some((q) => q.app === app.id));
  const removing = useStore((s) => s.removing === app.id);
  const { setDialog, open } = useStore.getState();
  if (installing) return <Progress p={installing} />;
  if (removing) return <Bar label={t("Removing…")} />;
  if (queued) return <span className="ln-state">{t("Waiting its turn")}</span>;
  const update = updateOf(app);
  const newest = newestVersion(app);
  if (!app.installed) {
    return newest ? (
      <Button icon="download" disabled={busy} onClick={() => setDialog({ kind: "install", app: app.id, version: newest })}>
        {t("Install")}
      </Button>
    ) : null;
  }
  return (
    <>
      {app.id !== LAUNCHER_ID ? (
        <Button icon="playF" onClick={() => void open(app.id)}>
          {t("Open")}
        </Button>
      ) : null}
      {update ? (
        <Button variant="primary" icon="download" disabled={busy} onClick={() => setDialog({ kind: "install", app: update.app, version: update.version })}>
          {t("Update")}
        </Button>
      ) : null}
    </>
  );
}

function AppMenu({ app }: { app: AppStatus }) {
  const t = useT();
  const busy = useStore(isBusy);
  const { setDialog, hold, showInFolder } = useStore.getState();
  const isLauncher = app.id === LAUNCHER_ID;
  const items: MenuItem[] = [];
  if (app.versions.length > 0) items.push({ label: t("All versions and what's new"), icon: "history", onSelect: () => setDialog({ kind: "versions", app: app.id }) });
  if (app.version)
    items.push(
      app.held
        ? { label: t("Propose updates again"), icon: "unlock", onSelect: () => void hold(app.id, false) }
        : { label: t("Stay on this version"), icon: "lock", onSelect: () => void hold(app.id, true) },
    );
  if (app.installed && !isLauncher)
    items.push(
      { label: t("Show in folder"), icon: "folderOpen", onSelect: () => void showInFolder(app.id) },
      { label: t("Uninstall…"), icon: "trash", separate: true, disabled: busy, onSelect: () => setDialog({ kind: "uninstall", app: app.id }) },
    );
  return items.length > 0 ? <Menu label={t("More about {name}", { name: app.name })} items={items} /> : null;
}

function Progress({ p }: { p: InstallProgress }) {
  const t = useT();
  if (p.step === "install") return <Bar label={t("Installing {v}…", { v: p.version })} />;
  if (p.total <= 0) return <Bar label={t("Downloading {v}…", { v: p.version })} />;
  const pct = Math.min(100, Math.round((p.received / p.total) * 100));
  return <Bar label={t("Downloading {v}… {p}%", { v: p.version, p: pct })} pct={pct} />;
}

/** Progress bar with its words; without `pct` it only says that something is going on. */
function Bar({ label, pct }: { label: string; pct?: number }) {
  return (
    <div className="ln-progress">
      <span role="status">{label}</span>
      <div className="ln-progress__bar" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span className={pct === undefined ? "ln-progress--busy" : ""} style={pct === undefined ? undefined : { width: `${pct}%` }} />
      </div>
    </div>
  );
}
