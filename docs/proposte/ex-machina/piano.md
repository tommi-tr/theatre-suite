# Ex machina: piano di attuazione

Scritto il 31 dicembre 2026 sul codice di `main` al commit `80f49b1` (studio del codice fatto su `4992aff`; dopo sono cambiati solo documenti). Allora era aperta la PR #52 (Granvelo 0.10.0, Cue 0.9.0): va chiusa o unita prima di cominciare. **È una proposta: si applica solo quando Tommaso lo chiede.** Se il codice è cambiato, vale il codice: segnala le differenze prima di procedere.

Nomi, descrizioni, estensioni, colori e regole delle icone: `identita.md`. Icone definitive: cartella `icone/`. Anteprime: `anteprime/`.

## 1. Tabella di corrispondenza

| id (resta) | Nome di oggi | Nome nuovo | Estensione di oggi | Estensione nuova |
|---|---|---|---|---|
| launcher | Theatre Suite | **Ex machina** | nessuna | nessuna |
| bardo | Bardo | **Textus** | `.bardo` | `.extex` |
| diaframma | Diaframma | **Sonus** | `.diaframma` | `.exson` |
| granvelo | Granvelo | **Lux** | `.granvelo` | `.exlux` |
| video | Video | **Imago** | `.tvideo` | `.exima` |
| cue | Cue | **Actus** | `.tcue` | `.exact` |

Nome corto e lungo (`identita.md`): `productName`, cioè sistema operativo e icone, usa il **corto** (Lux); sito, schede del launcher, schermata di avvio e «Informazioni» mostrano il **lungo** (Lux ex machina). In `apps.rs` il nome da mostrare va quindi tenuto distinto da quello usato per riconoscere l'installazione.

Suite e launcher: **Ex machina**. Ordine ovunque: Textus, Sonus, Lux, Imago, Actus (launcher, sito, tabelle, icone). Cantinella resta fuori.

## 2. Cosa NON cambia
- Cartelle `apps/<id>`, nomi dei pacchetti, crate, workflow.
- Identificatori `it.theatresuite.<id>` (sono le cartelle di impostazioni e file recenti).
- Tag dei rilasci `<id>-v<versione>` e `id` in `crates/launcher-core/src/apps.rs`.
- Identificatori di formato dentro i file (`"format": "bardo"`, `"theatre.cue"`, `app: "granvelo"`) e il percorso WebSocket `/diaframma`.
- Nome della repository e del progetto Vercel. Il dominio del sito si decide a parte.

