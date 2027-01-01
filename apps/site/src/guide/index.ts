import * as registered from "./registered";
import type { Chapter, Guide } from "./types";

/** The menu, the first page of each guide, the site map and the "before / after" links read this list. */
export const GUIDES: Guide[] = Object.values(registered);

export const guideOf = (app: string): Guide | undefined => GUIDES.find((g) => g.app === app);
export const guidePath = (app: string) => `/app/${app}/istruzioni/`;
export const chapterPath = (app: string, slug: string) => `${guidePath(app)}${slug}/`;
/** Every page after the first one. */
export const pagesOf = (guide: Guide): Chapter[] => [...guide.chapters, ...guide.extras];

/** The app a page is about, from its address: the chapters do not have to repeat it. */
export function appOfPage(pathname: string): string {
  const app = /\/app\/([^/]+)\//.exec(pathname)?.[1];
  if (!app) throw new Error(`Not a page of an app: ${pathname}`);
  return app;
}
