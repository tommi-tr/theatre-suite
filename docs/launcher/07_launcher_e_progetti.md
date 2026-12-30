# 07 — Launcher (Theatre Suite)

## Stato attuale (aggiornare a fine lavoro)
**0.6.1** (30/12/2026): con le versioni Beta accese il launcher cerca le novità **a ogni apertura** e appena si accendono, non una volta a settimana (se il controllo settimanale è spento, non cerca da solo).

**0.6.0** (29/12/2026): **versioni Beta**, spente all'inizio (Impostazioni → Versioni Beta). Da accese compaiono nell'elenco e tra gli aggiornamenti con il segno "Beta"; prima di installarle un avviso consiglia di lavorare su una copia dei file. Provato su Linux (test e schermate); **da provare** con una Beta vera.

**0.5.0** (23/12/2026): il launcher è **solo il gestore delle app**: una schermata con le app, le loro versioni e gli aggiornamenti. Tolti spettacoli, tournée, documenti, copertine ed esportazioni. Le versioni arrivano **dal sito**, con GitHub come riserva.
- **Provato** su Linux: test Rust e vitest, schermate chiaro/scuro, lettura dei rilasci veri di GitHub e download di un installer vero con SHA-256.
- **Da provare su Windows**: installare, aggiornare, tornare a una versione vecchia, disinstallare, "Mostra nella cartella", "Aggiorna tutto" con due app (una aperta), aggiornamento del launcher da 0.4.x a 0.5 (deve sparire l'associazione dei file `.theatre`, non i file), "Torna al launcher".
- **Da provare quando il sito è online**: elenco e download dal sito (finché non risponde si usa GitHub da solo).
- **Da provare su un Mac vero**: primo avvio con "Apri comunque", installare e aggiornare un'app, disinstallare (va nel Cestino).
- **Limiti**: il feedback usa ancora le issue pubbliche di GitHub (da spostare sul sito prima di rendere privata la repository).

Note tecniche: `docs/launcher/ARCHITECTURE.md`. Porta di sviluppo 1424.

## Cosa fa
Una sola schermata, **le app della suite**. I file dell'utente non passano dal launcher: si aprono dalle app.

- **In alto, come sta la suite**: "Tutto aggiornato", "2 aggiornamenti disponibili", "Nessuna connessione a internet" (le app si aprono lo stesso), "Installa le app che ti servono"; sotto, la data dell'ultimo controllo. A destra **Controlla ora** e, con almeno due aggiornamenti, **Aggiorna tutto**.
- **Una scheda per app**: logo, nome, cosa fa in poche parole, versione installata, stato in parole (Aggiornata · È uscita la x · Resti su questa · Non installata), pulsanti **Apri**, **Aggiorna** o **Installa**. Filetto del colore dell'app se è installata, grigio se non lo è.
- **Menu "…" della scheda**: *Tutte le versioni e le novità* (data, note, "Pronta anche senza internet", Installa/Reinstalla per ogni versione, anche vecchia) · *Resta su questa versione* / *Proponi di nuovo gli aggiornamenti* · *Mostra nella cartella* · *Disinstalla…*
- **Riga Theatre Suite** sotto le app: versione, stato, aggiornamento e versioni del launcher stesso.
- **In fondo**: frase offline, crediti, **Scrivici** (feedback).
- **Impostazioni**: lingua, aspetto, controllo settimanale, versioni Beta.

## Regole
- **Niente parte da solo**: il controllo settimanale (a ogni apertura con le Beta accese) guarda e basta, comincia solo dopo l'avviso del primo avvio e si può spegnere. Scaricare, installare e disinstallare chiedono sempre conferma.
- **Versione vecchia**: avviso che i file salvati con una più nuova potrebbero non aprirsi; "Resta sulla x" è già acceso, così l'aggiornamento non viene riproposto subito. Installare la più nuova toglie la scelta.
- **Aggiorna tutto**: una conferma, poi un'app alla volta; se una non riesce le altre continuano; Theatre Suite per ultima perché si chiude e si riapre.
- **Disinstallare** toglie solo il programma: file e impostazioni restano.
- **File degli spettacoli**: il launcher non legge, non modifica e non cancella cartelle o file `progetto.theatre` creati dalle versioni precedenti.

## Da dove arrivano le versioni
1. `https://suite.tomru.it/api/releases.json` (contratto in `docs/suite/12_giro_dicembre_piano.md`).
2. Se non risponde o non è valido: i rilasci pubblici di `tommi-tr/theatre-suite`, senza dire nulla.
3. Se manca anche quello: resta l'elenco dell'ultima volta e gli installer già scaricati si possono reinstallare.

Le **Beta** sono i pre-rilasci di GitHub; nell'elenco del sito stanno a parte (`betas`, stessa forma di `apps`), così i launcher fino alla 0.5 non le propongono a tutti.

Quando la repository sarà **privata** basta il sito: non cambia nulla nel launcher. Se cambia l'indirizzo del sito, si cambia solo `SITE_URL` in `crates/launcher-core/src/sources.rs`.

**Sicurezza**: si installa solo un file con **SHA-256** corretto, scaricato in https dall'indirizzo esatto previsto per quell'app, versione e nome (sito o GitHub ufficiale); i rimandi sono accettati solo verso i server di GitHub; mai indirizzi, nomi o app diversi, anche se l'elenco lo chiede. I test provano elenchi manomessi.

## Torna al launcher
Le app aprono il launcher (crate `suite-link`, anche Ctrl+Maiusc+L): a istanza unica, viene in primo piano. L'eventuale `--show <cartella>` mandato dalle app è accettato e ignorato.

## Feedback
"Scrivici" apre una **nuova issue pubblica** con il testo pronto, oppure lo copia; nessun invio dal launcher. Destinazione, testo del pulsante e avviso stanno nel solo oggetto `FEEDBACK` di `apps/launcher/src/lib/feedback.ts`.

## Aggiungere un'app
1. una riga in `crates/launcher-core/src/apps.rs` (id, nome);
2. una voce in `apps/launcher/src/lib/apps.ts` (nome, frase, accento, logo) e la traduzione della frase in `src/i18n/it.ts`;
3. nuova versione del launcher. I test controllano che i due elenchi coincidano e che la frase sia tradotta; i dati demo si creano da soli.

## Storia
Dal 9/11 al 18/12/2026 (0.1–0.4.9) il launcher era anche il gestore degli spettacoli: cartelle con `progetto.theatre`, fasi, copie per le tournée, copertine, documenti nuovi, controllo "tutto pronto". Tolto il 23/12/2026 su richiesta di Tommaso; il codice è nella storia di git (crate `theatre-project`).
