# Guida di Video: idee e indice

**Online dall'1/1/2027** a `/app/video/istruzioni/` (sito 0.18.0), idee e indice approvati da Tommaso. Le regole di scrittura sono in `docs/site/16_scrivere_le_guide.md`, il modello è la guida di Diaframma.

## Le quattro idee
1. **Il GO fa una cosa sola**: porta in scena il passo in standby. Cliccare un passo nell'elenco di Show lo mette solo in standby. Quindi puoi cercare e cambiare il prossimo passo senza che il pubblico se ne accorga.
2. **Il pubblico vede gli schermi, tu vedi Video.** L'immagine non va mai sul monitor dove c'è la finestra di Video, e il proiettore resta nero fino al primo GO. Quindi puoi aprire gli schermi con il pubblico già in sala.
3. **Tre livelli, uno sull'altro**: Sfondo, Sopra, Testo. Un nuovo sfondo toglie ciò che ha sopra; un testo o un'immagine sopra lasciano lo sfondo dov'è. Quindi i sopratitoli scorrono mentre il video continua, e spariscono da soli quando cambia la scena.
4. **Le immagini stanno dentro il file, i video accanto.** Quindi, se cambi computer, porti tutta la cartella e non solo il file.

## I capitoli
Ridotti da 16 a 10 su richiesta di Tommaso (1/1/2027).

1. **Che cosa fa Video**: una schermata e, in poche righe con i link, tutto ciò che si può proiettare.
2. **Le prime proiezioni**: aggiungere immagini e un video, dare il GO, tornare indietro (idea 1). Si fa senza proiettore.
3. **Collegare il proiettore**: "Estendi" in Windows, aprire lo schermo, griglia di prova (idea 2).
4. **Preparare la sequenza dei passi**: ordine, gruppi, note, transizioni, passi che vanno avanti da soli, immagini per l'intervallo.
5. **Salvare, cambiare computer, tornare indietro**: la cartella dei video e le versioni salvate (idea 4).
6. **La sera dello spettacolo**: Controlla tutto, tappo, nero, pausa, blocco, telecomando per presentazioni. Un paragrafo su Cue, con il link alla sua guida.
7. **Usare un PowerPoint o un PDF**: diapositive, aggiornarle, PowerPoint dal vivo con le animazioni.
8. **Sopratitoli, titoli e timer**: incollare le battute, toglierle al momento giusto, cambiare lo stile.
9. **Regolare immagini e video**: posizione, bordi, colori, inizio e fine, volume, un'immagine sopra un'altra (idea 3), telecamera e sfondi colorati.
10. **Adattare la proiezione alla scena**: angoli, maschere, proiezione da dietro, più schermi, monitor di scena.

In fondo: **Prima di andare in scena**, **Qualcosa non va**, **Tasti e parole**.

I primi sei bastano per andare in scena.

## Risposte di Tommaso
- Su Windows non è ancora stato provato niente (proiettore, video, PowerPoint): quei passi si scrivono in base al codice e vanno tra le sue prove.
- Cue: un paragrafo nel capitolo 6, con il link alla sua guida.

- L'immagine non va mai sul monitor di Video per non perdere di vista i comandi: se la proiezione coprisse lo schermo, non si vedrebbe più che cosa viene dopo.

## Schermate
- Testi: `apps/site/src/pages/app/video/istruzioni/`, indice in `src/guide/video.ts`, schermate in `public/guide/video/`.
- Per rifarle, da `apps/site`: `node scripts/guide-shots/video/retake.mjs` (tutte) oppure con l'inizio dei nomi (`… retake.mjs sera- passi-note`). Le prende dal ramo `claude/demo-classici`, che ha gli esempi di *Antigone*, senza toccare il ramo in uso. Quando quella demo è in `main` si usa `node scripts/guide-shots/shots.mjs video`.

## Da sapere
- Nessuna Beta di Video e nessuna PR aperta ne cambia le schermate (controllato il 1/1/2027).
- La base comune delle guide è in `main` (sito 0.15.2).
- La demo con *Antigone* è nel ramo `claude/demo-classici`: le schermate si prendono da lì, con `git worktree`. Rispetto a `main` cambiano solo gli esempi, non l'interfaccia.
- L'app dice già "standby": nessuna nota da aggiungere. In Show, "IN SCENA" è ciò che si vede ora.
- Modificare un passo **mentre è in scena** si vede subito sul proiettore: va detto nei capitoli 2 e 6.
- Nella demo non si provano: proiettore, PowerPoint, copia dei video, versioni, telecamera vera. Si scrivono in base al codice e vanno tra le prove di Tommaso.
- Quando si correggono i difetti in `docs/da-fare.md` (1/1/2027): togliere dal capitolo 6 gli avvisi sul GO in pausa e su Indietro, e dal capitolo 9 il modo di togliere solo l'immagine sopra, se cambia.
