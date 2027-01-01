import pkg from "../package.json";

/** Name of the site. */
export const SITE_NAME = "Theatre Suite";

/** Version of the site itself (shown in the footer; changes with every delivery). */
export const SITE_VERSION: string = pkg.version;

/**
 * Address of the site. PROVISIONAL: change it here, it is the only place.
 * Today it is only used for the canonical address once the site is public.
 */
export const SITE_URL = "https://suite.tomru.it";

/**
 * While true the site is hidden from search engines (meta robots + robots.txt).
 * Set it to false only when the owner decides the first publication (see docs 14).
 */
export const HIDDEN = true;

/**
 * Downloads switch. While false the download buttons are still there but do nothing,
 * no link to an installer is written in the pages, and a notice
 * says the downloads are not open yet. The versions in the News page are always shown. Set it to true to turn the downloads back on
 * (the site rebuilds by itself on Vercel after the change is committed).
 */
export const DOWNLOADS_ENABLED = false;

/** How to add the Chrome extension of Diaframma. */
export const CHROME_PATH = "/app/diaframma/estensione-chrome/";

/** The manual of the dynamic memories of Granvelo, and the same text for the artificial intelligences. */
export const LIGHTS_PATH = "/app/granvelo/memorie-dinamiche/";
export const LIGHTS_TEXT_PATH = "/app/granvelo/memorie-dinamiche.txt";

export const REPO = "tommi-tr/theatre-suite";
export const REPO_URL = `https://github.com/${REPO}`;
export const ISSUES_URL = `${REPO_URL}/issues/new`;

/** PayPal.Me link of the owner, for donations. */
export const DONATE_URL = "https://paypal.me/tommitr";
