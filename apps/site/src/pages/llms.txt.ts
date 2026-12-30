import { LIGHTS_TEXT_PATH, SITE_NAME } from "../config";
import { lp } from "../i18n";

/** Where a program that reads finds the texts written for it (llmstxt.org). */
export const GET = () =>
  new Response(
    `# ${SITE_NAME}

> Free apps for amateur theatre: sound, scripts, lighting, projections and live show control.

## Lighting language of Granvelo

- [Dynamic memories, in English](${lp("en", LIGHTS_TEXT_PATH)}): how to write the code that makes the lights move by themselves
- [Memorie dinamiche, in italiano](${lp("it", LIGHTS_TEXT_PATH)}): come si scrive il codice che fa muovere le luci da sole
`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
