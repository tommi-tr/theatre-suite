import { APPS, LAUNCHER_ID, appName } from "./apps";
import type { AppStatus, AppsView, Preferences, RecentFile, VersionInfo } from "./types";
import { compareVersions } from "./view";

/**
 * Sample data for working on the interface in a normal browser (`pnpm dev`, no Tauri). Nothing here runs inside the
 * real app. In the address: `&lang=en`, `&theme=light`, `&notice` (first start), `&beta` (beta versions on) and `&state=` new (nothing installed),
 * ok (everything up to date), offline (the check fails), never (never checked).
 */
const day = 86400;
const now = Math.floor(Date.now() / 1000);
const query = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
const scene = query.get("state") ?? "";

let preferences: Preferences = {
  language: query.get("lang") === "en" ? "en" : "it",
  theme: query.get("theme") === "light" ? "light" : "dark",
  weeklyCheck: true,
  updateNoticeSeen: !query.has("notice"),
  betaVersions: query.has("beta"),
  recentShown: 6,
  recentSort: "modified",
  recentAscending: false,
};

const NOTES = [
  "## Novità\n- **Più veloce** all'avvio.\n- Corretto un errore nella stampa.\n- Nuovi suggerimenti nella guida, più brevi e con le immagini delle schermate aggiornate.\n- I messaggi di errore spiegano che cosa fare invece di dire soltanto che qualcosa non ha funzionato.",
  "Piccole correzioni.",
  "",
];

/** Shown only with the beta versions on. */
const BETA = "0.5.0";

const version = (v: string, i: number): VersionInfo => ({
  version: v,
  published: new Date((now - (i * 9 + 2) * day) * 1000).toISOString(),
  notes: NOTES[i % NOTES.length],
  installable: true,
  kept: i === 1,
  beta: v === BETA,
});

/** Installed version of each app, by its place in the list (others: the newest one). */
const INSTALLED: (string | null)[] = ["0.4.0", "0.3.2", "0.3.2", null];
const HELD = new Set(["granvelo"]);

const versions = scene === "never" ? [] : [BETA, "0.4.0", "0.3.2", "0.3.0", "0.2.1"].map(version);

function withStatus(a: Omit<AppStatus, "status">): AppStatus {
  const latest = a.versions[0]?.version;
  const status: AppStatus["status"] = !a.installed
    ? { state: "notInstalled" }
    : !latest || !a.version
      ? { state: "unknown" }
      : compareVersions(a.version, latest) >= 0
        ? { state: "upToDate" }
        : { state: a.held ? "held" : "available", latest };
  return { ...a, status };
}

function entry(id: string, installed: string | null): AppStatus {
  return withStatus({ id, name: appName(id), installed: installed !== null, version: installed, versions, held: !scene && HELD.has(id) });
}

let apps: AppsView = {
  apps: APPS.map((a, i) => entry(a.id, scene === "new" ? null : scene === "ok" || INSTALLED[i] === undefined ? "0.4.0" : INSTALLED[i])),
  launcher: entry(LAUNCHER_ID, scene ? "0.4.0" : "0.3.2"),
  checkedAt: scene === "never" ? 0 : now - 3 * day,
  error: null,
};

/** What the native side would send: without the betas, unless they are on or installed. */
function shown(): AppsView {
  const pick = (a: AppStatus) => withStatus({ ...a, versions: a.versions.filter((v) => !v.beta || preferences.betaVersions || v.version === a.version) });
  return { ...apps, apps: apps.apps.map(pick), launcher: pick(apps.launcher) };
}

function change(id: string, patch: Partial<AppStatus>): AppsView {
  const edit = (a: AppStatus) => (a.id === id ? withStatus({ ...a, ...patch }) : a);
  apps = { ...apps, apps: apps.apps.map(edit), launcher: edit(apps.launcher) };
  return shown();
}

const recent = (app: string, name: string, folder: string, days: number): RecentFile => ({ app, name, folder, path: `C:\\Teatro\\${folder}\\${name}`, modified: now - days * day, size: 24_000 + days * 7_300 });

const RECENT = [
  recent("cue", "Antigone — serata", "Antigone", 0),
  recent("bardo", "Antigone", "Antigone", 1),
  recent("diaframma", "Musiche Antigone", "Antigone", 4),
  recent("video", "Fondali", "Medea", 9),
  recent("granvelo", "Luci sala grande", "Medea", 12),
  recent("bardo", "Miles gloriosus", "Miles gloriosus", 40),
  recent("cue", "Miles gloriosus — replica", "Miles gloriosus", 55),
  recent("diaframma", "Effetti", "Prove", 70),
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function demo(cmd: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const id = args.appId as string;
  switch (cmd) {
    case "app_info": return { version: apps.launcher.version, os: "demo" };
    case "settings_load": return preferences;
    case "settings_save": preferences = args.preferences as Preferences; return;
    case "apps_status": return shown();
    case "recent_files": return scene === "new" || scene === "never" ? [] : RECENT.filter((f) => apps.apps.some((a) => a.id === f.app && a.installed)).slice(0, preferences.recentShown);
    case "app_open_recent":
    case "recent_show_in_folder": return;
    case "updates_check_if_due": return null;
    case "updates_check":
      await wait(700);
      if (scene === "offline") return { ...shown(), error: "OFFLINE" };
      apps = { ...apps, checkedAt: now };
      return shown();
    case "app_install":
      await wait(2500);
      return change(id, { installed: true, version: args.version as string, held: args.keep as boolean });
    case "app_uninstall":
      await wait(1200);
      return change(id, { installed: false, version: null, held: false });
    case "app_hold": return change(id, { held: args.keep as boolean });
    default: return;
  }
}
