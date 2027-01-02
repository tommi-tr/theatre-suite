# Decisions

- 2026-11-04 · Monorepo with pnpm workspaces: `apps/*`, `packages/ui`, `packages/core`. One Cargo workspace at the root.
- 2026-11-04 · Shared UI written as plain React components + one CSS file of design tokens (no UI framework), so every app gets the same look with no extra weight.
- 2026-11-04 · i18n: tiny in-house helper (English text as key, Italian dictionary). No external library.
- 2026-11-04 · Fonts Geist / Geist Mono bundled through @fontsource (offline).
- 2026-11-04 · Windows installer: NSIS, per-user (no admin rights), WebView2 bootstrapper embedded.
- 2026-11-09 · One launcher for the whole suite. A show is a folder with an index file `progetto.theatre` (JSON, versioned, unknown fields preserved). Apps stay separate programs; the launcher lists and opens their documents. No links between documents in the launcher for now.
- 2026-11-09 · Show model and launcher logic live in Rust crates (`theatre-project`, `launcher-core`) with tests, so they can be checked without compiling the Tauri window.
- 2026-11-09 · Copy of a show = new folder with all the files, nested in `Copie/` of the original or anywhere the user chooses; copies are listed inside the original's card.
- 2026-11-09 · Weekly update check: only looks, never downloads or installs; starts only after a first-run notice; the user can turn it off.
- 2026-11-09 · Bardo: the page is an editable document (ProseMirror) paginated live with spacers; automatic blocks (title page, characters, lists) are written by Bardo from the script data.
- 2026-11-09 · Bardo: all non-text data (characters, categories, format…) lives in the document attributes, so undo covers it.
- 2026-11-09 · Bardo: old versions are kept gzip-compressed inside the .bardo file and are never exported.
- 2026-11-09 · Bardo: PDF = the pages on screen, printed by WebView2 PrintToPdf on Windows (system print window elsewhere). Word (.docx) and LibreOffice (.odt) use named paragraph styles and common system fonts.
- 2026-11-09 · Bardo: import of .docx/.txt by rules and statistics, no AI.
- 2026-11-09 · Bardo accent: copper (rame); icon: "battute".
- 2026-11-14 · Cantinella: one JSON file per production (`.cantinella`, format 1), sections as keys of `data`, unknown keys kept. Frame "C": sections on top, parts on the left. Accent slate (ardesia), icon "Telaio".
- 2026-11-14 · Shared: `TitleBar` takes `show` (show name + colour band) and `version`; `StatusLight`, `CopyPreview` in `packages/ui`; show index reading and show colour in `packages/core` (`show.ts`), reused by the launcher.
- 2026-12-03 · Bardo 0.3: the .bardo format is forward and backward compatible. Only optional fields are added, unknown fields and blocks are kept or opened as text, a newer file opens with a notice; `formatVersion` changes only if an old Bardo could lose data.
- 2026-12-03 · Bardo: images live inside the .bardo file as `auto` blocks (kind `image`, data URL, longest side ≤ 2000 px).
- 2026-12-03 · Bardo: system fonts listed by the Rust side (`fontdb`); Word/LibreOffice exports name the same font.
- 2026-12-03 · Bardo: "only the pages that changed" compares a fingerprint of each page (text, position, header/footer) with the last PDF or print.
- 2026-12-03 · Bardo: spelling with Hunspell dictionaries read by the `spellbook` crate (MPL-2.0), built into the program (Italian: GPL-3.0 dictionary of the Italian Writing Aids, English: en_GB, MIT/BSD; licences in `apps/bardo/src-tauri/dictionaries`). Same results on every computer, offline; the system spelling of the web view is turned off. Personal dictionary in the settings, "Ignore all" in the script data.
- 2026-11-16 · Granvelo phase 0: one flat JSON file per show (`.granvelo`, `app: "granvelo"`, `format: 1`), stable opaque ids, metres with origin at the centre of the proscenium (X left→right from the audience, Y upstage, Z up), `universe: 1` on every light, aim as a target point, unknown top-level keys kept.
- 2026-11-16 · Granvelo memories: one binding per document — `address` (default, 512 DMX values) or `fixture` (values per light and channel position); switching converts every memory with the current patch. Groups and Grand Master are output masters, not recorded in memories.
- 2026-11-16 · Granvelo crossfade reference in TypeScript (`apps/granvelo/src/model/crossfade.ts`) with test vectors that the Rust DMX engine (phase 1) mirrors: fade in for rising intensity, fade out for falling, fade in for everything else, delay, move in dark, rounding floor(x + 0.5).
- 2026-11-16 · Granvelo settings split: what belongs to the show (memory binding, default crossfade, emergency memory) is in the file; what belongs to the computer (language, theme, units, DMX device, preview detail) in the app's data folder. Same Settings window.
- 2026-11-16 · Shared: `GRANVELO_LOGO` (geometry + stroke per size) and icons `blackout`, `ftb`, `emergency`, `bench`, `stage`, `plug` in `packages/ui`; the launcher's "Luci" placeholder uses the Gelatina accent and the Banco icon (launcher 0.4.1).

