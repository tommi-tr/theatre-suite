# Theatre Suite — istruzioni per Claude Code

Famiglia di app desktop per il teatro (Windows 10/11 e macOS 13 o successivo), coordinate da un launcher unico. Repository pubblico
`tommi-tr/theatre-suite`. Tommaso non è uno sviluppatore: spiega cosa eseguire, dove e cosa dovrebbe vedere.

## GitHub lo gestisce Claude (deciso da Tommaso il 29/12/2026)
Tommaso non apre GitHub: installa, aggiorna e prova tutto **solo dal launcher**. In ogni sessione rami, commit, push, PR, unione in `main`, build e rilasci sono compito di Claude, senza chiedere il permesso ogni volta e senza mandarlo su GitHub.
- **Si pubblica solo quando Tommaso dice "pubblica"** (deciso il 01/01/2027; sostituisce "finito = installabile dal launcher"). Le richieste si accumulano sul ramo, con commit e push ma **senza PR, unione né rilascio** (così non parte nessuna build). A lavoro pronto si dice che cosa aspetta di essere pubblicato. Al "pubblica": PR, build, unione, rilascio, in una sola versione per app. Sito e documenti restano come prima.
- Se la chat può chiudersi con lavoro non pubblicato, annota app e ramo in `docs/da-fare.md` e unisci in `main` quella sola riga: la chat dopo riparte da quel ramo.
- **Beta o stabile** si propone al momento di pubblicare, e decide Tommaso. Stabile: modifica verificata dai test e dalla CI, a basso rischio. Beta: serve una prova che qui non si può fare (hardware, Windows o Mac veri, audio, proiettori, due PC), oppure cambia molto il modo di usare l'app o il formato dei file. Le Beta sono l'eccezione. Una Beta diventa stabile solo con il suo ok.
- **Attese**: mai interrogare GitHub a ripetizione. Per PR e rilasci un solo controllo programmato (`send_later`), senza notifiche della PR, poi chiudere il turno.
- **Consiglia prima di eseguire** (chiesto da Tommaso il 01/01/2027). GitHub e il modo di lavorare li conosci tu, non lui: se una richiesta ha un costo che non si aspetta (build, attese, token, lavoro da rifare) o c'è una strada migliore, dillo prima di agire, in due righe, con il tuo consiglio. Se poi decide diversamente, fai come dice. Un suo dubbio non è un ordine di annullare: valuta e rispondi, e cambia rotta solo se ha senso.
- **Avvisa quando la chat è diventata lunga** (gli piace, chiesto il 01/01/2027): a lavoro finito o al cambio di argomento, consiglia in una riga di aprirne una nuova.
- **Parlare del modo di lavorare non fa partire build.** Se cambiano solo istruzioni o documenti basta unirli. Se cambiano i workflow, si prova il filtro in locale e si mette `[skip ci]` nei commit e nel titolo del merge, salvo che cambi il modo di costruire: allora si dice prima quante build partono.
- A Tommaso si dice solo: quale app e versione trova nel launcher, se è una Beta, e che cosa provare. Niente link a PR, rami o build, salvo se serve davvero un'azione che solo lui può fare (impostazioni del repository, pagamenti, segreti): allora un passo alla volta.
- **Modifiche di grafica: prima l'anteprima in chat** (deciso da Tommaso il 30/12/2026). Schermate di `/?demo`, poi si unisce e si pubblica solo dopo il suo ok; più richieste insieme escono in una sola versione.
- Si chiede prima solo per azioni che non si possono annullare: cancellare rilasci o la storia, cambiare la visibilità del repository, aprire il sito al pubblico.

## Il sito non aspetta mai le app (deciso da Tommaso il 30/12/2026)
Sito e app condividono la repository ma sono cose separate: il sito si pubblica in secondi (Vercel, da `main`), le build delle app durano una decina di minuti, ore se GitHub ha un guasto.
- Le modifiche al sito stanno in un **ramo e in una PR a sé**, mai insieme al codice di un'app, anche se la richiesta li mescola.
- Si unisce appena sono verdi "Build website" e il deploy di Vercel. Non si aspettano build di app, anche se fossero partite.
- Il sito si fa e si pubblica **per primo**, prima del lavoro sulle app.
- Dopo l'unione si controlla il sito vero (`https://theatre-suite.vercel.app`) e solo allora si dice a Tommaso che è online.
- Le modifiche al solo sito o ai documenti non avviano le build delle app (`paths-ignore` nei workflow `<app>.yml`): una nuova app deve averlo anche nel suo.

## Prima di lavorare
Leggi **`docs/00_indice_e_stato.md`** (indice: quale documento aprire, app, regole fisse). Lo stato di un'app è in cima alla sua specifica; versioni, PR e rilasci si leggono da `package.json` e da `gh`.
Gli altri documenti si aprono solo se servono. Il codice vince sempre sui documenti: se divergono, correggi il documento.

