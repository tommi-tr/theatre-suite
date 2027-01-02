# 07 — Launcher (Theatre Suite)

## Stato attuale (aggiornare a fine lavoro)
**0.8.1** (2/1/2027, Beta per Windows): elenco delle licenze dentro l'app e voce Licenze nelle Impostazioni; esempi della demo dal teatro greco.

**0.8.0** (01/01/2027, **stabile per Windows**, provata da Tommaso; comprende la 0.7.3): nel menu "…" di ogni app (non del Launcher) **Guida sul sito**, anche se l'app non è installata, nella lingua del launcher; i **File recenti** si ordinano con un clic sul titolo della colonna (di partenza: ultima modifica, dal più recente) e la scelta resta; Impostazioni → File recenti: 6 (di partenza), 10, 20 o Tutti; nel piè di pagina "© 2027 Theatre Suite, di Tommaso Ruscitti". Quali file entrano nell'elenco non dipende dall'ordinamento (vedi "Limite" della 0.7.0, ora fino a 50). Provato su Linux (test e schermate).

**0.7.3** (01/01/2027, Beta per Windows, confluita nella 0.8.0): il riquadro del sito ha lo stesso colore delle schede delle app e va a capo tra le due frasi, senza spezzare "Con Organizza le prove"; aggiornando (o reinstallando un'altra versione di) un'app già installata, l'installer parte con `/S /UPDATE` e non crea l'icona sul desktop: i collegamenti che ci sono restano. La prima installazione li crea come prima. Da provare su Windows: togliere l'icona di un'app dal desktop, aggiornarla e controllare che non ricompaia.

**0.7.2** (30/12/2026): sotto le app l'indirizzo del sito in un riquadro centrato nei colori dell'altro tema; **File recenti** a colonne (nome, cartella, app, modificato, dimensione), con un clic sulla cartella che la apre col file selezionato; piè di pagina allineato a sinistra, con il feedback per primo. Tolto "Mostra nella cartella" dal menu delle app. Solo per Windows; da provare: aprire la cartella da un file recente.

**0.7.1** (30/12/2026): con le versioni Beta accese il launcher cerca le novità **a ogni apertura** e appena si accendono, non una volta a settimana (se il controllo settimanale è spento, non cerca da solo). Solo per Windows; da provare.

**0.7.0** (30/12/2026): pagina riorganizzata (nome in alto, stato accanto a "Controlla ora", sei schede 3×2: Launcher, Bardo, Diaframma, Granvelo, Video, Cue), **File recenti** e collegamento al sito.
- Provato su Linux (test e schermate). **Da provare su Windows**: aprire un file recente con l'app chiusa e con l'app già aperta. **Da provare su Mac**: lo stesso.
- **Limite**: le app non annotano quando un file è stato aperto. L'elenco intreccia i loro elenchi (prima l'ultimo di ogni app, poi i penultimi), a parità di giro dal file modificato più di recente. Mostra al massimo 6 file, solo di app installate e solo se il file esiste.

**0.6.1** (30/12/2026): Cantinella tolta dall'elenco. Chi l'ha installata la tiene; per toglierla si usano le impostazioni di Windows, il launcher non la vede più.

**0.6.0** (29/12/2026): **versioni Beta**, spente all'inizio (Impostazioni → Versioni Beta). Da accese compaiono nell'elenco e tra gli aggiornamenti con il segno "Beta"; prima di installarle un avviso consiglia di lavorare su una copia dei file. Provato su Linux (test e schermate); **da provare** con una Beta vera.

**0.5.0** (23/12/2026): il launcher è **solo il gestore delle app**: una schermata con le app, le loro versioni e gli aggiornamenti. Tolti spettacoli, tournée, documenti, copertine ed esportazioni. Le versioni arrivano **dal sito**, con GitHub come riserva.
- **Provato** su Linux: test Rust e vitest, schermate chiaro/scuro, lettura dei rilasci veri di GitHub e download di un installer vero con SHA-256.
- **Da provare su Windows**: installare, aggiornare, tornare a una versione vecchia, disinstallare, "Mostra nella cartella", "Aggiorna tutto" con due app (una aperta), aggiornamento del launcher da 0.4.x a 0.5 (deve sparire l'associazione dei file `.theatre`, non i file), "Torna al launcher".
- **Da provare quando il sito è online**: elenco e download dal sito (finché non risponde si usa GitHub da solo).
- **Da provare su un Mac vero**: primo avvio con "Apri comunque", installare e aggiornare un'app, disinstallare (va nel Cestino).
- **Limiti**: il feedback usa ancora le issue pubbliche di GitHub (da spostare sul sito prima di rendere privata la repository).

Note tecniche: `docs/launcher/ARCHITECTURE.md`. Porta di sviluppo 1424.

## Cosa fa
Una sola schermata, **le app della suite**. Il launcher non modifica i file dell'utente: dei recenti legge gli elenchi delle app e chiede all'app di aprirli.

- **In alto**: il nome Theatre Suite; a destra come sta la suite ("Tutto aggiornato", "2 aggiornamenti disponibili", "Nessuna connessione a internet", "Installa le app che ti servono", con la data dell'ultimo controllo), **Controlla ora** e, con almeno due aggiornamenti, **Aggiorna tutto**. La barra del titolo non ripete il nome.
- **Sei schede**, in quest'ordine: **Launcher** (questo programma), Bardo, Diaframma, Granvelo, Video, Cue. Logo, nome, cosa fa, versione, stato in parole (Aggiornata · È uscita la x · Resti su questa · Non installata), pulsanti **Apri**, **Aggiorna** o **Installa**; la scheda Launcher, senza aggiornamenti, ha **Novità**.
- **Menu "…" della scheda**: *Tutte le versioni e le novità* (data, note, "Pronta anche senza internet", Installa/Reinstalla per ogni versione, anche vecchia) · *Resta su questa versione* / *Proponi di nuovo gli aggiornamenti* · *Disinstalla…* · dalla 0.8.0, per le app, *Guida sul sito* (in cima)
- **File recenti**: ultimi file aperti nelle app (`recentFiles` nel `settings.json` di ciascuna, `crates/launcher-core/src/recent.rs`); un clic li apre nell'app. Il lato nativo apre solo file presenti in quell'elenco.
- **In fondo**: collegamento al sito (guide, domande frequenti, organizzazione prove; indirizzo in `apps/launcher/src/lib/site.ts`), frase offline, crediti, **Scrivici** (feedback).
- **Impostazioni**: lingua, aspetto, controllo settimanale, versioni Beta.

## Regole
- **Niente parte da solo**: il controllo settimanale guarda e basta, comincia solo dopo l'avviso del primo avvio e si può spegnere. Scaricare, installare e disinstallare chiedono sempre conferma.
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
