# 05 — Diaframma (gestione del sonoro)

## Stato attuale (aggiornare a fine lavoro)
**Diaframma** (`it.theatresuite.diaframma`, porta 1420): motore audio in `crates/audio-engine`; estensione Chrome allegata al rilascio. Stato al 4/12/2026: rilasciata; **prova su Windows ancora da fare** (estensione Chrome compresa). Limiti noti: VLC solo con scorciatoie predefinite; MP3/AAC ~15 ms; linea del pallino sopra "USCITE"; nessun test vitest (solo tipi e test Rust).


Stato: sezione "Stato attuale" qui sotto. Specifica approvata il 4/11/2026, aggiornata alla **versione 0.2.2** (13/11/2026): la 0.2.1 porta righe ridisegnate, marcatori, versioni, conferme e test uscita; la 0.2.2 è la pulizia della retrocompatibilità. Repository `tommi-tr/theatre-suite`, ramo `diaframma-dev`.
Anteprime: https://claude.ai/artifact/K8sSnbRFwLUPSSosVmCh71 (base) · https://claude.ai/artifact/44G3ASkPPxQAkX2LuTdNxf (GO e Attenzione, Launchpad).

## Cos'è
App per il suono in teatro con **tre modalità** (selettore in alto: Spettacolo · Prove · Launchpad). Solo Windows 10/11 per ora. Identificativo `it.theatresuite.diaframma`. Lingua predefinita inglese (c'è l'italiano); tema predefinito scuro (anche chiaro o come Windows). Parole di teatro (Pause, Stop, Fade in, Hide, Pause all…) restano in inglese anche in italiano.
- **Spettacolo**: scaletta di tracce lanciate con GO (barra spaziatrice).
- **Prove**: vede i lettori audio aperti sul computer, li comanda e decide da quale uscita escono.
- **Launchpad**: suoni su tasti scelti dall'utente, su una tastiera disegnata; con "Launchpad attivo" suonano anche in Spettacolo e Prove.

## Diaframma nella suite
La scaletta `.diaframma` è un documento del progetto di spettacolo (vedi 07): il launcher la crea (già in formato 3), la apre, la elenca. Aperta da un progetto mostra titolo dello spettacolo e torna al launcher; da sola funziona come sempre. Ogni cue ha un identificativo stabile per collegamenti futuri. Prove e Launchpad restano interni (i pad globali non fanno parte del progetto). **Da fare**: fascia/sfumatura/barra con nome spettacolo.