## Sintesi per date, 9/11–4/12/2026 (dal vecchio indice; il dettaglio è nelle specifiche)
- **9–15/11**: launcher unico, app separate, progetto = cartella con `progetto.theatre`; app installate e aggiornate dal launcher su richiesta; nessuna retrocompatibilità fino alla prima pubblicazione; Cantinella locale e offline; solo Windows; rilasci per tag per app; specifica di Granvelo.
- **16/11**: barra del titolo uguale e "Torna al launcher" (`suite-link`), conferme in-app, impostazioni uniformi; repository pubblico, rilasci e feedback in `theatre-suite`, nessuna licenza per ora; Granvelo: accento Gelatina, icona Banco, Show "Nastro", Open DMX a 30 aggiornamenti al secondo, Blackout / FTB / Grand Master solo sulle intensità, nessun buio alla disconnessione, in Blind nulla va all'uscita.
- **17/11 (Granvelo)**: completo alla 0.6.0, formato 1; bocciate "Punta qui", "Trova", taratura teste mobili; Indietro con i tempi della memoria precedente; Emergenza bloccante; Lock = Ctrl L esatto; stampe di sistema.
- **20/11 (Cue)**: specifica e design; fase 0 (motori in crate condivisi, Cue nel launcher); fasi 1–5 e revisione 0.6.1 (dettaglio in 13); stile di risposta sintetico.
- **21/11 (launcher 0.4.5)**: Granvelo entra nel launcher come app installabile; documenti `.granvelo` formato 1; tag dei rilasci spinti uno alla volta.
- **3–4/12 (sito)**: sito statico in `apps/site` (Astro, senza Starlight), Vercel in un sottodominio di `tomru.it` (provvisorio `suite.tomru.it`); gli .exe restano nei rilasci di GitHub; **nascosto** fino alla prima pubblicazione; suite gratuita (Vercel Hobby; link PayPal per offerte); stile "Programma di sala" (scartate A e C); colori e caratteri condivisi (`tokens.css`); niente tracciamento né cookie; **versione inglese** sotto `/en/`; installazione dal launcher messa in evidenza e avviso Windows spiegato in parole semplici (finestra sulla home); niente verifica SHA-256; FAQ in gruppi con la filosofia della suite (file tuoi, niente AI, non sostituisce l'artista, niente online); pagine di istruzioni per app vuote fino alla versione 1; mappa del sito in pagina propria; Novità con una riga per versione e citazioni di Shakespeare per le prime release; privacy e condizioni approvate. Dettaglio in 14.
2026-12-05 · Granvelo, Cue · Granvelo e Cue salgono a 0.6.2 (schema luci, telefono, banchi, controller PlayStation al posto dell'Arduino); il ramo è stato aggiornato con main.
- **11/12 (sito 0.5.2)**: interruttore `DOWNLOADS_ENABLED` (oggi `false`): il sito va online con i pulsanti di download inerti e l'avviso "Per ora non ci sono release"; nessun link agli installer nelle pagine. Resta `HIDDEN = true`. Dettaglio in 14.
2026-12-12 · Suite (packages/ui) · Con il touchpad i fader seguono le dita (rotella invertita rispetto al mouse); il touchpad si riconosce dai passi della rotella non multipli di 120.
2026-12-12 · Granvelo, Cue · "Parte da sola" si spunta sulla memoria che parte senza GO (non più sulla precedente); le memorie tolte dalla sequenza restano al loro posto come "saltate" (`skip` nel file), con la scelta se contarle nella numerazione.
2026-12-12 · Granvelo · Con "Muovi al buio" una testa mobile accesa ai due capi si abbassa nella prima metà, si sposta e risale nella seconda (stessa durata); per transizione si possono tenere accese alcune teste (`transition.stayLit`).
2026-12-12 · Granvelo · Blind si apre anche sulla memoria in scena; all'uscita, se è cambiata, si chiede se portare le modifiche in scena.
2026-12-12 · Granvelo · Proprietà della luce in quattro schede (Luce, Posizione, Canali, Gruppi) invece di una colonna unica: deciso senza anteprima, su richiesta di trovare più facilmente canali e gruppi.
2026-12-12 · Cue · Il puntino del GO sta sul testo nel punto scelto e si trascina in Prepara; un clic su un GO già dato lo rimette in standby e lo spettacolo riparte da lì.
2026-12-12 · Launcher · "Aggiorna tutto" mette in coda gli aggiornamenti delle app installate e li fa uno alla volta, il launcher per ultimo; "Usa una vecchia versione" è dentro "Tutte le versioni".
2026-12-12 · Bardo · "Margini speculari" diventa "Fronte-retro": anche intestazione e piè di pagina si specchiano sulle pagine pari, come in LaTeX (twoside).
2026-12-14 · Diaframma · Tolto il Launchpad (modalità, impostazioni, suoni standard); resta solo il rintocco di Test uscita, su un piccolo motore suo.
2026-12-14 · Diaframma · In Prove il registro delle modifiche (uscita e volume dei programmi, volume delle uscite) si riapplica solo alla chiusura o dopo un crash, non più a ogni aggiornamento: era il motivo per cui l'uscita scelta tornava indietro. Ogni sorgente ha anche l'elenco Uscita, oltre al pallino da trascinare.
2026-12-18 · Suite · Revisione generale: Tauri 2.13 e librerie aggiornate in tutte le app (nuova versione per ognuna, nessun cambiamento visibile); `rust-version` delle app a 1.92, il minimo di Tauri 2.13. `symphonia` 0.6 e `windows` 0.101 non aggiornati (cambiano l'interfaccia: lavoro a parte).
2026-12-18 · Launcher · `ureq` resta a 3.5 (`~3.5.1`): la 3.6 sostituisce ring con aws-lc-rs, che su Windows si compila in C con cmake; da rivedere se serve una novità della 3.6.
2026-12-18 · Suite · Tolte funzioni e costanti mai usate (trovate con knip, confermate con una ricerca nel repository) e il componente Cue `ComingSoon.tsx`; i componenti `ComingSoonCard`/`ComingSoonPill` di `packages/ui` restano, documentati in 02_design.
2026-12-18 · Suite · Revisione di sicurezza (launcher e reti): percorsi dei progetti solo dentro la cartella (`manifest::safe_rel`); installer solo con SHA-256 di GitHub e solo dalla repository chiesta; abbinamento di Cue senza codice nuovo automatico dopo 5 errori e con un tentativo al secondo; ponte dell'estensione Chrome di Diaframma sulla porta 47814 (la 47811 è di Cue).
2026-12-18 · Cue · PAKE (SPAKE2) per l'abbinamento non fatto in questa revisione: cambia il protocollo e va provato con due PC veri. Resta il rischio principale su un Wi-Fi condiviso col pubblico (vedi `docs/cue/NETWORK.md`).
2026-12-18 · Suite · Avvio più leggero: in Bardo l'esportazione Word/LibreOffice e in Granvelo lo schema luci del telefono si caricano solo quando servono (−276 kB e −200 kB di JavaScript all'avvio).
2026-12-18 · Diaframma, Granvelo · Pagina del telefono su un server proprio condiviso (`crates/phone-server`, solo libreria standard) al posto di `tiny_http`, che apriva un thread per ogni connessione senza limiti né tempi massimi: ora 16 richieste insieme, 5 s per richiesta, solo indirizzi locali.
2026-12-23 · Launcher · Solo gestore delle app (richiesta di Tommaso): tolti spettacoli, copie, copertine, documenti e il crate `theatre-project`. I file `progetto.theatre` e le cartelle già creati non vengono toccati.
2026-12-23 · Launcher · Versioni dal sito, GitHub di riserva finché è pubblico. Si accetta solo l'indirizzo esatto previsto per app, versione e nome del file, con SHA-256 obbligatorio; la fonte non si può più cambiare dalle impostazioni.
2026-12-23 · Launcher · Installando una versione vecchia "Resta su questa versione" è già acceso: chi torna indietro non vuole vedersi riproporre subito l'aggiornamento.
2026-12-23 · Launcher · Disinstallazione dal launcher: toglie solo il programma, file e impostazioni restano.
2026-12-23 · Granvelo · Un solo schema luci al posto di "per americane" e "pianta": lo stesso disegno (`src/plot`) per schermo, carta e telefono, con i colori in variabili `--gp-*`.
2026-12-23 · Granvelo · Nello schema il clic seleziona, come nelle altre viste; la mappa degli indirizzi si apre con il doppio clic o con "Canali DMX".
2026-12-23 · Granvelo · Controller di gioco: lettura condivisa in `packages/core`, tasti pericolosi solo tenuti premuti 1 secondo; attivo anche con il Lock, come la tastiera; fermo quando Granvelo non è in primo piano (evita il doppio GO con Cue).
2026-12-23 · Sito · Prove online su `/prove/`, senza account: un link segreto per chi organizza, uno per gli attori, uno personale per ogni dispositivo. Indipendenti da Cantinella: nessun collegamento né importazione.
2026-12-23 · Sito · Chiavi delle sessioni dopo `#` e mai negli indirizzi delle richieste; per questo niente pulsante "apri WhatsApp" con il testo già scritto (la chiave finirebbe a un altro sito): si copia o si usa la condivisione del telefono.
2026-12-23 · Sito · Conferme, annullamenti e scene arrivano agli attori solo con "Pubblica"; le date proposte si vedono subito. Le risposte degli altri sono nascoste, salvo scelta di chi organizza.
2026-12-23 · Sito · Archivio Redis di Upstash (piano gratuito, via Vercel) usato con semplici richieste HTTPS; tutto si cancella 60 giorni dopo l'ultima data. Preact per le pagine interattive (leggero, licenza MIT), regole in `packages/rehearsals`.
2026-12-23 · Sito · Versioni e download passano dal sito (`/api/releases.json`, `/api/download/`), attivi anche con i download spenti nelle pagine perché li usa il launcher. Tolti i link ai rilasci di GitHub.
2026-12-23 · Cue · Controller PlayStation con gli stessi comandi dei tasti (stesso codice): il Lock non lo ferma; i comandi pericolosi (blackout, fade to black, emergenza, ferma audio) si danno tenendo premuto.
2026-12-23 · Cue · Il copione di Bardo diventa un PDF impaginato da Cue dentro il `.tcue`, con l'elenco delle battute: lo spettacolo resta un file solo e i GO seguono la battuta, non la pagina. Niente sillabazione.
2026-12-23 · Cue · Le modifiche della serata si scrivono nei file di Diaframma e Granvelo solo su richiesta, valore per valore, con copia nelle versioni e rifiuto se il file è cambiato; dopo la scrittura annulla/ripeti riparte da capo.
2026-12-23 · Cue · Abbinamento con SPAKE2 (`spake2` 0.4.0, RustCrypto; mai verificato da un ente indipendente, ma è la scelta mantenuta) e protocollo 2: solo versioni uguali si collegano, gli abbinamenti vecchi si rifanno una volta.
2026-12-23 · Diaframma · Nuova modalità Console (0.4.0): i deck partono dalla scaletta ma non la cambiano mai, salvo "Salva nella traccia"; un deck che suona rifiuta sempre un'altra traccia.
2026-12-23 · Diaframma · Cambiare modalità non ferma il suono: ogni modalità comanda solo i propri suoni, una riga mostra quelli delle altre, Stop all e Pause all valgono per tutto.
2026-12-23 · Diaframma · Un solo equalizzatore per le tre modalità, con otto suoni pronti in parole semplici; anche frequenze, tagli, eco, distorsione e mono si salvano nella traccia (campi facoltativi, formato 3 invariato).
2026-12-23 · Diaframma · Prove: il lettore interno unico è sostituito da fino a 12 file preparati, che partono insieme e restano alla riapertura; l'equalizzatore generale di Prove è tolto, ogni file ha il suo.
2026-12-23 · Video · Nuova app per tutto ciò che si proietta (richiesta di Tommaso), file `.tvideo`. La sera si apre solo Cue: chi disegna e comanda gli schermi sta in `packages/projection` e `crates/projection`, che Video usa e Cue userà uguali.
2026-12-23 · Video · Tre soli livelli con un nome (Sfondo, Sopra, Testo): un passo di sfondo toglie ciò che ha sopra, salvo "Lascia ciò che è sopra". Più livelli sarebbero difficili da capire durante lo spettacolo.
2026-12-23 · Video · Immagini e diapositive dentro il file, video fuori in `video/` accanto al file: si copiano da soli, anche salvando in un'altra cartella.
2026-12-23 · Video · PowerPoint: di norma diapositive ferme (sicure, veloci, con titoli e note); "PowerPoint dal vivo" solo per chi vuole le animazioni e solo su Windows. Le macro sono sempre disattivate.
2026-12-23 · Video · L'immagine non va mai sul monitor dove c'è la finestra di Video, e la finestra del proiettore non prende mai la tastiera.
2026-12-23 · Cue · Le proiezioni vengono solo dal file di Video, uno per spettacolo: la modalità "Proiezioni" è tolta, e quello che era stato preparato lì va rifatto in Video. Due posti dove preparare le stesse cose avrebbero confuso.
2026-12-23 · Cue · Indietro rimette sugli schermi tutto quello che c'era prima del GO; Blackout e Fade to black restano solo per le luci, il Tappo (T) è per gli schermi.
2026-12-23 · Cue · Gli schermi si aprono da soli nello Show, solo sul primario e mai sul monitor di Cue.
2026-12-23 · Diaframma · Prove su macOS: volume e uscita di un programma passano da Diaframma (Core Audio, da macOS 14.2) solo quando l'utente li cambia. Il permesso si chiede prima: mentre macOS aspetta la risposta dopo, si ferma tutto l'audio dell'app.
2026-12-23 · Diaframma · Su macOS niente "Scelta automatica delle uscite": obbligherebbe a far passare da Diaframma il suono di tutti i programmi.
2026-12-23 · Diaframma · Il computer resta sveglio con il Lock attivo, mentre suona qualcosa e nei 15 minuti dopo.
2026-12-27 · Granvelo · Controller: un solo schema di tasti per Banco e Show, nessuna combinazione. Options salva e □ azzera solo tenuti mezzo secondo, per non sovrascrivere per sbaglio.
2026-12-27 · Granvelo · Le teste legate a un punto si ricalcolano in tutte le memorie con un avviso, senza chiedere conferma; muovere la testa a mano la sgancia. I valori restano nella memoria: Cue legge il file come prima.
2026-12-27 · Granvelo · La posizione vera di una testa si ricava puntandola su tre segni del palco (il quarto è facoltativo: in simulazione migliora di pochi centimetri), non chiedendo angoli di montaggio.
2026-12-29 · Tutte · GitHub (rami, PR, unioni, rilasci) lo gestisce Claude in ogni sessione; Tommaso installa, aggiorna e prova solo dal launcher. Claude decide volta per volta se una versione è Beta.
2026-12-29 · Launcher · Beta = pre-rilascio con un numero normale, spente all'inizio. Quando va bene diventa stabile con gli stessi file: ciò che esce è esattamente ciò che è stato provato.
2026-12-29 · Granvelo · □ porta sempre a zero (prima alternava valore della memoria e zero): il tasto non deve mai rialzare una luce.
2026-12-29 · Granvelo · La leva destra sposta il punto illuminato sulla pianta del palco, non pan e tilt; tolte le inversioni: se una testa vera va dalla parte sbagliata va tarata. Solo nella taratura la leva muove ancora pan e tilt.
2026-12-29 · Granvelo · Istruzioni e palco dal vivo sono finestre di sistema separate (nome `side-…`): non salvano nulla, ricevono tutto dalla principale; nello Show le passano i tasti, così Spazio è sempre GO. Sul Mac Cmd W chiude solo quella in primo piano.
2026-12-29 · Granvelo · □ tenuto alterna minimo e massimo (chiesto da Tommaso; sostituisce "porta sempre a zero"); da metà va al minimo. ○ tenuto spegne tutto ciò che non è nel gruppo.
2026-12-29 · Granvelo · Taratura delle teste sugli angoli del palco, senza segni a terra: contano le misure del palco nel disegno.
2026-12-29 · Granvelo · I colori salvati stanno nel file dello spettacolo, con i livelli esatti dei canali, non nelle impostazioni del computer: seguono lo spettacolo.
2026-12-29 · Granvelo · Il Mac si riprende dopo questo giro di modifiche: la CI costruisce il file, ma non si dedica lavoro né prove.
- **30/12 (sito)**: creato su Vercel un progetto di prova senza dominio (`theatre-suite.vercel.app`, Root Directory `apps/site`), con `HIDDEN = true` e `DOWNLOADS_ENABLED = false`; nome e dominio definitivi si aggiungono più avanti allo stesso progetto. Prima di rendere privata la repository servono dominio vero, `GITHUB_RELEASES_TOKEN`, limite di spesa a 0 $ per Actions e la modifica dei link a GitHub nel sito (`ISSUES_URL`, `REPO_URL`). Se il nome cambia: `SITE_URL` in `apps/site/src/config.ts` e in `crates/launcher-core/src/sources.rs`, poi nuovo launcher.
2026-12-30 · Granvelo · Durante una dissolvenza i cursori del Banco e dello Show si muovono con le luci, invece di saltare al valore finale.
2026-12-30 · Granvelo · Le luci del Banco sono per numero anche in Stretto (prima per indirizzo DMX): un solo ordine dappertutto.
2026-12-30 · Sito · Dal sito si scarica solo il launcher; Novità mostra sempre tutte le versioni stabili, anche con i download spenti; le Beta restano visibili solo nel launcher.
2026-12-30 · Sito · Tolta la guida "Il tuo primo spettacolo": nata quando il launcher gestiva gli spettacoli, oggi ripeteva le pagine delle app; il percorso completo andrà nelle istruzioni di Cue.
2026-12-30 · Sito · "Organizza le prove" è un pulsante a parte nel menu, perché è uno strumento e non una pagina da leggere.
2026-12-30 · Tutte · Cantinella messa da parte (deciso da Tommaso): via da launcher e sito, codice conservato in `apps/cantinella`, niente rilasci; la sua build parte solo a mano.
2026-12-30 · Sito · Prove online: si chiedono solo nomi o soprannomi, con un avviso sempre visibile contro cognomi e dati personali. L'archivio resta Redis: dati piccoli che scadono da soli, e il codice è già fatto e provato.
2026-12-30 · Tutte · Le Beta escono solo per Windows, dove Tommaso le prova; l'app per Mac si costruisce quando la Beta diventa stabile (`promote.yml`).
2026-12-30 · Sito · Più essenziale (chiesto da Tommaso): Novità solo nel piè di pagina e nella mappa, un solo "Scarica" nella home, niente "La compagnia" nel menu.
2026-12-30 · Sito · Prove online: l'archivio passa da Redis a Neon (deciso da Tommaso). Le sessioni scadute le cancella il sito ogni notte. Una riga per sessione e ogni scrittura in un solo comando, così due risposte insieme non si perdono.
2026-12-30 · Granvelo · Dall'emergenza si esce anche con E E, come si entra; subito dopo averla accesa E non conta, perché chi preme di fretta non la spenga.
2026-12-30 · Granvelo · La striscia dello Show scorre solo di un posto; se il salto è diverso resta ferma, invece di incrociare le schede.
2026-12-30 · Sito · Prove online (chiesto da Tommaso): niente nome se basta il personaggio, tabella compatta come Xoyondo, link di chi organizza da salvare prima di continuare, scene da 60 minuti. La stima dei minuti dalla lunghezza del copione è stata tolta.
2026-12-30 · Tutte · Una Beta può diventare stabile anche solo per Windows (`promote.yml`, `mac: later`): lo decide Tommaso quando il Mac deve aspettare.
2026-12-30 · Sito · Statistiche di visita con Vercel Web Analytics (deciso da Tommaso), mai nelle pagine delle sessioni di prove, perché il loro link è una chiave.
2026-12-30 · Launcher · File recenti (chiesto da Tommaso): si leggono gli elenchi che le app hanno già, senza cambiarle; non avendo l'ora di apertura, prima l'ultimo file di ogni app. La scheda del launcher si chiama "Launcher" perché "Theatre Suite" è il titolo della pagina.
2026-12-30 · Launcher · Con le versioni Beta accese il controllo delle novità è a ogni apertura (chiesto da Tommaso): una Beta appena uscita non si vedeva fino al controllo settimanale. Il controllo settimanale spento vale anche qui.
2026-12-30 · Tutte · Il Mac si costruisce solo per le versioni stabili, dopo le prove su Windows (chiesto da Tommaso: i Mac costano di più): niente build Mac su push e PR.
2026-12-30 · Launcher · File recenti a dettagli (come Esplora risorse), sito sopra i recenti con l'indirizzo scritto, niente "Mostra nella cartella" per i programmi (chiesto da Tommaso).
- 30/12/2026 · Sito · Installazione tutta in `/scarica/` (tolte le tre pagine guida, con rimando dai vecchi indirizzi); tema chiaro/scuro che segue il computer.
- 30/12/2026 · Tutte · Sito e app avanzano separati (chiesto da Tommaso): le modifiche al solo sito o ai documenti non avviano le build delle app. Stessa repository, niente ramo permanente per il sito.
- 30/12/2026 · Granvelo · Sei pagine (Palco, Luci, Indirizzi, Banco, Sequenza, Show) e un solo pulsante Connessioni al posto di Allestimento · Banco · Show (chiesto da Tommaso). Le memorie seguono sempre le luci quando cambia un indirizzo, anche nei file già fatti; una sola sequenza per file; "controller" senza marche.
- 30/12/2026 · Granvelo · Le americane si creano e si tolgono solo nella pagina Palco, non più trascinando una luce; luci aggiunte ed eliminate solo nella pagina Luci.
- 2027-01-01 · Suite · Tutti gli esempi (demo, segnaposto, citazioni) vengono dal teatro greco e latino: niente Goldoni né Shakespeare. Nel sito titoli diretti, sottotitoli fatti di frasi e nessuna etichetta di ruolo delle app.
- 01/01/2027 · suite · Si pubblica solo su richiesta di Tommaso; la CI costruisce solo le app toccate (o tutte se cambiano le parti comuni).
- 01/01/2027 · suite · Claude consiglia prima di eseguire quando una richiesta ha un costo inatteso o c'è una strada migliore; parlare del modo di lavorare non fa partire build (chiesto da Tommaso).
- 01/01/2027 · suite · Il Mac (codice e build) solo su richiesta di Tommaso, anche per le versioni stabili: si passa da Beta e `promote.yml` con `mac: later`.
- 01/01/2027 · suite · Guide solo sul sito, per compiti, dall'essenziale all'approfondito senza livelli visibili; accanto al come si spiega il perché, con causa ed effetto sempre espliciti e schermate. Regole in `docs/site/16_scrivere_le_guide.md`.
- 01/01/2027 · suite · La cosa che parte al prossimo GO si chiama "standby" in tutta la suite (Diaframma diceva "attenzione").
- 01/01/2027 · suite · F1 aprirà la guida sul sito e le guide interne di Diaframma e Bardo si toglieranno: un solo testo da aggiornare.
- 01/01/2027 · sito · Guide lunghe: una pagina per capitolo, con l'elenco sempre accanto, così la ricerca porta al capitolo giusto e si può mandare il link di uno solo.
- 01/01/2027 · sito · Le schermate delle guide si rifanno con un comando, dall'interfaccia vera con un motore finto che sta nel sito (`apps/site/scripts/guide-shots/`): niente dati di prova nelle app.
- 01/01/2027 · Diaframma · Se l'uscita scelta si stacca: avviso ben visibile, e al ricollegamento il suono ci torna da solo (deciso da Tommaso; da fare).
- 01/01/2027 · suite · Il selettore in alto tiene il nome che ha in ogni app: modalità (Diaframma, Cue, Video), pagina (Granvelo), fase (Bardo). Le guide usano la parola dell'app.
- 01/01/2027 · sito · Guide di tutte le app su una base comune: ogni app ha file propri e una riga in `src/guide/registered.ts`, così più chat possono scriverle insieme.
- 01/01/2027 · Cue · In pausa il GO riprende soltanto, come in Diaframma (deciso da Tommaso; da fare nell'app).
- 01/01/2027 · Cue · Il primario sta in regia e il secondario dietro le quinte: si conduce in due, e se il collegamento cade resta la regia. Non è un computer di riserva.
- 01/01/2027 · Cue · In Show ci sarà anche un pulsante GO sullo schermo, oltre a Spazio (deciso da Tommaso; da fare).
- 01/01/2027 · sito · Guida di Bardo: al posto di "Prima di andare in scena" c'è "Prima di dare il copione alla compagnia", perché Bardo non si usa durante lo spettacolo. "Partire da un copione che hai già" resta terzo (Tommaso).
- 01/01/2027 · launcher · File recenti: l'ordinamento riordina i file mostrati (la scelta di quali sono i recenti resta quella di prima) e si ricorda; quanti: 6, 10, 20, Tutti (al massimo 50, dieci per app).
- 01/01/2027 · Video · L'immagine non va mai sul monitor dove c'è la finestra di Video, per non perdere di vista i comandi (motivo approvato da Tommaso).
- 01/01/2027 · sito · Guida di Video: dieci capitoli invece di sedici, accorpati su richiesta di Tommaso; Cue ha solo un paragrafo con il link alla sua guida.
- 01/01/2027 · Video · In pausa il GO riprende soltanto, e Indietro rimette anche lo sfondo che c'era prima, come in Cue (deciso da Tommaso; da fare nell'app).
- 01/01/2027 · Bardo · La copia per un reparto potrà avere più categorie insieme, anche tutte, per un unico copione tecnico (deciso da Tommaso; da fare).
- 01/01/2027 · sito · La guida di Granvelo descrive la Beta 0.10.0 ed esce prima che sia stabile, con una riga che dice la versione (deciso da Tommaso).
- 02/01/2027 · Granvelo · In pausa il GO riprende soltanto, come in Diaframma, Cue e Video (deciso da Tommaso; da fare nell'app).
- 02/01/2027 · suite · Licenze di terze parti: informazioni complete ma mai in primo piano (chiesto da Tommaso). Sul sito una pagina linkata solo dal fondo di Privacy e dalla mappa; si resta su Geist. Inventario e questioni aperte in `docs/suite/14_licenze.md`.
- 02/01/2027 · suite · L'elenco delle licenze è generato dalle dipendenze vere con uno script nostro (niente strumenti nuovi), salvato nella repository e controllato dalla CI; lo stesso file sta nella cartella dell'app, in Impostazioni → Licenze e sul sito. Accettate le licenze permissive e MPL 2.0; GPL e LGPL fermano la CI.
- 02/01/2027 · Bardo · Dizionari in file separati accanto al programma, mai incorporati (quello italiano è GPL-3.0). Sostituisce la scelta del 3/12/2026. Ok di Tommaso.
- 02/01/2027 · Bardo, Cue, Video · Caratteri tenuti nella repository, originali e mai modificati, in `packages/ui/fonts`: Source Serif 4 di Adobe (taglio SmText, maiuscoletto disegnato) e Liberation Sans 2.1.5 al posto di quella GPL di PDF.js. Ok di Tommaso.
- 02/01/2027 · Bardo · Inglese britannico o americano, scelto per copione (campo `english`; britannico se manca). Nessun controllo della grammatica (deciso da Tommaso).
- 30/12/2026 · Granvelo, Cue, Sito · Memorie dinamiche (chieste da Tommaso): un solo linguaggio in `packages/light-code`, da cui nascono editor, manuale sul sito e istruzioni per le AI; il motore DMX calcola gli effetti da solo, senza essere riscritto (misurato: 0,14% del tempo di un fotogramma). Parole del linguaggio solo in inglese: quelle italiane danno un suggerimento.
- 30/12/2026 · Sito · Anche con il sito nascosto, un'AI può leggere il manuale delle memorie dinamiche (`robots.txt`); le pagine restano `noindex`.
- 31/12/2026 · Granvelo · Connessioni è una pagina al pari delle altre, non una finestra; la taratura delle teste è una vista di Indirizzi, sempre in vista; i canali DMX si leggono e si danno solo in Indirizzi (chiesto da Tommaso).
- 31/12/2026 · Granvelo, Cue · Le memorie dinamiche sono della memoria intera, mai della singola luce, e vincono sui valori DMX (chiesto da Tommaso). Alcune si suonano dal vivo con il controller: i tasti che nominano sono loro finché sono in scena, tranne GO ed Emergenza.
- 31/12/2026 · Tutte · Nei testi non si nominano le intelligenze artificiali da usare (chiesto da Tommaso).
- 31/12/2026 · Granvelo · La taratura delle teste sta in Luci, non con gli indirizzi: vale anche se l'indirizzo cambia. La pagina Indirizzi si chiama DMX e si apre sullo schema luci (chiesto da Tommaso; sostituisce la riga sopra sulla taratura).
- 31/12/2026 · Granvelo, Cue · Memorie dinamiche: da 84 a 57 funzioni, le più usate; quelle dal vivo si suonano con controller, tastiera o mouse; `follow` muove davvero le teste mobili (chiesto da Tommaso).
