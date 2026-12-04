# 00 — Indice e stato del lavoro (leggere per primo)

Aggiornato il 4 dicembre 2026 (sera). **Il 3/12 l'utente ha unito in `main` le PR #7, #8, #9 e #10** (Granvelo, Cue, Bardo 0.3.1, sito 0.1.0); il 4/12 ha pubblicato `launcher-v0.4.6` e `bardo-v0.3.1`; **sito 0.5.0 unito (PR #11)**, **PR #12 (0.5.1) aperta**. Per riprendere il sito: chat con **"continua sito"** e si legge 14. Questo documento basta per riprendere il lavoro: gli altri si aprono **solo se servono**. Quando una cosa è finita, qui resta una riga; il dettaglio vive nella specifica dell'app.

## Dove stanno i documenti (dal 4/12/2026)
**La repository è l'unica fonte di verità**: i documenti del Progetto Claude sono stati spostati qui (il Progetto legge `main`; un documento su un ramo non unito non è visibile al Progetto). Chi chiude un lavoro aggiorna **questo file** (una riga per app) e la specifica dell'app, nello stesso ramo del codice. Le regole per Claude Code sono in `CLAUDE.md` alla radice.

| Documento | Percorso |
|---|---|
| 00, 01, 02, 03, 04, 11 | `docs/<nome>.md` |
| 02 (parte Granvelo) | `docs/granvelo/02_design.md` |
| 05 Diaframma | `docs/diaframma/05_diaframma.md` (+ `ARCHITECTURE.md`, `INSTALL-it.md`) |
| 07 Launcher | `docs/launcher/07_launcher_e_progetti.md` (+ `ARCHITECTURE.md`) |
| 08 Bardo | `docs/bardo/08_bardo.md` (+ `README.md`) |
| 09 Cantinella | `docs/cantinella/09_cantinella.md` (+ `README.md`) |
| 10 e 12 Granvelo | `docs/granvelo/10_granvelo.md`, `12_granvelo_avanzamento.md` (+ `README.md`) |
| 13 Cue | `docs/cue/13_cue.md` (+ `WORKPLAN.md`, `FORMAT.md`, `NETWORK.md`, `COME_PROVARE.md`, `README.md`) |
| 14 Sito | `docs/site/14_sito.md` (+ `apps/site/README.md`) |
| Decisioni in ordine di data | `docs/decisions.md` |

Nota: i riferimenti sotto a "chat del progetto" e al flusso con `add_repo` descrivono il vecchio modo di lavorare nelle chat del Progetto Claude; per Claude Code valgono `CLAUDE.md` e le regole della sessione.

## Quale documento leggere
| Se il lavoro riguarda… | Leggere |
|---|---|
| Qualunque cosa | solo questo (00) |
| Grafica, colori, componenti, barra del titolo, "Torna al launcher" | `02_design.md` (giro del 16/11 in `11_giro_trasversale.md`; componenti di Granvelo in `docs/granvelo/02_design.md` nel repository, sezione "Granvelo") |
| Nuova app, stack, struttura del codice, motori condivisi, porte di sviluppo | `01_architettura_e_stack.md` |
| Installer, permessi, aggiornamenti, rete e firewall | `03_sicurezza_installazione.md` |
| GitHub, rilasci, licenza, impostazioni del repository | `04_github_e_rilascio.md` |
| **Sito di download, guide, FAQ, inglese, dominio, Vercel e DNS** | `14_sito.md` (nel repository: `apps/site/README.md`) |
| Diaframma (suono) | `05_diaframma.md` |
| Launcher, progetti di spettacolo, copie, versioni, feedback, `--show`, Cue e Granvelo nel launcher | `07_launcher_e_progetti.md` |
| Bardo (copioni) | `08_bardo.md` |
| Cantinella (produzione) | `09_cantinella.md` |
| **Granvelo (luci)**: specifica, design approvato, hardware, prova del cavo | `10_granvelo.md` |
| **Granvelo: cosa c'è nella 0.6.0, scelte, limiti noti, come provarla** | `12_granvelo_avanzamento.md` |
| Giro trasversale del 16/11 e cosa resta | `11_giro_trasversale.md` |
| **Cue (regia dello spettacolo dal vivo, primario e secondario)**: specifica, design, fasi, come si lavora, **avanzamento** | `13_cue.md` (nel repository: `docs/cue/`, con `WORKPLAN.md`, `FORMAT.md`, `NETWORK.md`, `COME_PROVARE.md`, `README.md`, `design/`) |