## Modalità Spettacolo
**Righe**: numerate (da 0 o 1); nome file; Load, Clear, Duplicate (copia sotto), Delete, Hide/**Show** (riga nascosta: grigia, senza numero, saltata da attenzione e Next; chiave interna "Unhide", in italiano "Show", mentre "Show" del selettore è "Spettacolo"). **Clear e Delete chiedono conferma** se la riga ha un file (si recupera con Annulla); una riga vuota non chiede nulla. Righe vuote con area per trascinare un file; Add track. Vista: molto compatto · chiudi tutto · apri tutto.

**Disposizione della riga** (0.2.1; pensata per far stare più tracce in uno schermo): Entrata · Manuale · forma d'onda · Uscita.
- **Entrata** (colonna stretta): **solo Fade in**, con durata modificabile. Non si aggiungono altre opzioni (deciso il 13/11).
- **Manuale**: Pause/Resume e **Stop** della singola traccia (Stop = fermata immediata di pochi millisecondi, senza click), **Marker**.
- **Forma d'onda**: sopra il tempo del cursore di play; sotto IN a sinistra, OUT a destra e **al centro la durata** della parte che suona. Marcatori come bandierine ambra. Sulla riga non ci sono linee sottili tra le colonne, né tra i gruppi di fader del pannello: l'insieme si legge dalle etichette e dagli spazi.
- **Uscita** in 2×2: Fade out · Crossfade / Next · **Loop** (interruttore separato). Tutto facoltativo (si toglie ricliccando).
- Un clic sulla forma d'onda **non espande più** le impostazioni (solo il pulsante a freccia). Sposta il cursore di play secondo l'impostazione **"Clic sulla forma d'onda di una traccia"**: *Solo in pausa* (predefinito) · *Sempre* · *Mai*; il Lock lo blocca sempre. In EDITING vale la stessa impostazione.
- **"Ignore volume" non c'è più** (resta il Ignora del gruppo Volume nell'editor).
- **Controllo file**: ogni ~2 s e a ogni cambio di attenzione; un file mancante è segnalato subito sulla riga e in un avviso.

**Pannello della traccia**: EQ a 5 bande (60 Hz, 230 Hz, 910 Hz, 4 kHz, 14 kHz; estremi a scaffale), Volume e Pan (−100 L … +100 R, potenza costante), fader allineati, unità sotto i fader. Rotella del mouse su qualsiasi fader al semplice passaggio (Shift = passi fini). I numeri si digitano cliccandoli. Anteprima della forma d'onda: **un clic apre la finestra EDITING** (come il pulsante **Modifica**).

**Finestra EDITING**: quattro gruppi in colonne; "Modifica" rende modificabile solo quel gruppo. Ogni gruppo ha Reset, Ignora (la traccia suona come se non ci fosse, valori conservati) e Mostra/Nascondi, che vale **anche dentro la finestra** (nascondere il gruppo in modifica ne chiude la modifica; "Modifica" lo rimostra): **Attacco e stacco** (IN/OUT) · **Curva volume** (punti con curve smussate, doppio clic toglie; Fade in/out standard) · **Loop cut** · **Pan** (curva nel tempo; con curva attiva il fader Pan è attenuato). Zoom 1×–8×.
- **Marcatori** (tasto **M**, o pulsante Marker nella riga): segnano un punto del file, come i marcatori di Premiere; si salvano nella scaletta (campo `markers`, in secondi). M agisce sulla traccia in primo piano (la stessa della barra in alto) e solo se suona o è in pausa; bloccato dal Lock. In EDITING le bandierine si cliccano per toglierle. Con **"I marcatori attirano"** (Impostazioni → Spettacolo, spento di default) IN, OUT, punti del loop e punti delle curve si agganciano ai marcatori mentre si trascinano (circa 9 px). M è un tasto riservato anche nel Launchpad.

**Barra in alto**: **Stop all** (Esc) e **Pause all** (P; con tutto in pausa diventa "Resume all") · In onda · al centro la transizione (nome, durata, "al GO" o "alla fine · mm:ss") · Attenzione · GO con volume Main. Sotto ~1200 px solo icone. Lock blocca tutto tranne GO, attenzione, Pause all e Stop (si sblocca tenendo premuto o Ctrl+L).

**GO e Attenzione**
- L'attenzione è **sempre una sola** traccia e il GO avvia **sempre** quella. Ci va qualunque traccia toccata (tranne quella in onda e i pulsanti della riga), o con numero + Invio, o ↑ ↓. Dopo il GO passa da sola alla successiva (impostazione, attiva di default). **Senza attenzione il GO non fa nulla** (salvo riprendere dalla pausa).
- Al GO la traccia in onda esce secondo la sua Uscita; se vuota, vale "Al GO, senza uscita" (Fade rapido 1,5 s · Stop · Continua). Le altre tracce ancora in onda seguono la stessa impostazione.
- Alla fine: vuota → si ferma; Fade out → sfuma prima della fine; Crossfade → l'attenzione parte in crossfade; Next → parte esattamente alla fine. Con Loop ripete (Loop cut se ci sono i punti, altrimenti tutta) finché non arriva il GO.
- Se la traccia in onda ha Uscita Crossfade/Next, l'attenzione diventa verde ("PARTE DA SOLA").
- Pause all (P): P, GO o il pulsante riprendono.

**Impostazioni** (categorie a sinistra): Generali (lingua, tema, forma d'onda specchiata/dal basso) · Spettacolo (uscita audio, **Test uscita**, avanzamento automatico, numerazione 0/1, traccia in onda come prima riga, **Clic sulla forma d'onda**, **I marcatori attirano**, **Equalizzatore automatico** — porta la loudness IN→OUT di tutte le tracce alla mediana, comportamento senza uscita, tempi predefiniti) · Prove (Scelta automatica delle uscite) · Launchpad · Connessioni (telefono, estensione Chrome) · Test · Informazioni (versione).
- **Test uscita**: un rintocco morbido (due sinusoidi dolci, picco −18 dBFS, attacco lento) prima a sinistra, poi a destra, poi insieme, sull'uscita scelta per lo Spettacolo. Il file è `src-tauri/sounds/output-check.ogg` (generato da `python3 tools/make_sounds.py output-check`; non compare nella libreria del Launchpad) e suona sul motore dei pad.

**Test di affidabilità** (Impostazioni → Test): scaletta in silenzio (motore senza uscita, tempo accelerato) 1, 3 o 5 volte; finestra con ogni passo, errori in rosso, riepilogo, "Copia il rapporto". Anche come test del codice (`cargo test -p diaframma --lib`, `selftest.rs`).

**File e versioni**: menu **Save**: Save / Save as / **Versions…** / Open / New / Export CSV / Recenti. `.diaframma` = JSON leggibile, versione formato **3**, percorsi relativi e assoluti, ricerca guidata dei file mancanti. Campi v3: `ignoreCut`, `ignoreEnvelope`, `ignoreLoop`, `pan`, `panEnvelope`, `ignorePan`, `cutVisible` e visibilità per gruppo, `markers` (facoltativo, secondi). Salvataggio automatico e recupero dopo crash.
- **Regola (13/11/2026): nessuna retrocompatibilità fino alla pubblicazione della suite** (vedi 00). Dalla 0.2.2 Diaframma legge **solo il formato 3** (`parseDoc` in `state/doc.ts`; l'EQ lato Rust in `audio/model.rs` accetta solo l'array a cinque bande): un file con un'altra versione si rifiuta con un messaggio chiaro ("versione diversa", oppure "più recente, aggiorna Diaframma"). Tolti: migrazione da v1/v2, conversione dei pad della 0.1 (`keys[]`), `ignoreVolume`, valore "pause" di "Al GO, senza uscita". Alla pubblicazione il formato 3 diventa la versione 1 pubblica e da lì le migrazioni tornano obbligatorie.
- Il launcher crea i `.diaframma` vuoti in formato 3 (`crates/theatre-project/src/apps.rs`, con un test): se il numero cambia qui, cambia anche lì.
- **Versioni** (0.2.1): copie leggibili in una cartella accanto alla scaletta (`Spettacolo.diaframma` → `Spettacolo.versions/`). La finestra "Versions" permette di **salvare una versione con una nota** (salva la scaletta e ne tiene una copia), elencare le versioni (data, nota, numero di tracce, versione dell'app), **tornare a una versione** e **eliminarne** una. Tornare indietro conserva prima lo stato attuale come versione automatica e carica quella scelta come modifiche non salvate: il file cambia solo se poi si salva. Le versioni automatiche (`…_auto.diaframma`) si fanno prima del primo salvataggio di ogni sessione su un file esistente e prima di tornare indietro; si tengono le ultime 30. Quelle con nota non si tolgono mai da sole. Nota e tipo stanno nel JSON della copia (`versionNote`, `versionKind`). Comandi Rust `versions_list` e `version_delete` (limitati alle cartelle `*.versions`, con test).

## Modalità Prove
- **Sorgenti**: scheda per ogni sorgente audio attiva (anteprima, ⏮ ⏯ ⏭, ★ preferiti, volume e velocità); nome app discreto, titolo in riproduzione ben visibile; verde in riproduzione, ambra tratteggiata in pausa.
- **Uscite**: solo quelle collegate; nome completo, tipo, misuratore L/R, volume, ruolo SALA (verde) o PREASCOLTO (blu). Il **pallino** sotto la scheda si trascina sull'uscita (eventi del puntatore, anche per Spotify).
- **Scelta automatica delle uscite** (attiva di default): ogni programma resta sull'uscita scelta anche se Windows cambia quella predefinita. Alla chiusura (o dopo un crash) uscite e volumi tornano come prima.
- Volume generale, EQ a 5 bande per il lettore interno (Windows non permette di equalizzare altri programmi senza driver), **Preferiti** (titolo, artista, sorgente, ora, minuto, link/file; esporta CSV, copia; **"Invia al telefono" tolto il 13/11**: non serviva), Pause all, Open audio file.

| Lettore | Comandi | Volume e uscita | Velocità |
|---|---|---|---|
| Lettore interno | sì | sì | sì |
| Spotify (app), Lettore multimediale Win 11 | sì | sì | no |
| Schede Chrome con estensione Diaframma | sì, per scheda | sì, per scheda | sì |
| Browser senza estensione | solo ultima scheda | tutto il browser | no |
| VLC 3 | sì (Spazio/N/P) | sì | no |
| Windows Media Player classico | quasi sempre | sì | no |
| Altri programmi | no | sì | no |

Tecnica: controlli multimediali Windows (GSMTC), volume per programma WASAPI (ISimpleAudioVolume), uscite IAudioEndpointVolume, uscita per programma con IAudioPolicyConfig (non documentata, come EarTrumpet, con registro delle modifiche), WMP con WM_APPCOMMAND. **Estensione Chrome** facoltativa (Manifest V3, parla solo con Diaframma sullo stesso computer); senza, il browser conta come un solo lettore.

## Modalità Launchpad
- Interruttore **Launchpad attivo** (puntino ● nel selettore se acceso).
- **Libreria suoni** (14 standard sintetizzati + suoni dell'utente) in chip trascinabili con ▶ di prova.
- **Tastiera disegnata**: file F, numeri, lettere, Spazio (= GO, non assegnabile), tasti riservati tratteggiati (Esc, P, **M**), tastierino. Due livelli per tasto: parte bassa = tasto, fascia alta indaco = Ctrl + tasto. Trascinare un suono su un tasto lo assegna; tra tasti lo sposta; fuori lo toglie. Clic → finestra del pad (nome, file, tasto con cattura, modo **finché premuto** · **fino alla fine** · **ripremi per fermare**, loop, volume).
- I tasti Ctrl dei pad funzionano solo con Launchpad attivo/in modalità Launchpad (niente conflitti con Ctrl+S, Ctrl+L). Motore audio proprio, sull'uscita dello Spettacolo, sopra a tutto; Stop all li ferma. Pad salvati nelle impostazioni (globali), un solo tasto per pad (campo `key` + `ctrl`).

## Telefono
Pagina web servita da Diaframma sul Wi-Fi locale (QR con codice di accesso; spenta finché non attivata; firewall alla prima volta; porta 47812). Lingua automatica (it/en).
- **Spettacolo**: traccia in onda; Pause e Stop grandi affiancati; volume Main a tutta larghezza; una sola attenzione (verde "STARTS BY ITSELF"); GO verde grande. Rispetta il Lock.
- **Prove**: Pause all, volume Main, sorgenti, volume delle uscite, preferiti. L'elenco delle sorgenti è quello unito calcolato dal computer e spinto al telefono; i comandi passano dagli stessi gestori del computer.

## Schermi e icona
Minimo 1280×720 effettivi, progettata su 1366×768 (usabile a 1100 px). La riga è stata controllata a 1280 px (colonne 36 · 122 · 160 · forma d'onda · 266). Icona definitiva: due forme d'onda a barre su tessera chiara, indaco sopra e inchiostro sotto (geometria in `02_design.md`).

## Tecnologia
Tauri 2 + React + TypeScript (vedi 01); monorepo con `packages/ui` e `packages/core`. Motore audio nativo in Rust (cpal + symphonia), separato dall'interfaccia: se l'interfaccia si blocca l'audio continua; tre motori (Spettacolo, lettore interno, Launchpad). Server telefono con tiny_http. Installer Windows per utente da GitHub Actions.

## Decisioni
- 2026-11-04 · Solo Windows; dopo il GO l'attenzione passa alla successiva (attivo di default); estensione solo per Chrome e facoltativa; palette "Grafite"; repository privato `tommi-tr/theatre-suite`; tocco = attenzione; EQ 60/230/910/4k/14k Hz; Prove fissa l'uscita di ogni programma e ripristina alla chiusura; Launchpad con 14 suoni sintetizzati e motore separato.
- 2026-11-09 · Diaframma si integra col launcher dopo la prima versione; resta usabile da sola.
- 2026-11-09 · **0.2.0**: attenzione unica e GO sempre sull'attenzione; Entrata/Uscita facoltative, Loop separato, nessun tasto dedicato per sfumare (sostituisce il GO "a passi"); formato scaletta 3; Launchpad come modalità a due livelli con "Launchpad attivo"; uscite non collegate nascoste in Prove; telefono con elenco sorgenti unito dal computer; la versione cambia a ogni consegna.
- 2026-11-13 · **0.2.1**: l'Entrata resta solo Fade in (nessuna opzione in più); riga con Manuale (Pause, Stop, Marker), Uscita 2×2, tempo del cursore sopra e durata sotto la forma d'onda, niente linee sottili; il clic sulla forma d'onda della riga non espande ma sposta il cursore (impostazione, predefinito "solo in pausa"); il clic sulla forma d'onda del pannello apre EDITING; Nascondi vale anche nella finestra; "Ignore volume" tolto; marcatori (M) con magnetismo facoltativo; Stop per traccia e "Pause all"; conferma prima di Clear/Delete; versioni dal menu Save (copie in `*.versions`); Test uscita nelle Impostazioni; "Invia al telefono" tolto dai preferiti di Prove. Nuove icone condivise `flag` e `history`.
- 2026-11-13 · **0.2.2**: nessuna retrocompatibilità dei file fino alla pubblicazione (nessuno ha file vecchi): Diaframma legge solo il formato 3 e rifiuta gli altri con messaggio chiaro; tolte migrazione v1/v2, conversione pad 0.1, `ignoreVolume` e "pause" di Al GO; il launcher crea `.diaframma` vuoti in formato 3.
