# Theatre Suite — sito di download e guide

Sito statico (Astro 7). Specifica e decisioni: `14_sito.md` nei documenti del progetto.

## Comandi (dalla cartella principale del repository)

| Cosa | Comando |
|---|---|
| Installare | `pnpm install` |
| Anteprima mentre si lavora | `pnpm --filter site dev` (porta 1426; la ricerca non funziona qui) |
| Costruire (legge i rilasci da GitHub, poi indicizza la ricerca) | `pnpm --filter site build` |
| Vedere il sito costruito | `pnpm --filter site preview` (porta 1426) |
| Controllo dei tipi | `pnpm --filter site typecheck` |
| Aggiornare solo l'elenco dei rilasci | `pnpm --filter site releases` |

## Dove sta cosa

- `src/config.ts`: nome, **indirizzo provvisorio** del sito (`SITE_URL`) e l'interruttore `HIDDEN` (nascosto ai motori di ricerca finché è `true`).
- `src/lib/apps.ts`: le app, i loro colori e i loro loghi (copiati da `02_design.md`: se un logo cambia, si cambia anche qui).
- `src/data/releases.json`: l'elenco dei rilasci. Lo riscrive `scripts/fetch-releases.mjs` a ogni build; se GitHub non risponde resta l'ultimo elenco salvato.
- `src/content/guide/*.md`: le guide. Il nome del file è l'indirizzo. Intestazione: `title`, `description`, `section`, `order`, `next` (facoltativo).
- `src/lib/faq.ts`: le domande frequenti.
- `src/styles/site.css`: tutti gli stili del sito. Colori e caratteri vengono da `packages/ui/src/tokens.css`, gli stessi delle app.

## Vercel

Impostazioni del progetto: Root Directory `apps/site`, preset Astro (il resto lo dice `vercel.json`).
