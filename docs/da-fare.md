# Da fare (utente) e problemi aperti

Lista viva: ogni voce su **una riga**, si aggiunge in fondo alla sezione e si cancella quando è fatta (così due rami non toccano le stesse righe). Lo stato di ogni app è nella sua specifica (sezione "Stato attuale"); l'indice è `00_indice_e_stato.md`.

## Promemoria per l'utente
- **Provare Granvelo**: dal launcher (c'è il rilascio) o GitHub → Actions → "Granvelo · Windows installer" → Artifacts. Passi in 12. **Prova del cavo** in 10: Impostazioni → Uscita DMX → "Copia i dettagli del cavo" e incollare in chat. Meglio prima del test globale di Cue.
- **Cue**: test globale in `docs/cue/COME_PROVARE.md`; per la prova vera di primario e secondario servono due PC Windows e un cavo Ethernet; il pedale (Arduino) è rimandato a una chat apposita.
- **Sito (14)**: collegare il repository a Vercel con Root Directory `apps/site`; segreto `VERCEL_DEPLOY_HOOK` su GitHub; CNAME nel pannello DNS di `tomru.it` (Aruba?); mandare il **link PayPal**; scegliere il nome definitivo del sottodominio; dire se nel piè di pagina vuole il proprio nome come titolare. Leggere con il launcher davanti guide e descrizioni delle app (scritte dai documenti, non da una prova).
- **Impostazioni GitHub** (le scritture sono bloccate per Claude): Settings → Security: Secret protection (Secret scanning, Push protection) e Private vulnerability reporting; Off Agentic autofix e AI Scan. Settings → Actions → General → "Require approval for all outside collaborators". About ⚙ → Description: "Desktop apps for the theatre: sound cues, scripts, production, lighting, show control. Windows."
- **Prima installazione del launcher**: dai rilasci di `theatre-suite` (o dal sito, quando sarà aperto); **tutte le altre app si installano dal launcher**.
- **Feedback** = issue pubbliche su `theatre-suite`. **Mai dati veri nel repository pubblico** (messaggi, rubriche, copioni, foto).
- **Istruzioni del progetto (Progetto Claude)**: sostituirle con `docs/suite/istruzioni-progetto-claude-ai.md` (versione breve che rimanda alla repository).
- Installer non firmati: "Windows ha protetto il PC" → Ulteriori informazioni → Esegui comunque (spiegato sul sito, in guida e in una finestra sulla home).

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

## Quando si passa a 1.0 (lo dice l'utente; in quest'ordine, non prima)
1. Launcher a 0.4.2 o successivo **verificato installato** (i 0.3.x leggono ancora `theatre-suite-releases`).
2. Cancellare il repository `tommi-tr/theatre-suite-releases` (Settings → Danger zone).
3. Cancellare il secret `RELEASES_TOKEN` e **revocare il token personale** (profilo → Settings → Developer settings → Personal access tokens).
4. Rimuovere `RETIRED_RELEASES_REPO` in `crates/launcher-core/src/update_check.rs` e `without_retired_source` in `crates/launcher-core/src/settings.rs` (con il test).
5. Numerazione 1.0: decidere quali app salgono; versione in `package.json`, `Cargo.toml`, `tauri.conf.json`, `Cargo.lock`. Il formato dei file diventa la versione 1 pubblica; `HIDDEN = false` nel sito.

## Come provare (lista rapida)
- **Granvelo**: `docs/granvelo/12_granvelo_avanzamento.md`, "Come provare la 0.6.0"; prova del cavo in `10_granvelo.md`. Anteprima del design: https://claude.ai/artifact/SKcCiWaAjvocz6wt9EEmiN
- **Cue**: design https://claude.ai/artifact/TGUypUrghdLRvYDD167BME; test globale: `docs/cue/COME_PROVARE.md`.
- **Launcher**: pagina Theatre Suite → 5 schede (Diaframma, Bardo, Cantinella, Granvelo, Cue) + "Altre app in arrivo"; Nuovo documento → Granvelo crea un `.granvelo` vuoto.
- **Giro del 16/11**: in ogni app logo + `Spettacolo / file` è il pulsante "Torna al launcher" (anche Ctrl+Maiusc+L); "Modifiche non salvate" con Annulla · Non salvare · Salva. Dettaglio in 11.
- Cantinella: 09. Launcher: 07. Diaframma e Bardo: 05 e 08.
- **Sito**: anteprima di stile (iniziale) https://claude.ai/artifact/MdpVAvZuwTgzdByFessu2G; il sito vero in locale: `pnpm --filter site build` e `preview`, http://localhost:1426/ (italiano) e `/en/`; online, nell'anteprima di Vercel una volta collegato il progetto.
- **Sito online senza download** (dopo l'unione della PR del sito 0.5.2): Vercel → importare la repo con Root Directory `apps/site`; poi dominio e record DNS (Aruba). Per riaccendere i download: `DOWNLOADS_ENABLED = true` in `apps/site/src/config.ts`. Dettaglio in `docs/site/14_sito.md`.
- **Prove di dicembre (12/12)**: su Windows reale provare il touchpad sui fader (deve seguire le dita), le teste mobili al buio con un cavo DMX vero (si abbassano, si spostano, risalgono), "Aggiorna tutto" del launcher con due app da aggiornare, il trascinamento dei GO sul copione in Cue.
- **Diaframma 0.3.3 su Windows (14/12)**: in Prove spostare Spotify, Chrome e il lettore interno su un'altra uscita, dall'elenco Uscita e trascinando il pallino, e controllare che restino lì; chiudere Diaframma e controllare che tornino com'erano.
- **Revisione del 18/12** (dopo i rilasci): reinstallare l'estensione Chrome di Diaframma (0.2.0, nuova porta); provare su Windows l'installazione di un'app dal launcher e, con due PC, l'abbinamento di Cue (anche sbagliando il codice 5 volte).
- **Sicurezza, lavori aperti** (18/12): PAKE per l'abbinamento di Cue; i telecomandi da telefono (Diaframma, Granvelo) usano `tiny_http`, che apre un thread per connessione senza limite: da sostituire con un piccolo server con limiti e tempi massimi; codice del telefono in chiaro negli indirizzi (Wi-Fi aperti). Diaframma: id fisso dell'estensione Chrome per controllare l'origine esatta.
