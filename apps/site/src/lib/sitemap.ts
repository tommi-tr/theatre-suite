import { APPS } from "./apps";
import { CHROME_PATH, LIGHTS_PATH } from "../config";
import { lp, type Lang } from "../i18n";
import { chapterPath, guideOf, pagesOf } from "../guide";

export interface MapLink {
  href: string;
  label: string;
  /** Pages that hang under this one. */
  children?: MapLink[];
}

export interface MapGroup {
  title: string;
  links: MapLink[];
}

/** The chapters of the guide of an app, if it has one. */
function chaptersOf(app: string): MapLink[] | undefined {
  const guide = guideOf(app);
  return guide && pagesOf(guide).map((c) => ({ href: chapterPath(app, c.slug), label: c.title }));
}

/** Every page of the site, as the site map page shows it. */
export function siteMap(lang: Lang): MapGroup[] {
  const en = lang === "en";
  return [
    {
      title: en ? "Getting started" : "Per cominciare",
      links: [
        { href: lp(lang, "/"), label: "Home" },
        { href: lp(lang, "/scarica/"), label: en ? "Download and install" : "Scarica e installa" },
        { href: lp(lang, "/novita/"), label: en ? "News" : "Novità" },
      ],
    },
    {
      title: en ? "The apps" : "Le app",
      links: APPS.map((app) => ({
        href: lp(lang, `/app/${app.slug}/`),
        label: app.name,
        children: [
          {
            href: lp(lang, `/app/${app.slug}/istruzioni/`),
            label: en ? "Instructions" : "Istruzioni",
            // The chapters are only in Italian for now.
            ...(en ? {} : { children: chaptersOf(app.slug) }),
          },
          ...(app.slug === "diaframma" ? [{ href: lp(lang, CHROME_PATH), label: en ? "Chrome extension" : "Estensione Chrome" }] : []),
          ...(app.slug === "granvelo" ? [{ href: lp(lang, LIGHTS_PATH), label: en ? "Dynamic memories" : "Memorie dinamiche" }] : []),
        ],
      })),
    },
    {
      title: en ? "Rehearsals online" : "Prove online",
      links: [
        { href: lp(lang, "/prove/"), label: en ? "Plan rehearsals" : "Organizza le prove" },
        { href: lp(lang, "/prove/esempio/"), label: en ? "An example" : "Un esempio" },
      ],
    },
    {
      title: en ? "Help" : "Aiuto",
      links: [
        { href: lp(lang, "/domande/"), label: en ? "Frequently asked questions" : "Domande frequenti" },
        { href: lp(lang, "/guide/"), label: en ? "All the instructions" : "Tutte le istruzioni" },
        { href: lp(lang, "/cerca/"), label: en ? "Search" : "Cerca" },
        {
          href: lp(lang, "/privacy/"),
          label: en ? "Privacy and terms" : "Privacy e condizioni",
          children: [{ href: lp(lang, "/licenze/"), label: en ? "Licences" : "Licenze" }],
        },
        { href: lp(lang, "/mappa/"), label: en ? "Site map" : "Mappa del sito" },
      ],
    },
  ];
}

function count(links: MapLink[]): number {
  return links.reduce((n, l) => n + 1 + count(l.children ?? []), 0);
}

export function pageCount(lang: Lang): number {
  return siteMap(lang).reduce((n, g) => n + count(g.links), 0);
}
