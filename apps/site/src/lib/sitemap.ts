import { APPS } from "./apps";
import { guidesFor } from "./guides";
import { lp, type Lang } from "../i18n";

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

/** Every page of the site, as the site map page shows it. */
export function siteMap(lang: Lang): MapGroup[] {
  const en = lang === "en";
  return [
    {
      title: en ? "Getting started" : "Per cominciare",
      links: [
        { href: lp(lang, "/"), label: "Home" },
        { href: lp(lang, "/scarica/"), label: en ? "Download" : "Scarica" },
        { href: lp(lang, "/prove/"), label: en ? "Rehearsals online" : "Prove online" },
        { href: lp(lang, "/prove/esempio/"), label: en ? "Rehearsals: an example" : "Prove: un esempio" },
        { href: lp(lang, "/novita/"), label: en ? "News" : "Novità" },
      ],
    },
    {
      title: en ? "The apps" : "Le app",
      links: APPS.map((app) => ({
        href: lp(lang, `/app/${app.slug}/`),
        label: app.name,
        children: [{ href: lp(lang, `/app/${app.slug}/istruzioni/`), label: en ? "Instructions" : "Istruzioni" }],
      })),
    },
    {
      title: en ? "Guides" : "Guide",
      links: [
        {
          href: lp(lang, "/guide/"),
          label: en ? "All guides" : "Tutte le guide",
          children: guidesFor(lang).map((g) => ({ href: lp(lang, `/guide/${g.slug}/`), label: g.title })),
        },
      ],
    },
    {
      title: en ? "Help" : "Aiuto",
      links: [
        { href: lp(lang, "/domande/"), label: en ? "Frequently asked questions" : "Domande frequenti" },
        { href: lp(lang, "/cerca/"), label: en ? "Search" : "Cerca" },
        { href: lp(lang, "/privacy/"), label: en ? "Privacy and terms" : "Privacy e condizioni" },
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
