/** Shapes of what the native side sends (see crates/launcher-core/src/view.rs and src-tauri/src/lib.rs). */

export interface Preferences {
  language: "it" | "en";
  theme: "dark" | "light" | "system";
  weeklyCheck: boolean;
  updateNoticeSeen: boolean;
  /** Show and propose the beta versions too. */
  betaVersions: boolean;
  /** How many recent files the page lists. */
  recentShown: number;
  /** The column the recent files are sorted by. */
  recentSort: RecentColumn;
  /** From the smallest (A to Z, oldest first) or the other way round. */
  recentAscending: boolean;
}

export type RecentColumn = "name" | "folder" | "app" | "modified" | "size";

export type UpdateStatus =
  | { state: "notInstalled" }
  | { state: "upToDate" }
  | { state: "available"; latest: string }
  | { state: "held"; latest: string }
  | { state: "unknown" };

export interface VersionInfo {
  version: string;
  /** ISO date, "" when unknown. */
  published: string;
  notes: string;
  /** There is a verified installer for this computer. */
  installable: boolean;
  /** Installer already on this computer. */
  kept: boolean;
  /** A version to try, not yet for everybody. */
  beta: boolean;
}

export interface AppStatus {
  id: string;
  name: string;
  installed: boolean;
  /** Installed version; null also when it cannot be read. */
  version: string | null;
  status: UpdateStatus;
  /** Every published version, newest first. */
  versions: VersionInfo[];
  /** The person keeps the installed version (no update offered). */
  held: boolean;
}

export interface AppsView {
  apps: AppStatus[];
  launcher: AppStatus;
  /** Seconds since 1970 of the last successful check (0 = never). */
  checkedAt: number;
  /** Why the check just made failed: OFFLINE, NOT_FOUND, SERVER or BAD_LIST. */
  error: string | null;
}

export interface RecentFile {
  app: string;
  path: string;
  /** File name without the extension. */
  name: string;
  folder: string;
  /** Seconds since 1970 of the last change (0 = unknown). */
  modified: number;
  /** Bytes. */
  size: number;
}

export interface InstallProgress {
  app: string;
  version: string;
  step: "download" | "install";
  received: number;
  total: number;
}
