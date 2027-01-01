# Da fare (utente) e problemi aperti

Lista viva: ogni voce su **una riga**, si aggiunge in fondo alla sezione e si cancella quando è fatta (così due rami non toccano le stesse righe). Lo stato di ogni app è nella sua specifica (sezione "Stato attuale"); l'indice è `00_indice_e_stato.md`.

## Promemoria per l'utente
- **Cue**: test globale in `docs/cue/COME_PROVARE.md`; per la prova vera di primario e secondario servono due PC Windows e un cavo Ethernet; il pedale (Arduino) è rimandato a una chat apposita.
- **Sito (14)**: segreto `VERCEL_DEPLOY_HOOK` su GitHub; CNAME nel pannello DNS di `tomru.it` (Aruba?); scegliere il nome definitivo del sottodominio; dire se nel piè di pagina vuole il proprio nome come titolare. Leggere con il launcher davanti guide e descrizioni delle app (scritte dai documenti, non da una prova).
- **Impostazioni GitHub** (le scritture sono bloccate per Claude): Settings → Security: Secret protection (Secret scanning, Push protection) e Private vulnerability reporting; Off Agentic autofix e AI Scan. Settings → Actions → General → "Require approval for all outside collaborators". About ⚙ → Description: "Desktop apps for the theatre: sound cues, scripts, production, lighting, show control, projections. Windows and macOS."
- **Prima installazione del launcher**: dai rilasci di `theatre-suite` (o dal sito, quando sarà aperto); **tutte le altre app si installano dal launcher**.
- **Feedback** = issue pubbliche su `theatre-suite`. **Mai dati veri nel repository pubblico** (messaggi, rubriche, copioni, foto).
- Installer non firmati: "Windows ha protetto il PC" → Ulteriori informazioni → Esegui comunque (spiegato sul sito, in guida e in una finestra sulla home).

