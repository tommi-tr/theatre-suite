import { APPS } from "./apps";
import { guides } from "./guides";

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

/** Every page of the site, as the map at the bottom shows it. */
export const SITE_MAP: MapGroup[] = [
  {
    title: "Per cominciare",
    links: [
      { href: "/", label: "Home" },
      { href: "/scarica/", label: "Scarica" },
      { href: "/novita/", label: "Novità" },
    ],
  },
  {
    title: "Le app",
    links: APPS.map((app) => ({
      href: `/app/${app.slug}/`,
      label: app.name,
      children: [{ href: `/app/${app.slug}/istruzioni/`, label: "Istruzioni" }],
    })),
  },
  {
    title: "Guide",
    links: [{ href: "/guide/", label: "Tutte le guide", children: guides.map((g) => ({ href: `/guide/${g.slug}/`, label: g.title })) }],
  },
  {
    title: "Aiuto",
    links: [
      { href: "/domande/", label: "Domande frequenti" },
      { href: "/cerca/", label: "Cerca" },
      { href: "/privacy/", label: "Privacy e condizioni" },
      { href: "/mappa/", label: "Mappa del sito" },
    ],
  },
];

function count(links: MapLink[]): number {
  return links.reduce((n, l) => n + 1 + count(l.children ?? []), 0);
}

export const PAGE_COUNT = SITE_MAP.reduce((n, g) => n + count(g.links), 0);
