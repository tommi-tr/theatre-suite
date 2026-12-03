import data from "../data/releases.json";

export interface Asset {
  name: string;
  size: number;
  url: string;
  sha256?: string;
}

export interface Release {
  tag: string;
  app: string;
  version: string;
  publishedAt: string;
  url: string;
  assets: Asset[];
}

/** Every public release, newest first. Filled by scripts/fetch-releases.mjs before each build. */
export const releases: Release[] = data.releases as Release[];

/** When the list was read from GitHub (empty if it never was). */
export const releasesFetchedAt: string = data.fetchedAt;

function versionParts(v: string): number[] {
  return v.split(".").map((n) => Number.parseInt(n, 10) || 0);
}

function newer(a: Release, b: Release): boolean {
  const pa = versionParts(a.version);
  const pb = versionParts(b.version);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return a.publishedAt > b.publishedAt;
}

/** The newest release of an app (by version number), if there is one. */
export function latestFor(tag: string): Release | undefined {
  return releases.filter((r) => r.app === tag).reduce<Release | undefined>((best, r) => (!best || newer(r, best) ? r : best), undefined);
}

/** The Windows installer of a release (the only `.exe`). */
export function installerOf(release: Release | undefined): Asset | undefined {
  return release?.assets.find((a) => a.name.toLowerCase().endsWith(".exe"));
}

/** Other files of the release (for example the Chrome extension of Diaframma). */
export function extrasOf(release: Release | undefined): Asset[] {
  return release?.assets.filter((a) => !a.name.toLowerCase().endsWith(".exe")) ?? [];
}

export function formatSize(bytes: number): string {
  // Non-breaking space: the number and the unit never end up on two lines.
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("it-IT", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("it-IT")} KB`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Rome" });
}

/** "0.4.5" → "0.4": the short number shown on the stub of the download ticket. */
export function shortVersion(version: string): string {
  return version.split(".").slice(0, 2).join(".");
}
