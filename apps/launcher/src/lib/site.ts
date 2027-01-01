/**
 * The public site of the suite (guides, FAQ, rehearsals), as it answers today. When it gets its own domain, change it
 * here (and `SITE_URL` in `crates/launcher-core/src/sources.rs`, which already points to the future one).
 */
export const SITE_URL = "https://theatre-suite.vercel.app";

/** The guide of an app on the website, in the language of the launcher. */
export const guideUrl = (app: string, lang: string) => `${SITE_URL}${lang === "en" ? "/en" : ""}/app/${app}/istruzioni/`;
