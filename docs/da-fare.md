# Da fare (utente) e problemi aperti

Lista viva: ogni voce su **una riga**, si aggiunge in fondo alla sezione e si cancella quando è fatta (così due rami non toccano le stesse righe). Lo stato di ogni app è nella sua specifica (sezione "Stato attuale"); l'indice è `00_indice_e_stato.md`.

## Promemoria per l'utente
- **Cue**: test globale in `docs/cue/COME_PROVARE.md`; per la prova vera di primario e secondario servono due PC Windows e un cavo Ethernet; il pedale (Arduino) è rimandato a una chat apposita.
- **Sito (14)**: collegare il repository a Vercel con Root Directory `apps/site`; segreto `VERCEL_DEPLOY_HOOK` su GitHub; CNAME nel pannello DNS di `tomru.it` (Aruba?); mandare il **link PayPal**; scegliere il nome definitivo del sottodominio; dire se nel piè di pagina vuole il proprio nome come titolare. Leggere con il launcher davanti guide e descrizioni delle app (scritte dai documenti, non da una prova).
- **Impostazioni GitHub** (le scritture sono bloccate per Claude): Settings → Security: Secret protection (Secret scanning, Push protection) e Private vulnerability reporting; Off Agentic autofix e AI Scan. Settings → Actions → General → "Require approval for all outside collaborators". About ⚙ → Description: "Desktop apps for the theatre: sound cues, scripts, production, lighting, show control. Windows."
- **Prima installazione del launcher**: dai rilasci di `theatre-suite` (o dal sito, quando sarà aperto); **tutte le altre app si installano dal launcher**.
- **Feedback** = issue pubbliche su `theatre-suite`. **Mai dati veri nel repository pubblico** (messaggi, rubriche, copioni, foto).
- **Istruzioni del progetto (Progetto Claude)**: sostituirle con `docs/suite/istruzioni-progetto-claude-ai.md` (versione breve che rimanda alla repository).
- Installer non firmati: "Windows ha protetto il PC" → Ulteriori informazioni → Esegui comunque (spiegato sul sito, in guida e in una finestra sulla home).

## Problemi aperti
- **Nessuna prova su Windows reale** di: rilevamento app del launcher, installazione silenziosa `/S`, aggiornamento del launcher, "Torna al launcher" (registro, primo piano, Ctrl+Maiusc+L), Windows "pulito" senza amministratore; Cantinella (Ctrl V fuori dai campi, stampa, trascinamento nel Piano, date, `.ics` e vCard); estensione Chrome di Diaframma; **Cue** (finestre di sistema, recupero dopo crash, secondo schermo, video, PowerPoint, rete vera con due PC).
- **Cue, rimandati** (13): Bardo come sorgente del copione, riscrittura delle modifiche della serata nei file di Diaframma e Granvelo, suono di prova dell'audio, PAKE per l'abbinamento, pedale Arduino.
- Bardo: possibile anomalia tra due pagine con battuta vuota (non riprodotta). Diaframma: VLC solo con scorciatoie predefinite; MP3/AAC ~15 ms; linea del pallino sopra "USCITE".
- **Dal controllo trasversale** (11): menu condiviso in `packages/ui`, icone import/export, contrasto dei testi tenui, componenti condivisi per chip / stati vuoti, `closeLabel` tradotto ovunque.
- Diaframma non ha test vitest (solo controllo dei tipi e test Rust).
- **Porte di sviluppo**: Diaframma 1420, Bardo 1421, Cantinella 1422, Granvelo 1423, launcher 1424, Cue 1425, **sito 1426**; prossima 1427.
- **Nomi di file**: mai due file che differiscono solo per le maiuscole.
- Da decidere: firma digitale, licenza (per ora nessuna: tutti i diritti riservati), macOS e Linux. Granvelo e telefono: l'utente lo ha citato, ma nei documenti il collegamento al telefono esiste solo in Diaframma.
- **Loghi ripetuti nel sito** (`apps/site/src/lib/apps.ts`): se un logo cambia in 02, cambiarlo anche lì. **Testi del sito in due lingue**: ogni testo nuovo va scritto in italiano e in inglese (14).

## Quando si passa a 1.0 (lo dice l'utente; in quest'ordine, non prima)
1. Launcher a 0.4.2 o successivo **verificato installato** (i 0.3.x leggono ancora `theatre-suite-releases`).
2. Cancellare il repository `tommi-tr/theatre-suite-releases` (Settings → Danger zone).
3. Cancellare il secret `RELEASES_TOKEN` e **revocare il token personale** (profilo → Settings → Developer settings → Personal access tokens).
5. Numerazione 1.0: decidere quali app salgono; versione in `package.json`, `Cargo.toml`, `tauri.conf.json`, `Cargo.lock`. Il formato dei file diventa la versione 1 pubblica; `HIDDEN = false` nel sito.

