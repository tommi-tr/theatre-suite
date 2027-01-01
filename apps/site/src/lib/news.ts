import type { AppInfo } from "./apps";
import { CHANGES, FIRST_RELEASE_QUOTES } from "../data/changes";
import { compareVersions } from "./release-files";
import { releases } from "./releases";
import type { Lang } from "../i18n";

const FIRST = { it: "La prima versione pubblicata.", en: "The first published version." };

/** The releases of the given apps, newest first, with what changes in each. */
export function news(apps: AppInfo[], lang: Lang) {
  return releases.flatMap((release) => {
    const app = apps.find((a) => a.tag === release.app);
    if (!app) return [];
    const oldest = releases.filter((r) => r.app === release.app).sort((a, b) => compareVersions(a.version, b.version)).at(-1);
    const first = oldest?.tag === release.tag;
    return [{ release, app, quote: first ? FIRST_RELEASE_QUOTES[release.app]?.[lang] : undefined, what: CHANGES[release.tag]?.[lang] ?? (first ? FIRST[lang] : undefined) }];
  });
}
