// Counts the visits with Vercel Web Analytics (no cookies). Never on the pages of a rehearsal session:
// their address holds a secret key (see `tool` in Base.astro).
import { inject } from "@vercel/analytics";

inject({
  framework: "astro",
  // Only the page: not what was searched, nor anything after "#".
  beforeSend: (event) => {
    const url = new URL(event.url);
    return { ...event, url: url.origin + url.pathname };
  },
});
