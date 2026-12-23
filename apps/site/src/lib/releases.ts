import data from "../data/releases.json";
import { compareVersions, downloadPath, kindOf } from "./release-files";

export interface Asset {
  name: string;
  size: number;
  /** Address on this site (`/api/download/…`), never GitHub's: it works with a private repository too. */
  url: string;
}

export interface Release {
  tag: string;
  app: string;
  version: string;
  publishedAt: string;
  assets: Asset[];
}

/** Every public release, newest first. Filled by scripts/fetch-releases.mjs before each build. */
export const releases: Release[] = data.releases.map((r) => ({
  tag: r.tag,
  app: r.app,
  version: r.version,
  publishedAt: r.publishedAt,
  assets: r.assets.filter((a) => kindOf(a.name)).map((a) => ({ name: a.name, size: a.size, url: downloadPath(r.tag, a.name) })),
}));

const ofKind = (release: Release | undefined, kind: string) => release?.assets.filter((a) => kindOf(a.name)?.kind === kind) ?? [];

/** The newest release of an app (by version number), if there is one. */
export function latestFor(tag: string): Release | undefined {
  return releases.filter((r) => r.app === tag).sort((a, b) => compareVersions(a.version, b.version) || b.publishedAt.localeCompare(a.publishedAt))[0];
}

/** The Windows installer of a release. */
export function installerOf(release: Release | undefined): Asset | undefined {
  return ofKind(release, "installer")[0];
}

/** The disk image for the Mac; there is none for the versions made only for Windows. */
export function macOf(release: Release | undefined): Asset | undefined {
  return ofKind(release, "dmg")[0];
}

/** True from the first release of any app with a file for the Mac: the pages then talk about both systems. */
export const ON_MAC = releases.some((r) => macOf(r));

/** Other files for people (for example the Chrome extension of Diaframma). */
export function extrasOf(release: Release | undefined): Asset[] {
  return ofKind(release, "extra");
}

export function formatSize(bytes: number, lang: "it" | "en" = "it"): string {
  const loc = lang === "en" ? "en-GB" : "it-IT";
  // Non-breaking space: the number and the unit never end up on two lines.
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString(loc, { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(loc)} KB`;
}

export function formatDate(iso: string, lang: "it" | "en" = "it"): string {
  return new Date(iso).toLocaleDateString(lang === "en" ? "en-GB" : "it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Rome" });
}