**Cantinella non fa più parte della suite** (30/12/2026): il codice resta in `apps/cantinella` com'è, non si aggiorna e non si rilascia. Non rimetterla nel sito o nel launcher se Tommaso non lo chiede.

## Lingua e stile
- Rispondi in italiano; codice, nomi di file e commit in inglese. Messaggi brevi, solo l'essenziale.
- Nel resoconto finale non elencare ciò che è andato a buon fine: solo cosa non è riuscito e perché, decisioni prese da solo (una riga di motivo), problemi e rischi, cosa resta (in ordine di priorità).
- Le scelte ordinarie di grafica e interfaccia le prendi tu, coerenti con la suite. Chiedi prima, con anteprima, solo per modifiche importanti (palette, stile generale, struttura delle schermate, nuove modalità, collegamento tra le app).
- Nuova app: poche domande mirate, breve specifica, aspetta l'ok prima di scrivere codice.

## Regole del codice
- Grafica solo da `packages/ui` (`theme.css`, `components.tsx`, `icons.tsx`, `tokens.css`); ogni app aggiunge solo il proprio accento. Un componente usato da due app nasce in `packages/ui` ed è annotato in `docs/suite/02_design.md`.
- Il modello dello spettacolo e i motori (audio, DMX) stanno in `crates/` / `packages/`, condivisi.
- Testi: l'inglese è la chiave, l'italiano nel dizionario dell'app; un test controlla che ogni chiave sia tradotta.
- File dell'utente: formati leggibili e versionati, campi sconosciuti conservati, scritture atomiche. Nessuna retrocompatibilità fino alla prima pubblicazione (vedi 00).
- Offline, nessun dato fuori dal computer senza scelta esplicita, installazione innocua (per utente, senza amministratore).
- Mai due file che differiscono solo per le maiuscole (Windows e Mac).
- **Mac**: menu, stampa, computer sveglio e file aperti dal Finder passano da `crates/suite-shell` e `packages/ui`; le differenze di testo sono chiavi `@mac` nei dizionari; dopo aver cambiato permessi, tipi di file o CSP di un'app si lancia `node tools/mac/config.mjs`.
- Prima di scegliere versioni di librerie, controlla quelle attuali e dillo.
- **Licenze di terze parti**: dopo ogni cambio di dipendenze (anche solo di versione) si lancia `pnpm licenses:write`; font, icone, suoni o codice altrui aggiunti a mano si dichiarano in `tools/licenses/manual.mjs` (`docs/suite/14_licenze.md`).
- Ogni consegna cambia la versione dell'app (`package.json`, `src-tauri/Cargo.toml`, `tauri.conf.json`, riga in `Cargo.lock`) e deve avere la build verde su GitHub Actions prima dell'unione.
- Rilasci: li crea la CI quando Claude lo chiede (vedi "Flusso di lavoro", 5). Mai rilasciare con la build rossa.
- Mai dati veri (messaggi, rubriche, copioni, foto) nella repository pubblica.

## Comandi
`pnpm install` · `pnpm -r typecheck` · `pnpm --filter <app> exec vitest run` ·
`cargo test -p suite-link -p launcher-core -p audio-engine -p dmx-engine -p phone-server -p suite-shell -p projection -p cue -p video -p sound-listen` ·
anteprima di un'app nel browser: `/?demo` (porte: Diaframma 1420, Bardo 1421, Granvelo 1423, launcher 1424, Cue 1425, sito 1426, Video 1427).
Librerie Linux per compilare i crate Tauri: `libwebkit2gtk-4.1-dev libgtk-3-dev libasound2-dev libsoup-3.0-dev librsvg2-dev libudev-dev`.