## 3. Nomi nel programma
- `apps/*/src-tauri/tauri.conf.json`: `productName`, titolo delle finestre, `publisher` (**Ex machina**), copyright, descrizioni, `fileAssociations` (vedi 5).
- `crates/launcher-core/src/apps.rs`: `name` ed `extension`; `LAUNCHER_NAME = "Ex machina"`; per ogni voce aggiungere i **nomi e le estensioni di prima** (vedi 4). Ordine delle righe: quello del punto 1.
- `apps/launcher/src/lib/apps.ts` (nomi, descrizioni, loghi; un test confronta le due liste), `appName`, `screens/Apps.tsx`, `components/AppLogos.tsx`, `i18n/it.ts`, `lib/feedback.ts`, `App.tsx`, le finestre Impostazioni e Installa.
- `crates/suite-link/src/lib.rs`: `LAUNCHER_PRODUCT = "Ex machina"`, `LAUNCHER_EXE = "Ex machina.exe"`, con ripiego su quelli vecchi; aggiornare i test.
- `packages/ui/src/launcherLink.ts`: tooltip «Torna a Ex machina · {show}».
- Cercare in tutta la repository `Theatre Suite`, `Bardo`, `Diaframma`, `Granvelo`, `Video`, `Cue` nei **testi visibili** (i18n, messaggi Rust, errori macOS, finestre Impostazioni, schermate iniziali, `SourceLogo.tsx`, `manifest.json` dell'estensione Chrome, stili «Bardo · …» in Word e LibreOffice). «Video» e «Cue» sono anche parole comuni: controllare una per una, non sostituire in blocco.
- Nel launcher: barra del titolo «Ex machina»; intestazione «Ex machina» con sotto «Suite di software per il teatro amatoriale»; scheda del launcher «Ex machina» con la sua descrizione nuova; piè di pagina «© 2026 Ex machina».
- Titolo della barra nelle app: resta com'è (solo logo + file).

## 4. Passaggio dalle installazioni di oggi (la parte delicata)
Windows registra un programma con il suo `productName`: cambiando nome, il nuovo si installa **accanto** al vecchio.

**App** (`platform/windows.rs`, `platform/macos.rs`):
- cercare prima il nome nuovo, poi quello vecchio; se c'è solo il vecchio, mostrare l'app come installata e da aggiornare;
- aggiornando: scaricare e controllare il pacchetto, chiudere l'app vecchia, disinstallarla (`uninstall.exe /S`, **senza** `/DELETEAPPDATA`), poi installare la nuova. In quest'ordine le associazioni dei file non si pestano;
- il controllo «app aperta» deve guardare anche il vecchio eseguibile;
- **nomi corti e generici** (Lux, Sonus, Imago, Actus, Textus): accettare un'installazione col nome nuovo solo se `Publisher` è «Ex machina», per non scambiarla con un programma di altri.

**Launcher** (si aggiorna da solo con `/P /UPDATE /R`):
- il nuovo installer va in `%LOCALAPPDATA%\Ex machina`; con `/UPDATE` Tauri **non ricrea i collegamenti**;
- in `installer-hooks.nsh`: se esiste «Theatre Suite», disinstallarlo in silenzio (senza dati) e creare i collegamenti di Ex machina nel menu Start (e sul desktop se c'era);
- da verificare sul template NSIS della versione di Tauri in uso, e da provare **come Beta su un Windows vero**, partendo dal launcher di oggi.

**Mac**: `update_launcher` (in `macos.rs`) si aspetta nel pacchetto `Theatre Suite.app`, quindi il launcher di oggi **non riesce** a diventare «Ex machina.app» da solo (dice che il file è danneggiato). Scelta consigliata: scaricare Ex machina a mano una volta e cestinare il vecchio; scriverlo nelle note del rilascio. Alternativa, solo se c'è già chi lo usa: un launcher-ponte, ancora chiamato Theatre Suite, che accetta entrambi i nomi.

## 5. Estensioni dei file
Regola proposta: ogni app **apre** l'estensione vecchia e la nuova, **salva** con la nuova. Per Textus è obbligatorio (compatibilità di Bardo, decisione del 3/12); per le altre costa poco e non fa perdere i file di prova né i collegamenti dentro un file di Actus. Un file vecchio riaperto e salvato resta dov'è con il suo nome: non rinominare di nascosto i file dell'utente.

- Associazioni: `tauri.conf.json` di ogni app (estensione e `mimeType`), poi `node tools/mac/config.mjs`.
- Textus: `lib/files.ts`, la regex in `App.tsx`, `send/SendPhase.tsx`, testi delle finestre, `images.ts` se filtra per estensione.
- Sonus: `lib/files.ts` (compresi i nomi delle versioni `_auto-N.diaframma`), `src-tauri/src/storage.rs`.
- Lux: `lib/files.ts` (`EXT`, filtro, copie automatiche, nome proposto), `src-tauri/src/storage.rs`.
- Imago: `crates/projection/src/tvideo.rs` (`EXT`), `apps/video/src-tauri/src/lib.rs` e `storage.rs`, `lib/files.ts`, `lib/memFs.ts`.
- Actus: `src-tauri/src/tcue.rs` (`EXT`), `lib/files.ts`, `model/sources.ts` (estensione → app), `prepare/sourcesFlow.ts`, `lib/sources.ts`, `model/writeback.ts`.
- Comuni: `crates/suite-shell`, `crates/launcher-core/src/recent.rs`.
- Sito: `prove/tab-scenes.tsx` (`accept`) e i testi che citano `.bardo`.

## 6. Icone e loghi
- Master in `packages/ui` (es. `src/brand/<nome>.svg` e `<nome>-piccola.svg`), copiati da `icone/`. Non ridisegnarli: si usano così come sono.
- `-piccola` fino a 32 px, la normale sopra.
- `apps/*/tools/make_icons.mjs`: generare PNG, ICO e ICNS dai master (resvg li rende correttamente, provato). Diaframma non ha lo script: crearlo.
- `AppLogo` oggi disegna percorsi a un colore: per i nuovi loghi serve un componente che mostri l'SVG intero. Se lo stesso SVG compare più volte nella pagina, rendere unici gli `id` delle sfumature (o usarlo come immagine).
- Tessera scura anche nei temi chiari, come l'icona sul desktop.
- Aggiornare anche: icone dell'estensione Chrome, `favicon.svg` e `og.png` del sito, immagini degli installer se presenti.
- Colori delle app (`tokens.css`, `app.css`): **invariati**.

## 7. Sito
- Stesse descrizioni del launcher (testo in `identita.md`), in italiano e inglese, compresa quella del launcher stesso.
- Il launcher sul sito si chiama «Ex machina». La parola «Atrium» non deve comparire da nessuna parte.
- Presentazione in home: «Suite di software per il teatro amatoriale. I programmi sono gratuiti, per Windows e Mac, e funzionano anche senza internet.»
- `lib/apps.ts`: nomi, ordine, `slug` nuovi (`textus`/`sonus`/`lux`/`imago`/`actus`; quello del launcher resta `launcher`), `tag` invariati, loghi.
- `vercel.json`: rimandi permanenti da `/app/<vecchio>/…` a `/app/<nuovo>/…`, anche sotto `/en/`, comprese `memorie-dinamiche/` e `.txt` (aggiornare `LIGHTS_PATH` e `LIGHTS_TEXT_PATH` in `config.ts`).
- `SITE_NAME = "Ex machina"`, `i18n.ts`, guide, domande, ricerca, riga in `data/changes.ts`.
- `SITE_URL`, `HIDDEN` e `DOWNLOADS_ENABLED`: non toccarli.
- «Organizza le prove» tiene il suo nome. Il nome «Agenda» e la sua icona servono solo alla futura web app installabile: **non fanno parte di questa attuazione** (vedi `identita.md`).

## 8. Ordine di lavoro
1. Il sito per primo, in un ramo e una PR a sé (regola di `CLAUDE.md`): resta nascosto e senza download.
2. Poi un ramo unico per nomi, estensioni e icone di launcher, app e crate. Se le schermate vengono diverse dalle anteprime, mostrarle a Tommaso prima di unire.
3. Aumentare la versione minore di ogni app (`package.json`, `Cargo.toml`, `tauri.conf.json`, `Cargo.lock`); in `.github/workflows/*.yml` aggiornare `product:` (deve essere uguale a `productName`, lo spazio nel nome va provato nei passi che usano il nome del file); controllare `app.yml`, `promote.yml`, `tools/mac/pack.sh`.
4. Test (`pnpm`, `cargo`), poi **Beta**: prima il launcher, poi le app, nello stesso giro (finché le app sono vecchie, il loro «Torna al launcher» non trova quello nuovo).
5. Prove di Tommaso (punto 9), poi versioni stabili e Mac.

## 9. Prove da far fare a Tommaso (su Windows, partendo dalle versioni di oggi)
1. Aggiornare il launcher: si riapre come **Ex machina**, è nel menu Start, «Theatre Suite» non c'è più.
2. Aggiornare un'app: compare col nome e l'icona nuovi, la vecchia non c'è più, impostazioni e file recenti ci sono ancora.
3. Aprire con doppio clic un file vecchio e uno nuovo.
4. In Actus, aprire uno spettacolo fatto oggi: trova copione, musiche, luci e video.
5. Da un'app, «Torna al launcher».
6. Guardare le icone su desktop, barra delle applicazioni e menu Start.

## 10. Documenti della repository (a lavoro fatto)

`docs/decisions.md`, con la data di quel giorno:

```
- AAAA-MM-GG · Suite · La Theatre Suite diventa «Ex machina», come il launcher; le app diventano Textus (Bardo), Sonus (Diaframma), Lux (Granvelo), Imago (Video), Actus (Cue). Ordine sempre Textus, Sonus, Lux, Imago, Actus. Cambiano solo nomi visibili: restano id, cartelle, tag dei rilasci, identificatori e formati interni.
- AAAA-MM-GG · Tutte · Estensioni nuove .extex, .exson, .exlux, .exima, .exact; le app aprono anche le vecchie e salvano con le nuove.
- AAAA-MM-GG · Suite (icone) · Icone su tessera scura #0E0F12 con sfumature leggere, senza parole; logo di suite e launcher: cinque tiri, uno per app, che convergono in un cerchio bianco.
```

`docs/suite/02_design.md`, sezione «Icone delle app», al posto di «Tessera chiara…» (e correggere anche la riga «Icone delle app con sfondo chiaro», la tabella delle app, la barra del titolo del launcher e la voce sulla sua icona):

```
Tessera scura (#0E0F12, angoli arrotondati, bordo #383C46) in entrambi i temi; dentro, un pezzo vero dell'app nel suo colore, con sfumature leggerissime (più chiaro in alto a sinistra), senza bagliori né parole. Il disegno occupa circa il 62–66% (68% nelle versioni piccole, fino a 32 px). Master SVG in packages/ui; PNG, ICO e ICNS si generano da lì.
Textus: pagina con righe. Sonus: forma d'onda con testina. Lux: tre fader. Imago: fascio del proiettore. Actus: quattro cavi verso il pulsante del GO. Ex machina (suite e launcher): cinque tiri nei colori delle app che convergono in un cerchio bianco, con le funi dietro.
```

Aggiornare anche `docs/00_indice_e_stato.md`, le specifiche delle app, `CLAUDE.md` e `docs/suite/istruzioni-progetto-claude-ai.md` (nomi). In `docs/da-fare.md`: verifica dei marchi, scelta del dominio.

## 11. Aperto, da decidere o controllare prima di pubblicare
- **Marchi**: «EX MACHINA» risulta registrato negli USA in classe 9 (software) da Ex Machina Soundworks; gli altri nomi non sono stati verificati. Serve un controllo serio, anche per UE e Italia.
- **Estensioni**: solo una ricerca rapida, nessun programma diffuso trovato.
- **Dominio** del sito: il launcher mostra ancora quello attuale.
