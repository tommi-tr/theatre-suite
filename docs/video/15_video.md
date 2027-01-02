# 15 — Video (tutto ciò che si proietta)

## Stato attuale (aggiornare a fine lavoro)
**0.2.1** (2/1/2027, Beta per Windows): licenze, Liberation Sans 2.1.5, esempi dal teatro greco. Da provare: un PDF in Arial o Helvetica.

**Video** (`it.theatresuite.video`, file `.tvideo`, porta 1427), **0.2.0** (23/12/2026): prima versione completa.
- **Provato**: test automatici; interfaccia nel browser (`/?demo`); programma vero su Linux con due monitor simulati (la finestra va sul secondo, a tutto schermo; staccandolo compare l'avviso, riattaccandolo l'immagine torna; la tastiera resta a Video anche cliccando sul proiettore); diapositive con LibreOffice. A ogni build la CI controlla su Windows e su Mac che un MP4 (H.264 + AAC, anche lungo) parta e si sposti (`crates/projection/examples/video_probe.rs`).
- Un video che il computer non riproduce si vede subito: fascia rossa e riga segnata, già quando il passo è in standby.
- **Da provare su Windows**: proiettore vero, video dentro il programma installato, diapositive e PowerPoint dal vivo con PowerPoint, telecamera, staccare e riattaccare il proiettore, computer lenti.
- **Da provare su Mac**: tutto (il codice si compila; niente PowerPoint dal vivo).
- **Guida per chi usa l'app**: sul sito, `/app/video/istruzioni/` (1/1/2027). Idee, indice e schermate: `docs/video/GUIDA.md`. Se cambia l'interfaccia si aggiornano testi e schermate.
- Cue legge i `.tvideo` dalla 0.8.0 (Prepara → File collegati).

## Cos'è
Prepara e proietta immagini, video, diapositive, titoli, sopratitoli, telecamera e timer, nell'ordine della serata. Da solo va bene per le prove e per gli spettacoli senza Cue; con Cue, la sera si apre solo Cue, che legge il file.

## Come provare
1. Apri Video, scrivi il titolo, **Crea lo spettacolo**.
2. Trascina nell'elenco a sinistra immagini, video, un PowerPoint (o un PDF). Al primo video chiede di salvare: i video stanno in una cartella accanto al file.
3. **Testi**: incolla le battute; ogni riga diventa un sopratitolo.
4. Collega il proiettore e in Windows scegli **Estendi** (tasto Windows + P).
5. Passa a **Show**: lo schermo si apre da solo, nero. **Spazio** = GO, **Backspace** = indietro, **P** pausa, **T** tappo, **B** nero.
6. Pillola in alto **Schermi**: griglia di prova, angoli da trascinare finché l'immagine combacia, maschere.
7. **Controlla tutto** (in basso a destra) prima della serata: file mancanti, video che il computer non riproduce, proiettore scollegato.

## Come funziona
**Passi e gruppi.** L'elenco è fatto di passi; il GO passa da uno all'altro. Un gruppo tiene insieme passi (un PowerPoint, dei sopratitoli) e può andare avanti da solo ogni N secondi, anche in continuo. Ogni passo può far arrivare da solo il successivo, dopo N secondi o alla fine del video.

**Livelli**: Sfondo, Sopra, Testo. Un passo di sfondo toglie ciò che ha sopra, salvo "Lascia ciò che è sopra".

**Tipi**: immagine; video (inizio e fine, volume, velocità, fade; alla fine resta ferma, nero o da capo); colore o sfumatura; testo con stili condivisi; timer, cronometro, orologio; telecamera (webcam o chiavetta HDMI, senza suono); nero; PowerPoint dal vivo.

**Aspetto**: intera, riempi, allarga; posizione, grandezza, rotazione, specchio, bordi, opacità; colori del passo o di tutto lo spettacolo. Transizioni: taglio, dissolvenza, attraverso il nero, tendina, scorrimento, a cerchio.

**Schermi**: uno di norma, se ne aggiungono altri; un passo può andare solo su alcuni. Per ognuno: monitor, retroproiezione, rotazione, angoli, maschere, bordi sfumati, luminosità. Il **monitor di scena** mostra cosa c'è, note, cosa viene dopo, tempo e orologio. L'immagine non va mai sul monitor di Video; se un proiettore si stacca, torna da sola quando si ricollega.

**PowerPoint e PDF.** Il file diventa un gruppo di diapositive con titoli e note; le nascoste entrano saltate, i tempi automatici si mantengono. Con PowerPoint (Windows) le disegna PowerPoint; altrimenti LibreOffice, se c'è; altrimenti Video spiega come esportare il PDF. Se la presentazione cambia compare **Aggiorna diapositive**, che tiene ciò che si è regolato. **PowerPoint dal vivo** mostra le animazioni: ogni GO è un clic, dopo l'ultima diapositiva si prosegue. Le macro non partono mai.

**File**: `FORMAT.md`. Salvataggio atomico, versioni, recupero dopo un arresto (si riparte dallo stesso passo; agli schermi non va nulla da solo).

## Limiti
- I formati video dipendono dal sistema: sicuro l'MP4 con H.264. HEVC, ProRes, MKV: "Controlla tutto" spiega cosa fare.
- L'audio dei video esce dall'uscita predefinita del computer, da uno schermo solo per non raddoppiare.
- Le diapositive sono ferme; per le animazioni serve PowerPoint dal vivo (solo Windows).
- Niente mappatura su superfici curve né unione di due proiettori in un'immagine sola.

## Dove sta il codice
`packages/projection` (modello, riproduzione, disegno degli schermi), `crates/projection` (finestre, file, protocollo dei media, PowerPoint: plugin Tauri), `apps/video` (l'app). Comandi: `pnpm video:dev`, `pnpm video:test`, `cargo test -p projection -p video`.
