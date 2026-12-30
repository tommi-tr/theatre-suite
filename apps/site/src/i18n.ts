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
    nav: { scarica: "Scarica", guide: "Guide", domande: "Domande", cerca: "Cerca" },
    proveGo: "Organizza le prove",
    proveShort: "Prove",
    menu: "Menu principale",
    skip: "Vai al contenuto",
    switchTo: "English",
    switchShort: "EN",
    theme: { auto: "Tema: come il computer", light: "Tema: chiaro", dark: "Tema: scuro" },
    footCoffee: "Offrimi un caffè",
    footMap: "Mappa del sito",
    footNews: "Novità",
    footPrivacy: "Privacy e condizioni",
    footIssue: "Segnala un problema",
    copyright: "© 2026 Theatre Suite. Tutti i diritti riservati.",
    defaultDescription: "Le app per portare in scena il tuo spettacolo: suono, copioni, luci, proiezioni e regia dal vivo. Gratuite, per Windows e Mac.",
    titleTail: "App per il teatro amatoriale",
    kicker: "Ingresso libero",
    launcherSub: "Il launcher: da qui installi tutto",
    goDownload: "Scarica",
    download: "Scarica per Windows",
    downloadMac: "Scarica per Mac",
    soon: "In arrivo",
    homeMeta: "Per Windows e Mac",
    metaWin: "Windows 10 e 11 · versione",
    metaMac: "Mac · versione",
    notPublished: "Non ancora pubblicata",
    pausedTitle: "I download non sono ancora aperti",
    pausedText: "I pulsanti per scaricare sono disattivati. Torna a trovarci presto.",
    pausedMeta: "Download non ancora attivo",
  },
  en: {
    nav: { scarica: "Download", guide: "Guides", domande: "FAQ", cerca: "Search" },
    proveGo: "Plan rehearsals",
    proveShort: "Rehearse",
    menu: "Main menu",
    skip: "Skip to content",
    switchTo: "Italiano",
    switchShort: "IT",
    theme: { auto: "Theme: same as the computer", light: "Theme: light", dark: "Theme: dark" },
    footCoffee: "Buy me a coffee",
    footMap: "Site map",
    footNews: "News",
    footPrivacy: "Privacy and terms",
    footIssue: "Report a problem",
    copyright: "© 2026 Theatre Suite. All rights reserved.",
    defaultDescription: "Apps to put your show on stage: sound, scripts, lighting, projections and live show control. Free, for Windows and Mac.",
    titleTail: "Apps for amateur theatre",
    kicker: "Free admission",
    launcherSub: "The launcher: install everything from here",
    goDownload: "Download",
    download: "Download for Windows",
    downloadMac: "Download for Mac",
    soon: "Coming soon",
    homeMeta: "For Windows and Mac",
    metaWin: "Windows 10 and 11 · version",
    metaMac: "Mac · version",
    notPublished: "Not published yet",
    pausedTitle: "Downloads are not open yet",
    pausedText: "The download buttons are turned off. Come back soon.",
    pausedMeta: "Download not active yet",
  },
} as const;
