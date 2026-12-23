export type Lang = "it" | "en";
export const LANGS: Lang[] = ["it", "en"];

/** Address of a page in the given language ("/scarica/" → "/en/scarica/"). */
export function lp(lang: Lang, path: string): string {
  return lang === "en" ? `/en${path}` : path;
}

/** The same page in the other language. */
export function otherPath(lang: Lang, pathname: string): string {
  return lang === "it" ? `/en${pathname}` : pathname.replace(/^\/en(?=\/|$)/, "") || "/";
}

export function pick<T>(lang: Lang, it: T, en: T): T {
  return lang === "it" ? it : en;
}

/** Shared strings (menu, footer, ticket). Page texts live in the page views. */
export const UI = {
  it: {
    nav: { compagnia: "La compagnia", scarica: "Scarica", prove: "Prove", guide: "Guide", domande: "Domande", novita: "Novità", cerca: "Cerca" },
    menu: "Menu principale",
    skip: "Vai al contenuto",
    switchTo: "English",
    switchShort: "EN",
    footMap: "Mappa del sito",
    footPrivacy: "Privacy e condizioni",
    footIssue: "Segnala un problema",
    copyright: "© 2026 Theatre Suite. Tutti i diritti riservati.",
    attribution: "Caratteri Geist, di Vercel (licenza SIL OFL). Il sito è ospitato da Vercel.",
    defaultDescription: "Le app per portare in scena il tuo spettacolo: suono, copioni, produzione, luci, proiezioni e regia dal vivo. Gratuite, per Windows e Mac.",
    titleTail: "App per il teatro amatoriale",
    kicker: "Ingresso libero",
    launcherSub: "Il launcher: da qui installi tutto",
    download: "Scarica per Windows",
    downloadMac: "Scarica per Mac",
    soon: "In arrivo",
    metaWin: "Windows 10 e 11 · versione",
    metaMac: "Mac · versione",
    notPublished: "Non ancora pubblicata",
    pausedTitle: "Per ora non ci sono release",
    pausedText: "I pulsanti di download sono disattivati. Il sito è già aperto: torna a trovarci presto.",
    pausedMeta: "Download non ancora attivo",
  },
  en: {
    nav: { compagnia: "The company", scarica: "Download", prove: "Rehearsals", guide: "Guides", domande: "FAQ", novita: "News", cerca: "Search" },
    menu: "Main menu",
    skip: "Skip to content",
    switchTo: "Italiano",
    switchShort: "IT",
    footMap: "Site map",
    footPrivacy: "Privacy and terms",
    footIssue: "Report a problem",
    copyright: "© 2026 Theatre Suite. All rights reserved.",
    attribution: "Geist fonts by Vercel (SIL OFL license). The site is hosted by Vercel.",
    defaultDescription: "Apps to put your show on stage: sound, scripts, production, lighting, projections and live show control. Free, for Windows and Mac.",
    titleTail: "Apps for amateur theatre",
    kicker: "Free admission",
    launcherSub: "The launcher: install everything from here",
    download: "Download for Windows",
    downloadMac: "Download for Mac",
    soon: "Coming soon",
    metaWin: "Windows 10 and 11 · version",
    metaMac: "Mac · version",
    notPublished: "Not published yet",
    pausedTitle: "There are no releases for now",
    pausedText: "The download buttons are turned off. The site is already open: come back soon.",
    pausedMeta: "Download not active yet",
  },
} as const;
