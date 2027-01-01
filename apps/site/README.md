# Theatre Suite — sito: download, guide, prove online

Pagine statiche (Astro 7) più una funzione per gli indirizzi sotto `/api/`. Specifica, decisioni e passi per Vercel: `docs/site/14_sito.md`.

## Comandi (dalla cartella principale del repository)

| Cosa | Comando |
|---|---|
| Installare | `pnpm install` |
| Anteprima mentre si lavora | `pnpm --filter site dev` (porta 1426; la ricerca non funziona qui) |
| Costruire (legge i rilasci da GitHub, poi indicizza la ricerca) | `pnpm --filter site build` |
| Vedere il sito costruito, `/api/` compreso | `pnpm --filter site preview` (porta 1426; le prove finiscono in `.data/preview.json`) |
| Controllo dei tipi | `pnpm --filter site typecheck` |
| Test (`POSTGRES_TEST_URL=postgres://…` per usare anche un Postgres vero) | `pnpm --filter site --filter @theatre-suite/rehearsals test` |
| Prove online dall'inizio alla fine, sul sito costruito | `pnpm --filter site test:e2e` (`CHROME=` per scegliere il browser, `SHOTS=` per salvare le schermate) |
| Aggiornare solo l'elenco dei rilasci | `pnpm --filter site releases` |

## Dove sta cosa

- `src/config.ts`: nome, **indirizzo provvisorio** del sito (`SITE_URL`) e l'interruttore `HIDDEN` (nascosto ai motori di ricerca finché è `true`).
- `src/lib/apps.ts`: le app, i loro colori e i loro loghi (copiati da `02_design.md`: se un logo cambia, si cambia anche qui).
- `src/data/releases.json`: l'elenco dei rilasci. Lo riscrive `scripts/fetch-releases.mjs` a ogni build; se GitHub non risponde resta l'ultimo elenco salvato.
- `src/prove/`: le pagine delle prove online (Preact). Testi in `strings.ts`, stile in `src/styles/prove.css`.
- `src/server/`: tutto ciò che risponde sotto `/api/`: archivio (`store.ts`: memoria, file, Postgres di Neon), chiavi, controlli, rilasci. Gli indirizzi sono in `src/pages/api/`.
- `packages/rehearsals`: le regole delle prove (piano, messaggi, `.ics`, lettura di `.bardo`), senza browser né server.
- `src/components/InstallSteps.astro`: i passi per installare, nella pagina Scarica, nelle due lingue.
- `public/theme.js`: tema chiaro e scuro.
- `src/lib/faq.ts`: le domande frequenti.
- `src/guide/`: le guide a capitoli, una per app. Come se ne aggiunge una: `docs/site/16_scrivere_le_guide.md`.
- `src/styles/site.css`: tutti gli stili del sito. Colori e caratteri vengono da `packages/ui/src/tokens.css`, gli stessi delle app.

## Vercel

Impostazioni del progetto: Root Directory `apps/site`, preset Astro (il resto lo dice `vercel.json`).

| Variabile | A cosa serve |
|---|---|
| `DATABASE_URL` | Archivio delle prove online (Neon). La mette Vercel quando si collega Neon; le tabelle si creano da sole. Senza, la pagina dice che il servizio non è attivo. |
| `GITHUB_RELEASES_TOKEN` | Facoltativa: legge i rilasci anche da una repository privata (Contents: Read-only). |