## Flusso di lavoro
1. **Ramo**: un ramo per lavoro, partendo da `main` aggiornato (`claude/<tema>` o il ramo assegnato dalla sessione). Il lavoro non pubblicato resta sul ramo: prima di aggiungerne, riallinealo a `main`.
2. **Commit** in inglese, piccoli, con il messaggio che spiega il perché. Push a ogni fase finita (le chat lunghe non devono perdere lavoro).
3. **Verifica prima del push**: `pnpm -r typecheck`, test dell'app toccata, anteprima `/?demo` se cambia l'interfaccia. La verifica su Windows la fa la CI (circa 10 minuti), che parte con la PR, non con il push su un ramo: l'esito si controlla una volta con `gh api "repos/tommi-tr/theatre-suite/actions/runs?branch=<ramo>"`.
4. **PR e unione**: al "pubblica" (per sito e documenti, a lavoro finito) Claude apre la PR (cosa cambia, cosa non è stato provato), aspetta la build verde (per il sito vale la sezione "Il sito non aspetta mai le app") e la unisce con un **merge commit** (mai squash: la promozione di una Beta controlla che il suo commit sia in `main`). Una PR incerta resta aperta e da lì esce una Beta; si unisce quando la Beta va bene.
5. **Rilascio**, solo su richiesta di Tommaso (dalle sessioni non si possono spingere tag: il tag lo crea la CI). Le note sono in italiano, semplici: cosa cambia e, per una Beta, cosa provare; si leggono nel launcher.
   - **Stabile per Windows (la via normale, anche senza prova)**: si pubblica una Beta (sotto) e, unita la PR, la si rende stabile con `promote.yml` e `mac: later`. Non si ricostruisce nulla e il Mac non parte.
   - Stabile con il Mac, **solo se Tommaso chiede il Mac**, da `main`: `gh api -X POST repos/tommi-tr/theatre-suite/actions/workflows/<app>.yml/dispatches -f ref=main -f 'inputs[release]=stable' -f 'inputs[notes]=…'` (questo comando costruisce sempre anche il Mac).
   - Beta, da qualunque ramo: lo stesso con `ref=<ramo>` e `inputs[release]=beta`. Il numero è normale (`0.9.0`); se la Beta va corretta si alza (`0.9.1`). Un ramo che modifica `.github/workflows/` non può pubblicare: prima si uniscono i workflow.
   - La Beta va bene: si unisce la PR, poi `…/workflows/promote.yml/dispatches -f ref=main -f 'inputs[app]=<app>' -f 'inputs[version]=<versione>' -f 'inputs[mac]=later'`: gli stessi file per Windows diventano la versione stabile, senza ricostruire. Senza `mac: later` il Mac si costruisce in quel momento: solo se Tommaso lo chiede.
   - **Il Mac si fa solo quando Tommaso lo chiede** (deciso il 30/12/2026 e precisato il 01/01/2027: costa di più). Prima l'app si definisce e si prova su Windows; finché non lo dice lui non si costruisce, non si rilanciano build Mac e non si scrive o corregge codice per Mac. Quando lo chiede, se la versione è già stabile serve alzare il numero e usare il comando stabile con il Mac.
   - **Le Beta sono solo per Windows** (deciso da Tommaso il 30/12/2026, che prova lì). Sul Mac resta l'ultima versione che ha il file.
   - Dopo, controllare che il rilascio esista con i file per Windows (e per Mac, se richiesto).
6. **Nuova app nel launcher**: una riga in `crates/launcher-core/src/apps.rs`, una in `apps/launcher/src/lib/apps.ts` (con la frase tradotta in `i18n/it.ts`), nuova versione del launcher. **Nel sito**: una voce in `apps/site/src/lib/apps.ts` (logo e testi in italiano e inglese), una in `FIRST_RELEASE_QUOTES`, una riga in `changes.ts`.
7. **Sito**: `pnpm --filter site build` poi `pnpm --filter site preview` (porta 1426; la ricerca funziona solo sul sito costruito; nella sandbox `NODE_USE_ENV_PROXY=1`). Ogni testo nuovo in italiano e in inglese.
8. `cargo fmt` mai su tutto il crate, solo sui file toccati.

## Evitare conflitti (regole per tutti i rami)
- **Cambiano una sola volta per lavoro, in un solo punto**: la versione dell'app (`package.json`, `Cargo.toml`, `tauri.conf.json`, riga in `Cargo.lock`). Due rami che cambiano la stessa app confliggono sempre qui: l'ultimo che unisce risolve tenendo il numero più alto.
- **`Cargo.lock` e `pnpm-lock.yaml`**: non si modificano a mano. In caso di conflitto si prende la versione di `main` e si rigenera (`cargo metadata` / `pnpm install`), poi si ricontrolla la versione dell'app.
- **Documenti**: ogni lavoro tocca **solo i file della propria app** (la sezione "Stato attuale" in cima alla specifica e il resto di quel file). `docs/00_indice_e_stato.md` è un indice stabile: non si aggiorna a ogni lavoro (niente versioni, PR o tag lì dentro). Le cose trasversali si aggiungono **in fondo** a `docs/decisions.md` e `docs/da-fare.md`, una riga per voce (due rami che aggiungono righe diverse in fondo non confliggono quasi mai).
- **Prima di aprire una PR**: `git fetch origin && git merge origin/main` nel ramo, risolvi, riprova typecheck e test. I conflitti restano quasi sempre sui numeri di versione.
- Due sessioni non lavorano insieme sulla stessa app: se un'altra PR o un altro ramo tocca gli stessi file, fermati e chiedi.
- Documenti trasversali (`docs/suite/`) e `packages/ui`: modifiche piccole e uniscile subito, perché tutte le app le usano.

## Documentazione: regola di chiusura
A fine lavoro, **nello stesso ramo del codice**:
1. aggiorna la sezione **"Stato attuale"** in cima alla specifica dell'app (stato, cosa resta da provare, limiti) e il dettaglio di ciò che è finito, nello stesso file;
2. aggiungi le decisioni importanti **in fondo** a `docs/decisions.md` (data · app · decisione);
3. se resta un'azione per Tommaso o un problema trasversale, una riga in `docs/da-fare.md`;
4. per il sito, aggiungi una riga a `apps/site/src/data/changes.ts` a ogni rilascio.
Il Progetto Claude per le chat normali legge `main`: i documenti arrivano lì solo dopo l'unione.
