# 00 — Indice (leggere per primo)

**La repository è l'unica fonte di verità.** Questo file è stabile di proposito: **non contiene versioni, PR, tag né stato
delle app**, perché cambiano a ogni lavoro e farebbero conflitto fra rami. Si trovano così:

| Cosa | Dove si legge (sempre aggiornato) |
|---|---|
| Versione di un'app | `apps/<app>/package.json` |
| Rilasci e tag | GitHub → Releases, oppure `gh api repos/tommi-tr/theatre-suite/releases` |
| PR e rami aperti | `gh api repos/tommi-tr/theatre-suite/pulls`, `git branch -r` |
| Stato di un'app, cosa provare, limiti noti | sezione **"Stato attuale"** in cima alla specifica dell'app (tabella sotto) |
| Cose da fare dell'utente, problemi aperti trasversali, checklist 1.0 | `docs/da-fare.md` |
| Decisioni, in ordine di data | `docs/decisions.md` |

Il Progetto Claude (chat normali) legge `main`: un documento su un ramo non unito non gli è visibile.

## Quale documento leggere
Si apre solo quello che serve.

| Se il lavoro riguarda… | Leggere |
|---|---|
| Grafica, colori, componenti, barra del titolo, "Torna al launcher" | `docs/suite/02_design.md` (Granvelo: anche `docs/granvelo/02_design.md`; giro del 16/11: `docs/suite/11_giro_trasversale.md`) |
| Nuova app, stack, struttura del codice, porte di sviluppo, versioni delle librerie | `docs/suite/01_architettura_e_stack.md` |
| Installer, permessi, aggiornamenti, rete e firewall | `docs/suite/03_sicurezza_installazione.md` |
| Licenze di terze parti: inventario, obblighi, elenco generato, questioni aperte | `docs/suite/14_licenze.md` |
| GitHub, rilasci, licenza, impostazioni del repository | `docs/suite/04_github_e_rilascio.md` |
| Diaframma (suono) | `docs/diaframma/05_diaframma.md` (+ `ARCHITECTURE.md`, `INSTALL-it.md`) |
| Launcher, progetti di spettacolo, copie, versioni, feedback | `docs/launcher/07_launcher_e_progetti.md` (+ `ARCHITECTURE.md`) |
| Bardo (copioni) | `docs/bardo/08_bardo.md` (+ `README.md`) |
| Cantinella (messa da parte il 30/12/2026: codice conservato, niente rilasci) | `docs/cantinella/09_cantinella.md` |
| Granvelo (luci): specifica, hardware, prova del cavo | `docs/granvelo/10_granvelo.md` |
| Granvelo: cosa c'è, scelte, limiti, come provarlo | `docs/granvelo/12_granvelo_avanzamento.md` (+ `README.md` per gli sviluppatori) |
| Cue (regia dal vivo, primario e secondario) | `docs/cue/13_cue.md` (+ `WORKPLAN.md`, `FORMAT.md`, `NETWORK.md`, `COME_PROVARE.md`, `README.md`, `design/`) |
| Video (tutto ciò che si proietta: immagini, video, PowerPoint, sopratitoli) | `docs/video/15_video.md` (+ `FORMAT.md`; per usarlo da un'altra app `packages/projection/README.md`) |
| Sito di download, guide, FAQ, dominio, Vercel | `docs/site/14_sito.md` (+ `apps/site/README.md`) |
| Scrivere o correggere la guida di un'app | `docs/site/16_scrivere_le_guide.md` (anche `docs/diaframma/GUIDA.md`, `docs/granvelo/GUIDA.md` e `docs/cue/GUIDA.md`) |
| Cosa resta da provare su Windows e su Mac dopo il giro di dicembre | `docs/suite/13_prove_da_fare.md` |
| Istruzioni brevi del Progetto Claude | `docs/suite/istruzioni-progetto-claude-ai.md` |
| «Ex machina»: nuova identità **non applicata** (nomi, icone, estensioni, piano). Solo quando Tommaso ne parla | `docs/proposte/ex-machina/LEGGIMI.md` |

## Le app
| App | Identificativo / file | Porta | Spec |
|---|---|---|---|
| Diaframma (suono) | `it.theatresuite.diaframma` / `.diaframma` (formato 3) | 1420 | 05 |
| Bardo (copioni) | `it.theatresuite.bardo` / `.bardo` (1) | 1421 | 08 |
| Granvelo (luci) | `it.theatresuite.granvelo` / `.granvelo` (1) | 1423 | 10, 12 |
| Launcher | — | 1424 | 07 |
| Cue (regia dal vivo) | `it.theatresuite.cue` / `.tcue` (1, zip) | 1425 | 13 |
| Video (proiezioni) | `it.theatresuite.video` / `.tvideo` (1, zip) | 1427 | 15 |
| Sito (`apps/site`, Astro) | — (`suite.tomru.it` provvisorio) | 1426 | 14 |

Prossima porta libera: 1428. Cue legge i file di Diaframma, Granvelo e Bardo con `packages/show-files` e quelli di Video con
`packages/projection`. La porta 1422 resta di Cantinella, messa da parte. Il launcher gestisce le app; dei file mostra solo i recenti e li apre con la loro app.

## Regole fisse
- **Piattaforme**: Windows 10 e 11, macOS 13 o successivo (Intel e Apple silicon). Le app per Mac non sono firmate da Apple: come si aprono e come si costruiscono è in `docs/suite/03_sicurezza_installazione.md`. Linux solo per sviluppare.
- **Formati dei file, finché la suite non è pubblica**: nessuna retrocompatibilità. Ogni app legge solo il formato attuale; se cambia, niente migrazioni (file di prova e dati demo si rifanno) e un formato non riconosciuto si rifiuta con un messaggio chiaro. Eccezione già decisa: Bardo dalla 0.3 è compatibile avanti e indietro (`docs/decisions.md`, 3/12). La prima pubblicazione = quando si invitano utenti veri; **aprire il sito di download (`HIDDEN = false`) equivale alla prima pubblicazione**. Allora il formato attuale diventa la versione 1 pubblica e la retrocompatibilità diventa obbligatoria (`docs/suite/01` e `03`).
- **Rilasci**: li gestisce Claude (Tommaso usa solo il launcher). Nello stesso repository, tag `<app>-v<versione>` creato dalla CI; stabili o **Beta**, solo quando Tommaso dice "pubblica". Come si fa: `CLAUDE.md`, "Flusso di lavoro". Di norma esce solo per Windows; il Mac si costruisce solo quando Tommaso lo chiede.
- **Nomi di file**: mai due file che differiscono solo per le maiuscole (Windows e Mac).
- Il sito mostra in Novità una riga per versione (`apps/site/src/data/changes.ts`): una nuova a ogni rilascio.

## Come si lavora
Il flusso completo (rami, commit, PR, documenti, conflitti) è in **`CLAUDE.md`** alla radice.
