import saved from "../data/releases.json";
import { REPO } from "../config";
import { APPS, LAUNCHER } from "../lib/apps";
import { Releases } from "./releases";

/** One for every running instance, so its memory of the list is shared by the requests. */
export const siteReleases = new Releases({
  repo: REPO,
  apps: [LAUNCHER, ...APPS].map((a) => a.tag),
  saved,
  token: process.env.GITHUB_RELEASES_TOKEN?.trim() || undefined,
});
