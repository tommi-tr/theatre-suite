import { useLang, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { AppIcon, LauncherMark } from "../components/AppLogos";
import { Menu, type MenuItem } from "../components/Menu";
import { APPS, type AppDef, appName, LAUNCHER_ID } from "../lib/apps";
import { openLink } from "../lib/api";
import { fmtDate, fmtSize } from "../lib/format";
import { guideUrl, SITE_URL } from "../lib/site";
import { plural } from "../lib/text";
import type { AppStatus, AppsView, InstallProgress, RecentColumn } from "../lib/types";
import { headline, isBeta, newestVersion, nextSort, sortRecent, updateOf, updatesOf } from "../lib/view";
import { isBusy, useStore } from "../state/store";

/** The only page: the launcher and how the suite is, one card per app, the files opened lately, the site. */
export function AppsScreen() {
  const t = useT();
  const apps = useStore((s) => s.apps);
  if (!apps) return null;
  return (
    <div className="ln-page">
      <Header apps={apps} />
      <div className="ln-grid">
        <LauncherCard app={apps.launcher} />
        {APPS.map((def) => {
          const app = apps.apps.find((a) => a.id === def.id);
          return app ? <AppCard key={def.id} def={def} app={app} checked={apps.checkedAt > 0} /> : null;
        })}
      </div>
      <Website />
      <Recent />
      <footer className="ln-foot">
        <p className="ln-foot__first">
          <Icon name="message" size={12} />
          {t("Found a problem, or have an idea?")}{" "}
          <button type="button" className="ln-textlink" onClick={() => useStore.getState().setDialog({ kind: "feedback" })}>
            {t("Tell us")}
          </button>
        </p>
        <p>
          <Icon name="lock" size={12} />
          {t("The apps work without internet. Your files stay on your computer and do not train AI.")}
        </p>
        <p>{t("© 2027 Theatre Suite, by Tommaso Ruscitti. All rights reserved.")}</p>
      </footer>
    </div>
  );
}

/** The website: two sentences, each starting its own line, with the address and the planner in bold. */
function Website() {
  const t = useT();
  const text = t("On the website {site} you find the guides to every app and the frequently asked questions. With {planner} you know in advance who in the cast is coming and which scenes you can rehearse, without chasing anyone.");
  // The address and the name of the planner are in bold, wherever each language puts them.
  const bold: Record<string, string> = { "{site}": SITE_URL.replace("https://", "www."), "{planner}": t("Plan rehearsals") };
  return (
    <section className="ln-site">
      <Icon name="window" size={24} />
      <p>
        {text.split(/(?<=\.) /).map((sentence) => (
          <span key={sentence}>
            {/* The word before a name in bold ("With", "Con") never stays alone at the end of a line. */}
            {sentence.replace(" {planner}", "\u00a0{planner}").split(/(\{site\}|\{planner\})/).map((part) => (bold[part] ? <strong key={part}>{bold[part]}</strong> : part))}
          </span>
        ))}
      </p>
      <Button onClick={() => void openSite()}>{t("Go to the website")}</Button>
    </section>
  );
}

/** The name of the program, and on the other side how the suite is, next to what can be done about it. */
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
      <div className="ln-brand">
        <LauncherMark size={48} />
        <div>
          <h1>Theatre Suite</h1>
          <p>{t("The apps for your theatre")}</p>
        </div>
      </div>
      <div className="ln-check-now">
        <div className={`ln-status ln-status--${h.tone}`} role="status">
          <span className="ln-status__sign">
            <Icon name={h.tone === "ok" ? "check" : h.tone === "new" ? "download" : h.tone === "off" ? "wifi" : "grid"} size={14} strokeWidth={2.4} />
          </span>
          <div>
            <strong>{h.title}</strong>
            <span>{h.detail}</span>
          </div>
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
      </div>
    </header>
  );
}

