import type { Lang, TFunc } from "@theatre-suite/core";
import { fmtDate } from "./format";
import { plural } from "./text";
import { appName } from "./apps";
import type { AppStatus, AppsView, RecentColumn, RecentFile } from "./types";

/** An installation asked for: which app, which version, and whether to stay on it. */
export interface Install {
  app: string;
  version: string;
  /** No update is proposed while this version is installed. */
  keep?: boolean;
}

/** Compares "1.2.3" versions. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** The newest version that can be installed on this computer. */
export const newestVersion = (a: AppStatus): string | null => a.versions.find((v) => v.installable)?.version ?? null;

/** Is this version of the app a beta? */
export const isBeta = (a: AppStatus | null | undefined, version: string | null): boolean => !!a?.versions.some((v) => v.version === version && v.beta);

/** The update to propose for an app, if there is one. */
export const updateOf = (a: AppStatus): Install | null => (a.status.state === "available" ? { app: a.id, version: a.status.latest } : null);

/** Every update to propose. Theatre Suite goes last, because it closes to update. */
export const updatesOf = (v: AppsView): Install[] => [...v.apps, v.launcher].flatMap((a) => updateOf(a) ?? []);

export interface Headline {
  tone: "ok" | "new" | "off" | "plain";
  title: string;
  detail: string;
}

/** The line at the top of the page: how the suite is, and when it was last checked. */
export function headline(t: TFunc, lang: Lang, v: AppsView, checking: boolean): Headline {
  const checked = v.checkedAt ? t("Last check: {date}", { date: fmtDate(new Date(v.checkedAt * 1000), lang) }) : t("Never checked");
  if (checking) return { tone: "plain", title: t("Looking for new versions…"), detail: checked };
  if (v.error === "OFFLINE") return { tone: "off", title: t("No internet connection"), detail: `${t("The apps open and work as usual.")} ${checked}` };
  if (v.error) return { tone: "off", title: t("The new versions cannot be checked right now"), detail: `${t("The apps open and work as usual.")} ${checked}` };
  const updates = updatesOf(v).length;
  if (updates > 0) return { tone: "new", title: plural(t, updates, "1 update available", "{n} updates available"), detail: checked };
  if (!v.checkedAt) return { tone: "plain", title: t("The apps of the suite"), detail: t("Press “Check now” to see the versions available.") };
  if (!v.apps.some((a) => a.installed)) return { tone: "plain", title: t("Install the apps you need"), detail: checked };
  return { tone: "ok", title: t("Everything is up to date"), detail: checked };
}

/** The recent files in the order of a column, as a file manager does: equal values keep the newest first. */
export function sortRecent(files: RecentFile[], column: RecentColumn, ascending: boolean, lang: Lang): RecentFile[] {
  const words = new Intl.Collator(lang, { numeric: true, sensitivity: "base" });
  const compare: Record<RecentColumn, (a: RecentFile, b: RecentFile) => number> = {
    name: (a, b) => words.compare(a.name, b.name),
    folder: (a, b) => words.compare(a.folder, b.folder),
    app: (a, b) => words.compare(appName(a.app), appName(b.app)),
    modified: (a, b) => a.modified - b.modified,
    size: (a, b) => a.size - b.size,
  };
  const way = ascending ? 1 : -1;
  return [...files].sort((a, b) => way * compare[column](a, b) || b.modified - a.modified);
}

/** A click on a column title: the other way round if the list is already sorted by it; dates and sizes start from the largest. */
export const nextSort = (current: RecentColumn, ascending: boolean, clicked: RecentColumn): { recentSort: RecentColumn; recentAscending: boolean } => ({
  recentSort: clicked,
  recentAscending: current === clicked ? !ascending : clicked !== "modified" && clicked !== "size",
});
