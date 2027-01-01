export interface Chapter {
  /** Address of the page, and name of its file: `src/pages/app/<app>/istruzioni/<slug>.astro`. */
  slug: string;
  title: string;
  /** What you can do after reading it: shown in the list and to the search engines. */
  text: string;
}

/** A guide in chapters (only in Italian for now). Ideas and rules: `docs/site/16_scrivere_le_guide.md`. */
export interface Guide {
  /** The `slug` of the app in `src/lib/apps.ts`. */
  app: string;
  /** For the search engines and the previews of the links. */
  description: string;
  /** Under the title of the first page: which chapters are enough to go on stage. */
  lead: string;
  chapters: Chapter[];
  /** Outside the path: always at hand, at the bottom of the menu. */
  extras: Chapter[];
  /** Pages of the same app outside the guide, which exist in English too. */
  tools?: Array<{ path: string; title: string; text: string; en: string }>;
}