/** The launcher itself: the first card, with the same information as an app. */
function LauncherCard({ app }: { app: AppStatus }) {
  const t = useT();
  return (
    <article className="ln-card ln-card--self">
      <div className="ln-card__top">
        <LauncherMark size={44} />
        <div className="ln-card__titles">
          <h2>Launcher</h2>
          <p>{t("Installs and updates the apps")}</p>
        </div>
        <AppMenu app={app} />
      </div>
      <div className="ln-card__state">
        <State app={app} checked />
      </div>
      <div className="ln-card__actions">
        <Actions app={app} />
      </div>
    </article>
  );
}

/** The files opened lately in the apps, as a file manager lists them: the name opens the file, the folder its folder. */
function Recent() {
  const t = useT();
  const lang = useLang();
  const recent = useStore((s) => s.recent);
  const { recentSort, recentAscending } = useStore((s) => s.preferences)!;
  const { openRecent, showRecentFolder, savePreferences } = useStore.getState();
  const columns: { id: RecentColumn; label: string; className?: string }[] = [
    { id: "name", label: t("Name") },
    { id: "folder", label: t("Folder") },
    { id: "app", label: t("App"), className: "ln-recent__app" },
    { id: "modified", label: t("Modified") },
    { id: "size", label: t("Size"), className: "ln-recent__size" },
  ];
  return (
    <section className="ln-recent" aria-labelledby="ln-recent-title">
      <h2 id="ln-recent-title">{t("Recent files")}</h2>
      {recent.length === 0 ? (
        <p>{t("The files you open in the apps will appear here.")}</p>
      ) : (
        <table>
          <thead>
            <tr>
              {columns.map((c) => {
                const sorted = c.id === recentSort;
                return (
                  <th key={c.id} scope="col" className={c.className} aria-sort={sorted ? (recentAscending ? "ascending" : "descending") : undefined}>
                    <button type="button" className="ln-recent__sort" title={t("Sort by this column")} onClick={() => void savePreferences(nextSort(recentSort, recentAscending, c.id))}>
                      <span>{c.label}</span>
                      {sorted ? (
                        <svg className={recentAscending ? "ln-recent__up" : undefined} width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                          <path d="M2 3.5 5 6.5 8 3.5" />
                        </svg>
                      ) : null}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortRecent(recent, recentSort, recentAscending, lang).map((f) => (
              <tr key={`${f.app}:${f.path}`}>
                <td>
                  <button type="button" className="ln-recent__file" title={f.path} onClick={() => void openRecent(f)}>
                    <AppIcon id={f.app} size={24} />
                    <span>{f.name}</span>
                  </button>
                </td>
                <td>
                  <button type="button" className="ln-recent__folder" title={t("Open the folder")} onClick={() => void showRecentFolder(f)}>
                    <Icon name="folderOpen" size={14} />
                    <span>{f.folder}</span>
                  </button>
                </td>
                <td className="ln-recent__app">{appName(f.app)}</td>
                <td>{f.modified ? fmtDate(new Date(f.modified * 1000), lang) : ""}</td>
                <td className="ln-recent__size">{fmtSize(f.size, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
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

const openSite = () => openLink(SITE_URL);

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
      ) : !update && app.versions.length > 0 ? (
        <Button icon="history" onClick={() => setDialog({ kind: "versions", app: app.id })}>
          {t("What's new")}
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
  const lang = useLang();
  const { setDialog, hold } = useStore.getState();
  const isLauncher = app.id === LAUNCHER_ID;
  const items: MenuItem[] = [];
  if (!isLauncher) items.push({ label: t("Guide on the website"), icon: "book", onSelect: () => void openLink(guideUrl(app.id, lang)) });
  if (app.versions.length > 0) items.push({ label: t("All versions and what's new"), icon: "history", onSelect: () => setDialog({ kind: "versions", app: app.id }) });
  if (app.version)
    items.push(
      app.held
        ? { label: t("Propose updates again"), icon: "unlock", onSelect: () => void hold(app.id, false) }
        : { label: t("Stay on this version"), icon: "lock", onSelect: () => void hold(app.id, true) },
    );
  if (app.installed && !isLauncher)
    items.push(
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