## Problemi aperti
- **Indirizzo del sito**: `suite.tomru.it` non risponde ancora; il collegamento nel launcher punta a `theatre-suite.vercel.app` (`apps/launcher/src/lib/site.ts`): cambiarlo quando il dominio è attivo.
- **Nessuna prova su Windows reale** di: rilevamento app del launcher, installazione silenziosa `/S`, aggiornamento del launcher, "Torna al launcher" (registro, primo piano, Ctrl+Maiusc+L), Windows "pulito" senza amministratore; estensione Chrome di Diaframma; **Cue** (finestre di sistema, recupero dopo crash, rete vera con due PC).
- **Cue, rimandati** (13): pedale Arduino, telefoni dei camerini, PDF con le note, spegnimento dei proiettori dalla rete (PJLink).
- Bardo: possibile anomalia tra due pagine con battuta vuota (non riprodotta). Diaframma: VLC solo con scorciatoie predefinite; MP3/AAC ~15 ms; linea del pallino sopra "USCITE".
- **Dal controllo trasversale** (11): menu condiviso in `packages/ui`, icone import/export, contrasto dei testi tenui, componenti condivisi per chip / stati vuoti, `closeLabel` tradotto ovunque.
- Da decidere: firma digitale (Windows) e iscrizione Apple (99 $ l'anno: toglierebbe "Apri comunque" e le richieste ripetute dei permessi), licenza (per ora nessuna: tutti i diritti riservati).
- **Loghi ripetuti nel sito** (`apps/site/src/lib/apps.ts`): se un logo cambia in 02, cambiarlo anche lì. **Testi del sito in due lingue**: ogni testo nuovo va scritto in italiano e in inglese (14).

## Quando si passa a 1.0 (lo dice l'utente; in quest'ordine, non prima)
1. Launcher a 0.4.2 o successivo **verificato installato** (i 0.3.x leggono ancora `theatre-suite-releases`).
2. Cancellare il repository `tommi-tr/theatre-suite-releases` (Settings → Danger zone).
3. Cancellare il secret `RELEASES_TOKEN` e **revocare il token personale** (profilo → Settings → Developer settings → Personal access tokens).
4. Numerazione 1.0: decidere quali app salgono; versione in `package.json`, `Cargo.toml`, `tauri.conf.json`, `Cargo.lock`. Il formato dei file diventa la versione 1 pubblica; `HIDDEN = false` nel sito.
5. **Email di contatto** (deciso dall'utente il 30/12: si fa alla release pubblica, prima di `HIDDEN = false`): creare un indirizzo apposta, non quello personale, e metterlo in `apps/site/src/views/Privacy.astro`, in italiano e in inglese, accanto al nome del responsabile dei dati.

## Come provare (lista rapida)
- **Granvelo**: `docs/granvelo/12_granvelo_avanzamento.md`, "Come provare la 0.6.0"; prova del cavo in `10_granvelo.md`. Anteprima del design: https://claude.ai/artifact/SKcCiWaAjvocz6wt9EEmiN
- **Cue**: design https://claude.ai/artifact/TGUypUrghdLRvYDD167BME; test globale: `docs/cue/COME_PROVARE.md`.
- **Launcher 0.5**: una sola schermata con le app; provare Installa, Aggiorna, una versione vecchia dal menu "…", Disinstalla.
- **Giro del 16/11**: in ogni app logo + `Spettacolo / file` è il pulsante "Torna al launcher" (anche Ctrl+Maiusc+L); "Modifiche non salvate" con Annulla · Non salvare · Salva. Dettaglio in 11.
- Launcher: 07. Diaframma e Bardo: 05 e 08.
- **Sito**: anteprima di stile (iniziale) https://claude.ai/artifact/MdpVAvZuwTgzdByFessu2G; il sito vero in locale: `pnpm --filter site build` e `preview`, http://localhost:1426/ (italiano) e `/en/`; online, nell'anteprima di Vercel una volta collegato il progetto.
- **Prove di dicembre (12/12)**: su Windows reale provare "Aggiorna tutto" del launcher con due app da aggiornare, il trascinamento dei GO sul copione in Cue.
- **Diaframma 0.3.3 su Windows (14/12)**: in Prove spostare Spotify, Chrome e il lettore interno su un'altra uscita, dall'elenco Uscita e trascinando il pallino, e controllare che restino lì; chiudere Diaframma e controllare che tornino com'erano.
- **Revisione del 18/12** (dopo i rilasci): reinstallare l'estensione Chrome di Diaframma (0.2.0, nuova porta); provare su Windows l'installazione di un'app dal launcher e, con due PC, l'abbinamento di Cue (anche sbagliando il codice 5 volte); il telefono di Diaframma e di Granvelo (nuovo server interno).
- **Prima di rendere privata la repository**: sito online con `/api/releases.json`, tutti i computer con il launcher 0.5 o successivo (gli altri leggono solo GitHub), feedback spostato sul sito (`FEEDBACK` in `apps/launcher/src/lib/feedback.ts`).
- **Sito e prove online (23/12)**: il progetto su Vercel c'è; archivio Neon collegato; manca il dominio, in `docs/site/14_sito.md`; provare una sessione vera con due telefoni.
- **Sicurezza, lavori aperti** (18/12): codice del telefono in chiaro negli indirizzi (Wi-Fi aperti). Diaframma: id fisso dell'estensione Chrome per controllare l'origine esatta.
- **Giro di dicembre (23/12)**: tutto ciò che c'è da provare su Windows e su Mac, passo per passo, in `docs/suite/13_prove_da_fare.md`. Prima cosa: un video proiettato dal programma installato su Windows.
- **Codespaces di GitHub** (23/12): cancellare i vecchi su `github.com/codespaces` e controllare in Settings → Billing and licensing → Budgets and alerts che il limite sia 0 $ con il blocco attivo. La suite non li usa.
- **Diaframma sul Mac (23/12)**: in Prove far suonare Spotify, cambiarne il volume e poi l'uscita, rispondendo Consenti alla domanda di macOS; provare play, pausa e avanti; staccare le cuffie; chiudere Diaframma e controllare che tutto torni normale. Elenco completo in `docs/diaframma/05_diaframma.md`, "Prove su macOS".
- **Launcher 0.6 (29/12)**: aggiornarlo dal launcher stesso; per ricevere le Beta, Impostazioni → Versioni Beta.
- **Sito**: scegliere il nome della suite e comprare il dominio; poi `SITE_URL` nel sito e nel launcher, record DNS (Aruba) e dominio nel progetto Vercel. Dettaglio in `docs/site/14_sito.md`.
- **Granvelo, più avanti (deciso da Tommaso il 30/12)**: (1) altre novità in una nuova chat; (2) controller senza cavo (Impostazioni → Controller → Senza cavo), vedendo anche dopo quanto si spegne da solo; (3) testa mobile vera: tararla sugli angoli del palco, seguirla con la levetta destra, legarla a un punto, spostare il punto e controllare le memorie; (4) controller Xbox o di un'altra marca; (5) Mac: fermo alla 0.7.0, si riprende quando lo dice Tommaso, dopo le novità del punto 1. Alla prossima versione stabile basta non mettere `mac: later` in `promote.yml` (la costruzione per Mac lì dentro non è mai stata provata), poi provare anche il controller con la finestra del palco in primo piano.
- **Granvelo 0.10.0 e Cue 0.9.0 (31/12)**: memorie dinamiche e sei pagine, **Beta per Windows già nel launcher**, build verdi. Il codice è nel ramo `claude/kind-feynman-6yc7nw`, PR #52 aperta: si unisce solo quando la Beta va bene; i dettagli sono in `docs/granvelo/12_granvelo_avanzamento.md` di quel ramo. Prove di Tommaso, in ordine: (1) uno spettacolo già fatto, da una copia del file, controllando le memorie; (2) fulmini, fuoco e strobo su luci vere; (3) `disco(listen)` con la musica del computer e con il microfono; (4) `strike()` con il controller, con la lettera J e con altri tasti; (5) `follow()` con una testa tarata (Luci → Taratura teste): levetta destra, frecce, mouse sul palco del Banco; (6) "Prova questa luce" con il cavo; (7) lo stesso file in Cue, anche con una traccia che suona. Se c'è da correggere: stesso ramo, versione 0.10.1 / 0.9.1, nuova Beta. Se va bene: unire la PR con un merge commit, `promote.yml` per tutte e due con `mac: later`, poi il sito in una PR a sé (righe in `apps/site/src/data/changes.ts`, via "Arriva con la prossima versione" da `DynamicLights.astro`). Il Mac aspetta.
- **CI (30/12)**: dopo l'unione, aggiungere `--filter @theatre-suite/light-code` ai test JavaScript e `-p sound-listen` a quelli Rust in `granvelo.yml` (un ramo che cambia i workflow non può pubblicare).
- **Ex machina (31/12)**: proposta pronta in `docs/proposte/ex-machina/`, ferma finché Tommaso non dice di attuarla. Prima di pubblicare: verifica dei marchi (anche UE e Italia).
- Demo con Antigone (ramo `claude/demo-classici`): per Granvelo e Cue si unisce dopo le Beta 0.10.0 e 0.9.0 (stessi file), poi si rilasciano Bardo, Video, Granvelo e Cue.
- **Antigone e citazioni (1/1/2027)**: traduzioni di Claude, non di un'edizione pubblicata. Tommaso le rilegge (copione d'esempio di Bardo e di Cue, sopratitoli, citazioni nelle Novità del sito).
- **Estensione Chrome (1/1/2027)**: la guida del sito (`/app/diaframma/estensione-chrome/`) non è mai stata seguita su un computer vero: provarla.
- **Schermate del sito (1/1/2027)**: nelle pagine inglesi di Video, Cue e Granvelo nomi e testi di esempio restano in italiano (servono demo nella lingua scelta). Rifare le schermate dopo le Beta di Granvelo e Cue e a ogni cambio di interfaccia.
- **Demo con Antigone**: al rilascio alzare la versione di Bardo, Video, Granvelo e Cue (non ancora fatto). Bardo e Video si possono pubblicare subito, appena Tommaso dice "pubblica".
- **Launcher 0.7.2 (30/12)**: Beta per Windows nel launcher, in attesa della tua prova; se va bene si dice a Claude di renderla stabile.
- **Pulsante "Guida" (1/1/2027, più avanti)**: nel launcher e in ogni app, un pulsante che apre nel browser la guida di quell'app sul sito. Le guide stanno solo online, niente copia dentro le app (deciso da Tommaso). Anche **F1** apre il sito, e le guide interne di Diaframma e Bardo si tolgono. Si fa quando la guida di quell'app è online.
- **Guida di Diaframma (1/1/2027)**: da scrivere, con idee e indice in `docs/diaframma/GUIDA.md` e regole in `docs/site/16_scrivere_le_guide.md`. Poi Tommaso segue su Windows, con le casse accese, i capitoli che qui non si possono provare. Dopo, le guide delle altre app.
- **"Standby" al posto di "attenzione" in Diaframma (1/1/2027)**: interfaccia, telefono, testi inglesi; nella stessa versione correggere "Add track" nella guida interna ("Aggiungi traccia"). Si fa dopo la guida, che va online subito (deciso da Tommaso). All'uscita di questa versione: togliere dalla guida la nota su "Attenzione" e rifare le schermate dove si legge. Controllare la parola anche nelle altre app.
