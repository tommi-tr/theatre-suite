# 07 — Launcher e progetti di spettacolo

## Stato attuale (aggiornare a fine lavoro)
**Launcher** (porta 1424): conosce Diaframma, Bardo, Cantinella, Granvelo e Cue e crea i loro documenti nel formato attuale (`crates/theatre-project/src/apps.rs`, con test). Stato al 14/12/2026: 0.4.8 non ancora rilasciata (la 0.4.8 cambia solo la descrizione di Diaframma, senza più il launchpad; la 0.4.7 non è mai stata rilasciata) (**Aggiorna tutto** quando ci sono almeno due aggiornamenti di app installate: una conferma, poi in coda uno alla volta, Theatre Suite per ultima perché si riavvia; "Tieni questa versione" diventa **Usa una vecchia versione** dentro "Tutte le versioni"). **Da provare su Windows**: Aggiorna tutto con due o più app (la coda deve proseguire anche se un'app era aperta),  rilevamento delle app, installazione silenziosa `/S`, aggiornamento del launcher, "Torna al launcher" (registro, primo piano, Ctrl+Maiusc+L), Windows pulito senza amministratore. Nessun test vitest (solo tipi e test Rust). **0.4.9** (18/12/2026, non ancora rilasciata): Tauri 2.13 e librerie aggiornate; più sicuro: un `progetto.theatre` ricevuto da altri non può più puntare a file fuori dalla sua cartella né a computer di rete; si installano solo installer con checksum SHA-256 di GitHub e solo dalla repository ufficiale (o da quella scelta); scaricamenti lenti non si interrompono più dopo 60 s. **Da provare su Windows**: installare e aggiornare un'app dal launcher.


Stato: sezione "Stato attuale" qui sotto. Prima versione 9/11/2026, 0.2.0 il 12/11, 0.3.0 il 13/11/2026 (ramo `launcher-dev`, PR #2), 0.3.1 il 14/11 e **0.3.2 il 15/11** (ramo `cantinella-dev`, PR #4), 0.4.0 il 16/11 (PR #5) e **0.4.2 il 16/11 sera** (PR #6: repository pubblico, rilasci e feedback in `theatre-suite`; la 0.4.1 è su `granvelo-dev`), 0.4.4 il 20/11 (Cue nell'elenco, ramo `cue-dev`) e **0.4.5 il 21/11 (Granvelo nell'elenco, `cue-dev`)**. Note tecniche nel codice: `docs/launcher/ARCHITECTURE.md`. Punto di partenza, non regola rigida. Piattaforma: **solo Windows** (macOS rimandato, vedi 03).

## Idea
Launcher unico (nello spirito dello Start Center di LibreOffice): punto d'ingresso; in alto le **app della suite** (si avviano), sotto gli **spettacoli**; si sceglie lo spettacolo e si vede tutto ciò che la suite ha prodotto per esso; accesso rapido ai documenti di ogni app e creazione di nuovi; prepara la serata; copia uno spettacolo (tournée). Dal 13/11 è anche **il posto da cui si installano e aggiornano le app e il launcher stesso** (pagina "Theatre Suite"). Le app restano programmi separati.

## Principi
- **Non possiede i dati**: i documenti restano file delle app, nel loro formato, leggibili.
- Le app funzionano **anche da sole** (doppio clic su un file o avvio diretto).
- **Un progetto si sposta**: percorsi relativi; per condividere si usa la cartella.
- **L'indice si ricostruisce** dalla cartella (se rovinato → `progetto.theatre.damaged`).
- **Offline**; frase fissa in fondo alla pagina "Theatre Suite": "Funziona senza internet. I tuoi spettacoli restano sul tuo computer e non addestrano le AI." Contatti con internet: controllo versioni (settimanale disattivabile, o "Controlla ora") e **download di un installer solo quando l'utente preme Installa e conferma**.
- **Modello aperto**: campi sconosciuti vengono conservati al salvataggio.

## Progetto di spettacolo
Una **cartella** con `progetto.theatre` (JSON, `format: "theatre.project"`, `formatVersion: 1`): titolo, sottotitolo, copertina, documenti (id stabile, app, titolo, percorso relativo, **fase**), `parent` per le copie. Scritture atomiche.

**Fasi**: Preparazione · Prove · Spettacolo; selettore con conteggi. Niente stellina né archivio: ciò che è in fase **Spettacolo** è ciò che serve per lo spettacolo. **"Apri tutto per lo spettacolo"** apre i documenti in fase Spettacolo (Diaframma: il primo, il resto elencato; con un Cue in fase Spettacolo apre solo Cue, vedi sotto). **"Tutto pronto per la serata"** controlla che esistano e che i file audio di Diaframma siano trovati. I problemi e l'elenco di "Apri tutto" mostrano **il nome del file con l'estensione** (e il titolo tra parentesi se diverso).

**Documenti**: si aprono con **doppio clic** (o Invio); nessuna scritta di istruzione. Un documento il cui file **non si trova più** mostra "nome.estensione · non trovato" e un pulsante **Rimuovi** (anche nel riquadro dei problemi: "Togli dallo spettacolo"); toglie solo la riga dall'indice. Un file ancora presente non si può togliere (tornerebbe alla scansione successiva).

**Nuovo documento**: Diaframma (scaletta vuota formato 3), **Bardo** (copione vuoto formato 1 con il titolo scelto; Bardo completa il resto), dal 14/11 **Cantinella** (produzione vuota formato 1, es. "Produzione"), dal 20/11 **Cue** (`.tcue` formato 1 senza copione) e dal **21/11 Granvelo** (`.granvelo` formato 1: palco 8 × 6 × 4,5 m, memorie legate all'indirizzo DMX, dissolvenza 3 s, nessuna luce; id generato dal launcher; es. "Luci della sala grande"). Il formato del documento vuoto sta in `crates/theatre-project/src/apps.rs` (`new_document_text`), con un test che lo confronta con il formato attuale; per Granvelo un secondo test in `packages/show-files/src/granvelo/launcher-new.test.ts` verifica che il suo lettore lo apra.

**Esportazioni di Bardo**: sotto ogni copione, elenco comprimibile "n copie esportate" con i file `.pdf .docx .odt .txt .rtf` della cartella dello spettacolo (anche sottocartelle, non spettacoli annidati) il cui nome comincia con il nome del file `.bardo` o con "<titolo del copione> - "; tipo, nome, data; doppio clic apre con il programma predefinito. Non sono salvate nell'indice: si ritrovano ogni volta.

**In produzione**: pulsante nella copertina dello spettacolo, a sinistra di "Mostra nella cartella" (verde quando attivo). Gli spettacoli in produzione stanno in cima alla Home sotto "In produzione", gli altri sotto "Altri spettacoli". È una scelta personale (impostazioni del launcher, per id dello spettacolo), non scritta nella cartella. Una copia in produzione porta in cima la sua scheda originale.

**Copertina**: immagine (`copertina.jpg`) o colore automatico, modificabile. Il colore automatico (dal titolo) è calcolato in `packages/core` (`showColor`), lo stesso per launcher e app. Nelle app: fascia + sfumatura del colore dello spettacolo e barra `[LOGO APP] Spettacolo / Documento` (dal 16/11 uguale in tutte le app, vedi 02 e 11).

**Copia**: "Crea copia" in `Copie/<nome>` o altrove; nuovo id, `parent`; copia atomica; in Home dentro la scheda dell'originale come elenco puntato.

**Collegamenti tra prodotti**: fuori dal launcher; il primo collegamento forte è **Cue**, che legge i documenti di Diaframma, Granvelo e Bardo dello stesso spettacolo tramite gli id stabili dei documenti.

## Cue nel launcher (fatto il 20/11/2026, launcher 0.4.4; specifica in 13)
- **Riga in `crates/theatre-project/src/apps.rs`** (con test del formato) e in `apps/launcher/src/lib/apps.ts`: app `cue`, estensione `.tcue`, ruolo "Show control", accento Gesso, icona Filo.
- **Nuovo documento Cue**: un `.tcue` formato 1 senza copione (zip con `show.json` minimo); Cue all'apertura propone "Carica il copione" (PDF o Bardo dello stesso spettacolo).
- **Fase Spettacolo**: se lo spettacolo ha un documento Cue in fase Spettacolo, "Apri tutto per lo spettacolo" apre **solo Cue** (se Cue si è davvero aperto) ed elenca il resto come "non serve"; se Cue non c'è o non parte, le altre app si aprono come prima (`crates/launcher-core/src/launch.rs`, con test). "Tutto pronto per la serata" controlla anche ciò che il `.tcue` richiama (documenti di Diaframma e Granvelo, file audio, video) nelle fasi successive.
- L'**icona del launcher** ha un quinto tratto nell'accento di Cue.

## Pagina "Theatre Suite" (pulsante "Esplora, installa e aggiorna")
Pulsante in Home accanto a SUITE (puntino ambra se c'è un aggiornamento). La pagina è così (dalla 0.3.2; dalla 0.4.4 con 5 app in griglia a 3 colonne e una sesta scheda "Altre app in arrivo"):
- **Testata = Theatre Suite stesso** (il launcher non è più una scheda tra le altre): marchio grande, titolo, frase; sotto la frase **versione installata**, stato (Aggiornata / Nuova versione / Tenuta alla x) e **azione principale** (**Aggiorna alla x**, con barra di avanzamento); a destra stato del controllo, **Controlla ora**, interruttore **Controlla automaticamente ogni settimana**; in fondo alla testata **Tutte le versioni** e **Tieni questa versione** (valgono per il launcher).
- **Una scheda per app**: Diaframma, Bardo, Cantinella, **Granvelo** (dalla 0.4.5, al posto del segnaposto "Luci"; ruolo "Banco luci", magenta Gelatina, icona Banco), Cue (schede della stessa altezza per riga; una colonna se la finestra è stretta). Ogni scheda: filetto nel colore dell'app, icona grande, nome, ruolo, **frase su di cosa si occupa**, **versione installata**, stato, azione principale (**Installa**, **Aggiorna alla x**, **Apri**), **Tutte le versioni** (data, note, "Installata", "Disponibile offline", **Installa** / **Reinstalla** per ognuna, anche le più vecchie) e **Tieni questa versione**. **Nessun percorso** e nessun "cambia posizione". Una scheda mostra "In arrivo" solo se l'app è marcata `soon` in `apps.ts` e non è installata (oggi nessuna).
- **In fondo, testo unico senza riquadri** (per non confonderlo con le schede delle app), centrato: frase offline con lucchetto; crediti ("Ideata da Tommaso Ruscitti, costruita insieme a Claude (Anthropic).", © e versione); "Hai trovato un problema o hai un'idea? **Scrivici**" (il link apre la finestra Feedback).

**Installare**: conferma con cosa succede (versione attuale → nuova; avviso se più vecchia: "i file salvati con una versione più nuova potrebbero non aprirsi, prima fai una copia dello spettacolo"; l'app aperta verrà chiusa). L'installer si scarica solo da `github.com` (pubblico), si controlla con lo SHA-256 pubblicato da GitHub, si **conserva** nella cartella dati del launcher (`installers/<app>/<versione>/`) per reinstallarlo senza internet, e si esegue: app in modo silenzioso per utente (`/S`).

**Aggiornare il launcher stesso (dalla 0.3.2)**: il launcher scarica il proprio installer, avvia `Installer /P /UPDATE /R` (finestrella di avanzamento senza domande, conserva collegamenti e impostazioni, **riapre da solo il launcher** alla fine) e si chiude. Costanti e test in `crates/launcher-core/src/install.rs` (`SELF_UPDATE_ARGS`). Da provare su Windows reale.

**Usa una vecchia versione** (dentro "Tutte le versioni"; prima "Tieni questa versione"): per un'app (o per il launcher), il launcher non propone aggiornamenti finché è installata quella versione (utile prima di uno spettacolo). Installare un'altra versione toglie la scelta. **Aggiorna tutto** (0.4.7): con due o più aggiornamenti di app installate, un pulsante in testata li mette in coda dopo una sola conferma; si installano uno alla volta e Theatre Suite, che si riavvia, va per ultima.

**Fonte delle versioni (dalla 0.4.2)**: i rilasci del **repository pubblico `tommi-tr/theatre-suite`** (tag `<app>-v<semver>`, un `*-setup.exe` Windows ciascuno; bozze e pre-rilasci ignorati; vedi 04). **Le versioni "ultime" che il launcher mostra sono quelle dei rilasci pubblicati, non quelle del codice**: un'app compare con una versione installabile solo dopo che il suo tag ha prodotto il rilascio (tag spinti **uno alla volta**: con più di tre insieme GitHub non avvia i workflow). I rilasci li crea la CI di ogni app su tag con il token integrato (nessun secret; Claude non può creare rilasci direttamente). Il vecchio repository `theatre-suite-releases` è ritirato: una fonte salvata che lo nomina torna alla predefinita (`Settings::load`, con test). Rilevamento su Windows: registro `Uninstall\<NomeApp>`, poi `%LOCALAPPDATA%\<Nome>\<exe>` (per Granvelo e Cue: `Granvelo`, `Cue`). Idea futura: fissare la versione per spettacolo.

**Feedback (dalla 0.4.2)**: finestra con tipo, app, messaggio, versioni (visibili, spuntabili). Il launcher non invia nulla: apre una **nuova issue pubblica** di `tommi-tr/theatre-suite` con il testo già scritto (la finestra avverte: "Su GitHub il messaggio è pubblico: non scrivere password o dati privati"), oppure copia il testo. Nessun indirizzo email è pubblicato: `FEEDBACK_EMAIL` in `src/lib/feedback.ts` resta vuoto (il pulsante email resta nascosto) e si può riempire più avanti, magari con un indirizzo dedicato. L'elenco delle app nella finestra è quello di `apps.ts` (escluse le `soon`).

## Schermate
- **Home**: in alto **Suite** (una scheda per app: icona, nome, ruolo, versione con lucchetto se tenuta, "Apri"; "In arrivo"/"Non installata") con "Esplora, installa e aggiorna"; sotto **Spettacoli** con "Ordina per" (Ultima modifica · Nome · Personale: si trascinano le schede, e trascinare passa a Personale), "Apri una cartella…" e "Nuovo spettacolo" **con lo stesso peso visivo**; gruppi "In produzione" / "Altri spettacoli"; schede **tutte della stessa altezza** (il sottotitolo occupa sempre una riga).
- **Progetto**: copertina (Nome, Cambia copertina, Crea copia, **In produzione**, Mostra nella cartella); fasi + Pronto + Apri tutto **sempre su una riga** (il testo dello stato si accorcia); una colonna per app.
- **Theatre Suite** (sopra); finestre Nuovo spettacolo, Copia, Copertina, Nome, Nuovo documento, Installa, Feedback, Impostazioni.

## Come launcher e app si parlano
Il launcher avvia l'app con il percorso del documento come argomento; l'app legge `progetto.theatre` accanto al file per nome e colore (`parseShowIndex` in `packages/core`). Canale in tempo reale: possibilità futura.

**Torna al launcher (fatto il 16/11/2026, PR #5; grafica in 02)**: l'app, aperta dentro un progetto, avvia il launcher con `--show <cartella dello spettacolo>` (crate `suite-link`, launcher trovato dal registro; Ctrl+Maiusc+L). Il launcher è a istanza unica (`single-instance`): non apre una seconda finestra, riceve l'argomento, porta la sua finestra in primo piano e apre la schermata di quello spettacolo; se non è aperto, si avvia e fa lo stesso. L'app non si chiude. Da provare su Windows reale.

## Tecnologia
`apps/launcher` (Tauri 2 + React + TypeScript), finestra senza cornice, associazione `.theatre`, istanza unica, installer NSIS per utente. Logica in crate Rust testati: `crates/theatre-project` (modello, app conosciute e nuovi documenti, scansione, copia, "pronto", versioni e rilasci, esportazioni) e `crates/launcher-core` (impostazioni, rilevamento, avvio, controllo e download degli aggiornamenti, installazione, copertine). **Aggiungere un'app = una riga in `crates/theatre-project/src/apps.rs` (+ testo del documento nuovo con test del formato), una in `apps/launcher/src/lib/apps.ts`, le stringhe in `src/i18n/it.ts` e i dati demo in `src/lib/demo.ts`.** Icone del launcher: `pnpm --filter launcher icons`. UI condivisa in `packages/ui` e `packages/core`. Pagina Theatre Suite: `screens/Suite.tsx` (`useAppControls` e `VersionsPanel` condivisi tra testata e schede). Porta di sviluppo **1424** (vedi 01). CI "Launcher · Windows installer": typecheck, test, build; su tag `launcher-v*` pubblica il rilascio in questo repository (lo stesso passo è nei workflow delle altre app).

## Decisioni
**9 novembre 2026**: launcher unico; app separate; progetto = cartella con `progetto.theatre`; niente collegamenti né "Esporta per la compagnia"; copertina immagine/colore; logica in crate testati.

**12 novembre 2026 (0.2.0)**: Suite in alto, Spettacoli sotto; tolti stellina e archivio; doppio clic; feedback senza server; icona Bardo rame.

**13 novembre 2026 (0.3.0)**
- **Le app si installano e aggiornano dal launcher**, solo su richiesta e con conferma; tutte le versioni pubblicate sono installabili, anche le precedenti; installer conservati; **Tieni questa versione**.
- Pagina rinominata "Theatre Suite", più curata (schede per app), senza percorsi.
- Rilasci in un repository pubblico, creati dalla CI (dal 16/11 lo stesso repository del codice).
- Home: ordinamento (Ultima modifica / Nome / Personale con trascinamento), **In produzione** in cima, schede di altezza uguale, pulsanti dell'intestazione di pari peso.
- Spettacolo: documenti mancanti rimovibili; problemi con nome file ed estensione; nuovi copioni Bardo; esportazioni Bardo sotto il copione; tolta la scritta "Doppio click…".
- Crediti a nome di Tommaso Ruscitti; tolto "Costruita con…".

**14 novembre 2026 (0.3.1)**: **Cantinella** prende il posto del segnaposto "Produzione" (ruolo "Produzione", ardesia, icona Telaio): si apre, si crea, si installa come le altre; tratto ardesia nell'icona del launcher; colore dello spettacolo condiviso con le app tramite `packages/core`.

**15 novembre 2026 (0.3.2)**
- **Pagina Theatre Suite simmetrica**: il launcher diventa la **testata** della pagina (con versione, aggiornamento, versioni e "Tieni questa versione"); le app stanno in una griglia a schede di pari altezza.
- **Feedback, crediti e frase offline diventano un solo testo senza riquadri** in fondo alla pagina (non si confondono con le schede delle app); il feedback è un link "Scrivici".
- **Il launcher si aggiorna da solo**: scarica l'installer, mostra una finestrella di avanzamento, si chiude e si riapre aggiornato (`/P /UPDATE /R`). Non più "segui l'installer e riapri a mano".

**15 novembre 2026 (sera)**: **solo Windows** per tutta la suite (macOS rimandato); porta di sviluppo del launcher **1424**; **"Torna al launcher"** deciso (`--show <cartella>`).

**16 novembre 2026, sera (0.4.2, PR #6)**: il repository `theatre-suite` è **pubblico**; i rilasci stanno lì e `theatre-suite-releases` è ritirato; il feedback va nelle **issue pubbliche** di `theatre-suite` (nessuna email pubblicata, avviso nella finestra); un'impostazione che nomina il vecchio repository torna alla predefinita.

**20 novembre 2026 (Cue, 0.4.4)**: Cue entra nel launcher (riga in `apps.rs` e `apps.ts`, nuovo `.tcue` senza copione, quinto tratto nell'icona, pagina a 3 colonne con "Altre app in arrivo"); "Apri tutto per lo spettacolo" con un Cue in fase Spettacolo apre solo Cue se si è davvero aperto.

**21 novembre 2026 (0.4.5)**: **Granvelo entra nel launcher come app vera** (il segnaposto "Luci" sparisce): scheda con installazione e aggiornamento, riconoscimento dei `.granvelo`, creazione di un documento vuoto formato 1 (test in Rust e nel lettore di Granvelo); dati demo alle versioni reali delle app; tag dei rilasci da spingere **uno alla volta**.