## Come rispondere (vale in tutte le chat del progetto)
- **Messaggi brevi, solo l'essenziale** (richiesta esplicita dell'utente il 3/12): poche righe, niente ripetizioni di ciò che è già stato concordato.
- **Documenti del progetto aggiornati solo a fine conversazione** (o quando l'utente lo chiede), non a ogni passo.
- Blocco "Decisione": solo le decisioni prese in quella risposta.
- Non sprecare token.

## Piattaforme
**Solo Windows 10 e 11 per tutta la suite. macOS (e Linux) rimandati**: il codice non li preclude, ma non si costruiscono né provano pacchetti.

## Regola sui formati dei file (finché la suite non è pubblica)
**Nessuna retrocompatibilità fino alla prima pubblicazione** (= quando si invitano utenti veri; il codice è già pubblico). **Aprire il sito di download (14) equivale alla prima pubblicazione**: finché è nascosto (`HIDDEN = true`), la regola resta valida. Ogni app legge **solo il formato attuale**; se cambia, niente migrazioni, i file di prova e i dati demo si rifanno; un formato non riconosciuto si rifiuta con un messaggio chiaro. Formati attuali: Diaframma 3, Bardo 1, Cantinella 1, Granvelo 1, **Cue `.tcue` 1** (zip, `docs/cue/FORMAT.md`). Il launcher crea documenti per Diaframma, Bardo, Cantinella, Granvelo e Cue nel loro formato attuale (`crates/theatre-project/src/apps.rs`, con test; per Granvelo anche un test in `packages/show-files`): se un formato cambia, si aggiorna nello stesso giro. Cantinella legge i copioni di Bardo formato 1; **Cue legge Diaframma 3 e Granvelo 1 tramite `packages/show-files`** e Bardo 1. Alla prima pubblicazione il formato attuale diventa la **versione 1 pubblica** e la retrocompatibilità diventa obbligatoria (01 e 03).

## Stato delle app (tutto in `main`, 4/12)
| App | Versione | Stato | Prossimo passo |
|---|---|---|---|
| Diaframma (`it.theatresuite.diaframma`) | **0.3.2** (motore audio in `crates/audio-engine`) | Rilascio `diaframma-v0.3.2` pubblicato; estensione Chrome allegata | Prova su Windows |
| Launcher | **0.4.6** (Granvelo e Cue nell'elenco, crea `.granvelo` e `.tcue`) | Rilascio `launcher-v0.4.6` pubblicato | Prova di "Torna al launcher" su Windows |
| Bardo (`it.theatresuite.bardo`) | **0.3.1** (correttore, incolla come copione, immagini, copia per più personaggi, colori di evidenziazione, interlinea) | Rilascio `bardo-v0.3.1` pubblicato | Prova su Windows |
| Cantinella (`it.theatresuite.cantinella`) | **0.9.0** | Completa; rilascio `cantinella-v0.9.0` | Prova completa su Windows |
| **Granvelo** (`it.theatresuite.granvelo`, luci) | **0.6.1** (motore DMX in `crates/dmx-engine`) | Completa; rilascio `granvelo-v0.6.1`. **Mai provata su Windows reale né con un cavo vero** | **Provarla** (12) e prova del cavo (10) |
| **Cue** (`it.theatresuite.cue`, file `.tcue`) | **0.6.1** | Pronta per il test globale; rilascio `cue-v0.6.1`. **Mai provata su Windows reale né con due PC** | **Test globale dell'utente** (`docs/cue/COME_PROVARE.md`) |
| **Sito** (`apps/site`, `suite.tomru.it` provvisorio) | **0.5.0** in `main`, 0.5.1 in PR #12 | Italiano e inglese; nascosto (`HIDDEN`); legge i rilasci da GitHub alla build. **Non ancora collegato a Vercel né ai DNS**; privacy e condizioni approvate | L'utente collega Vercel e il dominio e manda il link PayPal (passi in 14); poi istruzioni per app dalla versione 1 |

Repository: https://github.com/tommi-tr/theatre-suite (pubblico, ramo predefinito `main`). **Rilasci nello stesso repository** (tag `<app>-v<versione>`, li crea la CI). `tommi-tr/theatre-suite-releases` è ritirato (vedi "Quando si passa a 1.0").

### Rami e PR (stato del 4/12)
Unite: #1, #2, #4, #5, #6, **#7, #8, #9, #10 (3/12), #11 (4/12)**; la #3 chiusa. **Aperta**: **#12** (`site-dev` → `main`, sito 0.5.1). I rami `cue-dev`, `granvelo-dev` ecc. sono ormai in `main`. I workflow partono su `main` e sulle PR (le build Windows di tutte le app a ogni PR, anche se cambia solo il sito); quello del sito (`site.yml`) su `main` e `site-dev` solo se cambiano file del sito.

### Tag e rilasci (stato del 4/12, letto dall'API di GitHub)
- Pubblicati: `launcher-v0.4.6`, `bardo-v0.3.1`, `diaframma-v0.3.2`, `launcher-v0.4.5`, `cantinella-v0.9.0`, `cue-v0.6.1`, `granvelo-v0.6.1`, `bardo-v0.2.0`, e i vecchi `cantinella-v0.2.0`, `launcher-v0.3.2`, `diaframma-v0.2.2`.
- **Tag senza rilascio**: `diaframma-v0.3.1`, `launcher-v0.4.2`: non servono più. **Regola: spingere i tag uno alla volta** (con più di 3 insieme GitHub non avvia i workflow). Rimedio: GitHub → Actions → workflow dell'app → "Run workflow" scegliendo **il tag** in "Use workflow from".
- Il sito (14) mostra l'ultimo rilascio di ogni app e, in Novità, tutti (una riga per versione in `apps/site/src/data/changes.ts`: **aggiungerne una a ogni nuovo rilascio**).

## Promemoria per l'utente
- **Provare Granvelo**: dal launcher (c'è il rilascio) o GitHub → Actions → "Granvelo · Windows installer" → Artifacts. Passi in 12. **Prova del cavo** in 10: Impostazioni → Uscita DMX → "Copia i dettagli del cavo" e incollare in chat. Meglio prima del test globale di Cue.
- **Cue**: test globale in `docs/cue/COME_PROVARE.md`; per la prova vera di primario e secondario servono due PC Windows e un cavo Ethernet; il pedale (Arduino) è rimandato a una chat apposita.
- **Sito (14)**: collegare il repository a Vercel con Root Directory `apps/site`; segreto `VERCEL_DEPLOY_HOOK` su GitHub; CNAME nel pannello DNS di `tomru.it` (Aruba?); mandare il **link PayPal**; scegliere il nome definitivo del sottodominio; dire se nel piè di pagina vuole il proprio nome come titolare. Leggere con il launcher davanti guide e descrizioni delle app (scritte dai documenti, non da una prova).
- **Impostazioni GitHub** (le scritture sono bloccate per Claude): Settings → Security: Secret protection (Secret scanning, Push protection) e Private vulnerability reporting; Off Agentic autofix e AI Scan. Settings → Actions → General → "Require approval for all outside collaborators". About ⚙ → Description: "Desktop apps for the theatre: sound cues, scripts, production, lighting, show control. Windows."
- **Prima installazione del launcher**: dai rilasci di `theatre-suite` (o dal sito, quando sarà aperto); **tutte le altre app si installano dal launcher**.
- **Feedback** = issue pubbliche su `theatre-suite`. **Mai dati veri nel repository pubblico** (messaggi, rubriche, copioni, foto).
- **Istruzioni del progetto (Progetto Claude)**: sostituirle con `docs/istruzioni-progetto-claude-ai.md` (versione breve che rimanda alla repository).
- Installer non firmati: "Windows ha protetto il PC" → Ulteriori informazioni → Esegui comunque (spiegato sul sito, in guida e in una finestra sulla home).

## Quando si passa a 1.0 (lo dice l'utente; in quest'ordine, non prima)
1. Launcher a 0.4.2 o successivo **verificato installato** (i 0.3.x leggono ancora `theatre-suite-releases`).
2. Cancellare il repository `tommi-tr/theatre-suite-releases` (Settings → Danger zone).
3. Cancellare il secret `RELEASES_TOKEN` e **revocare il token personale** (profilo → Settings → Developer settings → Personal access tokens).
4. Rimuovere `RETIRED_RELEASES_REPO` in `crates/launcher-core/src/update_check.rs` e `without_retired_source` in `crates/launcher-core/src/settings.rs` (con il test).
5. Numerazione 1.0: decidere quali app salgono; versione in `package.json`, `Cargo.toml`, `tauri.conf.json`, `Cargo.lock`. Il formato dei file diventa la versione 1 pubblica; `HIDDEN = false` nel sito.

## Problemi aperti
- **Nessuna prova su Windows reale** di: rilevamento app del launcher, installazione silenziosa `/S`, aggiornamento del launcher, "Torna al launcher" (registro, primo piano, Ctrl+Maiusc+L), Windows "pulito" senza amministratore; Cantinella (Ctrl V fuori dai campi, stampa, trascinamento nel Piano, date, `.ics` e vCard); estensione Chrome di Diaframma; **Cue** (finestre di sistema, recupero dopo crash, secondo schermo, video, PowerPoint, rete vera con due PC).
- **Granvelo**: mai provata con un cavo USB-DMX né su Windows reale. Limiti noti in 12.
- **Cue, rimandati** (13): Bardo come sorgente del copione, riscrittura delle modifiche della serata nei file di Diaframma e Granvelo, suono di prova dell'audio, PAKE per l'abbinamento, pedale Arduino.
- Bardo: le esportazioni compaiono nel launcher solo se salvate nella cartella dello spettacolo con il nome proposto; possibile anomalia tra due pagine con battuta vuota (non riprodotta). Diaframma: VLC solo con scorciatoie predefinite; MP3/AAC ~15 ms; linea del pallino sopra "USCITE".
- **Dal controllo trasversale** (11): menu condiviso in `packages/ui`, icone import/export, contrasto dei testi tenui, componenti condivisi per chip / stati vuoti, `closeLabel` tradotto ovunque.
- Diaframma e launcher non hanno test vitest (solo controllo dei tipi e test Rust).
- **Porte di sviluppo**: Diaframma 1420, Bardo 1421, Cantinella 1422, Granvelo 1423, launcher 1424, Cue 1425, **sito 1426**; prossima 1427.
- **Nomi di file**: mai due file che differiscono solo per le maiuscole.
- Da decidere: firma digitale, licenza (per ora nessuna: tutti i diritti riservati), macOS e Linux. Granvelo e telefono: l'utente lo ha citato, ma nei documenti il collegamento al telefono esiste solo in Diaframma.
- **Loghi ripetuti nel sito** (`apps/site/src/lib/apps.ts`): se un logo cambia in 02, cambiarlo anche lì. **Testi del sito in due lingue**: ogni testo nuovo va scritto in italiano e in inglese (14).

## Flusso di lavoro tecnico
- `add_repo` con `access: push`, clone in `/home/claude/theatre-suite`; un ramo per lavoro; commit in inglese firmati `Claude <noreply@anthropic.com>` con in coda "Co-Authored-By" e link della sessione; push con `git -c push.negotiate=true push`. Se il push è rifiutato perché il ramo remoto è avanti: `git fetch origin <ramo>` poi `git rebase FETCH_HEAD`. Se `add_repo` con push viene negato, si può clonare in sola lettura e consegnare una patch (`git format-patch`).
- PR: `gh api repos/tommi-tr/theatre-suite/pulls --input file.json` (`gh pr create` e `gh run list` non funzionano); esiti: `gh api "repos/tommi-tr/theatre-suite/actions/runs?branch=<ramo>"`; unire: `PUT pulls/<n>/merge` **solo se l'utente lo chiede** (`POST /merges` è bloccato: non aggirare). Le impostazioni del repository le cambia l'utente.
- **Rilasci**: Claude non crea rilasci né li aggira; l'utente spinge il tag `<app>-v<versione>` (**uno alla volta**) e la CI pubblica in `theatre-suite`. File: `Diaframma_<v>_x64-setup.exe` (+ `Diaframma-Chrome-extension.zip`), `Bardo_…`, `Cantinella_…`, `Theatre.Suite_…`, `Granvelo_…`, `Cue_…`.
- **Aggiungere un'app al launcher**: una riga in `crates/theatre-project/src/apps.rs`, una in `apps/launcher/src/lib/apps.ts`, stringhe in `i18n/it.ts`, dati demo in `src/lib/demo.ts`; nuova versione del launcher. **Per il sito**: una voce in `apps/site/src/lib/apps.ts` (logo, testi italiano e inglese), una citazione in `FIRST_RELEASE_QUOTES` e una riga in `changes.ts`.
- **Unendo `main` in un ramo vecchio**: i conflitti sono quasi solo numeri di versione; per `Cargo.lock` tenere quello del ramo e correggere a mano le versioni, poi `cargo metadata --locked`.
- `cargo fmt` mai su tutto il crate. Librerie Linux per i crate Tauri: `libwebkit2gtk-4.1-dev libgtk-3-dev libasound2-dev libsoup-3.0-dev librsvg2-dev libudev-dev` (prima `apt-get update`). La verifica Windows la fa la CI (10–25 minuti): **dopo ogni push controllare l'esito**.
- Comandi: `cargo test -p suite-link -p launcher-core -p theatre-project -p audio-engine -p dmx-engine -p cue`; `pnpm -r typecheck` (include il sito); `pnpm --filter <app> exec vitest run`; anteprima app `npx vite build` + `vite preview --port <porta>` su `/?demo`. **Sito**: `pnpm --filter site build` poi `pnpm --filter site preview` (porta 1426; build con `NODE_USE_ENV_PROXY=1` nella sandbox; la ricerca funziona solo sul sito costruito). Controllo visivo: Chrome senza finestra (`/usr/bin/google-chrome`) con Playwright per Python. **Anteprima da scaricare per l'utente**: zip di `apps/site/dist` con i link resi relativi (`/x/` → `../x/index.html`), si apre con doppio clic su `index.html` (la ricerca non funziona offline).
- La versione cambia a ogni consegna: `package.json`, `src-tauri/Cargo.toml`, `tauri.conf.json`, riga in `Cargo.lock`, (launcher) versione finta in `src/lib/demo.ts`. **Sito**: solo `apps/site/package.json` (la versione si vede solo nella pagina "Mappa del sito").
- **Chat lunghe senza perdere lavoro**: a fine di ogni fase commit + push + build controllata + sezione "Avanzamento" della specifica aggiornata. Si riprende con "continua" oppure "<App>, riprendi" / "continua sito": si legge 00, la specifica, si riparte dal ramo.
- Una chat di un'app si apre con "<App>, …": Claude legge 00 e la specifica, propone in poche righe, sviluppa con test e anteprima, nuova versione, build verde, "Come provare", documenti (a fine chat), blocco "Decisione".

## Versioni librerie (verificate il 4, 9, 14 e 20/11/2026; il 3/12 solo quelle del sito)
Tauri 2.12.5 · @tauri-apps/cli e api 2.12.4 · plugin dialog 2.8.4, clipboard-manager 2.5.0, single-instance 2.5.5 · React 19.3.1 · TypeScript 7.0.2 · Vite 8.3.7 · zustand 5.0.16 / 5.1.0 · cpal 0.18.2 · symphonia 0.5.5 · windows 0.62.2 (Granvelo con `Win32_Media`) · pnpm 10.28 · ProseMirror (model 1.25.13, view 1.42.9) · docx 9.15.3 · fflate 0.8.3 · vitest 5.1.0 · jsdom 31.0.0 · @resvg/resvg-js 2.6.2 · ureq 3.5.1 · sha2 0.11.1 · serde 1.0.229 · serde_json 1.0.154 · winreg 0.56.0 · tempfile 3.27.0 · serialport 4.10.1 · three.js 0.187.0 · `zip` 9.8.0 · `pdfjs-dist` 6.5.438 · `pdf-lib` 1.17.1 (solo sviluppo) · `hmac` 0.13.0, `if-addrs` 0.15.0, `getrandom` 0.4.3 · **sito: Astro 7.4.14, Pagefind 1.6.0** (Starlight scartato; `@astrojs/check` non usato perché non supporta TypeScript 7).

## Come provare (lista rapida)
- **Granvelo 0.6.1**: 12, "Come provare la 0.6.0"; prova del cavo in 10. Anteprima del design: https://claude.ai/artifact/SKcCiWaAjvocz6wt9EEmiN
- **Cue 0.6.1**: design https://claude.ai/artifact/TGUypUrghdLRvYDD167BME; test globale: `docs/cue/COME_PROVARE.md`.
- **Launcher 0.4.6**: pagina Theatre Suite → 5 schede (Diaframma, Bardo, Cantinella, Granvelo, Cue) + "Altre app in arrivo"; Nuovo documento → Granvelo crea un `.granvelo` vuoto.
- **Giro del 16/11**: in ogni app logo + `Spettacolo / file` è il pulsante "Torna al launcher" (anche Ctrl+Maiusc+L); "Modifiche non salvate" con Annulla · Non salvare · Salva. Dettaglio in 11.
- Cantinella: 09. Launcher: 07. Diaframma e Bardo: 05 e 08.
- **Sito**: anteprima di stile (iniziale) https://claude.ai/artifact/MdpVAvZuwTgzdByFessu2G; il sito vero in locale: `pnpm --filter site build` e `preview`, http://localhost:1426/ (italiano) e `/en/`; online, nell'anteprima di Vercel una volta collegato il progetto.

## Decisioni (sintesi; dettaglio nelle specifiche)
- **9–15/11**: launcher unico, app separate, progetto = cartella con `progetto.theatre`; app installate e aggiornate dal launcher su richiesta; nessuna retrocompatibilità fino alla prima pubblicazione; Cantinella locale e offline; solo Windows; rilasci per tag per app; specifica di Granvelo.
- **16/11**: barra del titolo uguale e "Torna al launcher" (`suite-link`), conferme in-app, impostazioni uniformi; repository pubblico, rilasci e feedback in `theatre-suite`, nessuna licenza per ora; Granvelo: accento Gelatina, icona Banco, Show "Nastro", Open DMX a 30 aggiornamenti al secondo, Blackout / FTB / Grand Master solo sulle intensità, nessun buio alla disconnessione, in Blind nulla va all'uscita.
- **17/11 (Granvelo)**: completo alla 0.6.0, formato 1; bocciate "Punta qui", "Trova", taratura teste mobili; Indietro con i tempi della memoria precedente; Emergenza bloccante; Lock = Ctrl L esatto; stampe di sistema.
- **20/11 (Cue)**: specifica e design; fase 0 (motori in crate condivisi, Cue nel launcher); fasi 1–5 e revisione 0.6.1 (dettaglio in 13); stile di risposta sintetico.
- **21/11 (launcher 0.4.5)**: Granvelo entra nel launcher come app installabile; documenti `.granvelo` formato 1; tag dei rilasci spinti uno alla volta.
- **3–4/12 (sito)**: sito statico in `apps/site` (Astro, senza Starlight), Vercel in un sottodominio di `tomru.it` (provvisorio `suite.tomru.it`); gli .exe restano nei rilasci di GitHub; **nascosto** fino alla prima pubblicazione; suite gratuita (Vercel Hobby; link PayPal per offerte); stile "Programma di sala" (scartate A e C); colori e caratteri condivisi (`tokens.css`); niente tracciamento né cookie; **versione inglese** sotto `/en/`; installazione dal launcher messa in evidenza e avviso Windows spiegato in parole semplici (finestra sulla home); niente verifica SHA-256; FAQ in gruppi con la filosofia della suite (file tuoi, niente AI, non sostituisce l'artista, niente online); pagine di istruzioni per app vuote fino alla versione 1; mappa del sito in pagina propria; Novità con una riga per versione e citazioni di Shakespeare per le prime release; privacy e condizioni approvate. Dettaglio in 14.