## Come provare (lista rapida)
- **Granvelo**: `docs/granvelo/12_granvelo_avanzamento.md`, "Come provare la 0.6.0"; prova del cavo in `10_granvelo.md`. Anteprima del design: https://claude.ai/artifact/SKcCiWaAjvocz6wt9EEmiN
- **Cue**: design https://claude.ai/artifact/TGUypUrghdLRvYDD167BME; test globale: `docs/cue/COME_PROVARE.md`.
- **Launcher 0.5**: una sola schermata con le 5 app; provare Installa, Aggiorna, una versione vecchia dal menu "…", Disinstalla.
- **Giro del 16/11**: in ogni app logo + `Spettacolo / file` è il pulsante "Torna al launcher" (anche Ctrl+Maiusc+L); "Modifiche non salvate" con Annulla · Non salvare · Salva. Dettaglio in 11.
- Cantinella: 09. Launcher: 07. Diaframma e Bardo: 05 e 08.
- **Sito**: anteprima di stile (iniziale) https://claude.ai/artifact/MdpVAvZuwTgzdByFessu2G; il sito vero in locale: `pnpm --filter site build` e `preview`, http://localhost:1426/ (italiano) e `/en/`; online, nell'anteprima di Vercel una volta collegato il progetto.
- **Sito online senza download** (dopo l'unione della PR del sito 0.5.2): Vercel → importare la repo con Root Directory `apps/site`; poi dominio e record DNS (Aruba). Per riaccendere i download: `DOWNLOADS_ENABLED = true` in `apps/site/src/config.ts`. Dettaglio in `docs/site/14_sito.md`.
- **Prove di dicembre (12/12)**: su Windows reale provare "Aggiorna tutto" del launcher con due app da aggiornare, il trascinamento dei GO sul copione in Cue.
- **Diaframma 0.3.3 su Windows (14/12)**: in Prove spostare Spotify, Chrome e il lettore interno su un'altra uscita, dall'elenco Uscita e trascinando il pallino, e controllare che restino lì; chiudere Diaframma e controllare che tornino com'erano.
- **Revisione del 18/12** (dopo i rilasci): reinstallare l'estensione Chrome di Diaframma (0.2.0, nuova porta); provare su Windows l'installazione di un'app dal launcher e, con due PC, l'abbinamento di Cue (anche sbagliando il codice 5 volte); il telefono di Diaframma e di Granvelo (nuovo server interno).
- **Sicurezza, lavori aperti** (18/12): PAKE per l'abbinamento di Cue; codice del telefono in chiaro negli indirizzi (Wi-Fi aperti). Diaframma: id fisso dell'estensione Chrome per controllare l'origine esatta.
- **Prima di rendere privata la repository**: sito online con `/api/releases.json`, tutti i computer con il launcher 0.5 o successivo (gli altri leggono solo GitHub), feedback spostato sul sito (`FEEDBACK` in `apps/launcher/src/lib/feedback.ts`).
- **Sito e prove online (23/12)**: collegare Vercel, l'archivio Redis gratuito e il dominio seguendo "Mettere online il sito" in `docs/site/14_sito.md`; dire quale nome e contatto mettere nella pagina Privacy come responsabile dei dati; provare una sessione vera con due telefoni.
- **Sicurezza, lavori aperti** (18/12): codice del telefono in chiaro negli indirizzi (Wi-Fi aperti). Diaframma: id fisso dell'estensione Chrome per controllare l'origine esatta.
- **Cue 0.7.0 da provare** (23/12): controller PlayStation vero, prova del suono, scrittura nei file di Diaframma e Granvelo (con copie), copione di Bardo, abbinamento con due PC. Passi in `docs/cue/COME_PROVARE.md`, punti 4, 6, 7 e 8.
- **Diaframma 0.4.0 su Windows (23/12)**: in Console due tracce su due uscite diverse (casse e cuffie), preascolto, velocità con "Tieni il tono", crossfade automatico; far partire una traccia in Spettacolo, passare in Console e portarla su un deck; in Prove aprire due file e premere "Suona insieme".
- **Video 0.2.0, prima prova su Windows** (23/12): passi in `docs/video/15_video.md`, "Come provare". Le cose da guardare meglio: secondo schermo o proiettore vero, un `.pptx` con PowerPoint installato, PowerPoint dal vivo, staccare e riattaccare il proiettore durante un video.
- **Diaframma sul Mac (23/12)**: in Prove far suonare Spotify, cambiarne il volume e poi l'uscita, rispondendo Consenti alla domanda di macOS; provare play, pausa e avanti; staccare le cuffie; chiudere Diaframma e controllare che tutto torni normale. Elenco completo in `docs/diaframma/05_diaframma.md`, "Prove su macOS".
