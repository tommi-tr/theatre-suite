# Guida di Bardo: idee e indice

Stato: **online** a `/app/bardo/istruzioni/` (1/1/2027, sito 0.17.0), descrive Bardo 0.4.0. Indice approvato da Tommaso. Le regole di scrittura sono in `docs/site/16_scrivere_le_guide.md`.

## Le quattro idee
1. **Tu scrivi il testo, Bardo fa la pagina.** Allineamenti, numeri e salti di pagina si fanno da soli. Quindi non si mettono spazi o righe vuote per sistemare il foglio: se aggiungi una scena a metà, tutto il resto si rinumera.
2. **Bardo sa che cos'è ogni cosa.** Una battuta è di un personaggio, un'anfora segnata è un oggetto. Quindi cambi un nome una volta e cambia ovunque, gli elenchi si aggiornano e ogni attore può avere la copia con le sue battute evidenziate.
3. **L'aspetto si decide una volta per tutto il copione.** Sta in Formatta, separato dal testo. Quindi puoi scrivere subito e scegliere il carattere alla fine, senza ritoccare le battute una per una.
4. **Il copione è uno, le copie sono fotografie.** Il file `.bardo` tiene il testo e le versioni precedenti; PDF e Word contengono solo il testo di quel momento. Quindi le correzioni si fanno in Bardo e poi si crea una copia nuova.

## I capitoli
1. **Che cosa fa Bardo**: Componi, Formatta e Invia in una pagina, con i link.
2. **Le prime battute**: titolo, nome e Tab, Invio, didascalie (idea 1).
3. **Partire da un copione che hai già**: importare da Word o testo, incollare un pezzo, sistemare ciò che non è stato riconosciuto.
4. **Dare il copione agli attori**: PDF, stampa, copia con le battute evidenziate (idea 4).
5. **Salvare e ritrovare il lavoro**: il file `.bardo`, la copia automatica, un altro computer.
6. **Atti, quadri e scene**: aggiungerli, spostarli, scrivere luogo e tempo.
7. **Personaggi e cast**: descrizioni, nome nelle battute, interpreti, cambiare nome ovunque (idea 2).
8. **Segnare oggetti, costumi, luci e suoni**: le categorie e la copia per un reparto.
9. **Elenchi e tabelle che si aggiornano da soli**: indice degli oggetti, chi c'è in ogni scena, sommario.
10. **Cambiare l'aspetto del copione**: modelli, posizione dei nomi, carattere (idea 3).
11. **Rifinire la pagina**: margini, intestazione, fronte-retro, immagini, testo libero, eccezioni a mano.
12. **Rileggere e correggere**: ortografia, trova e sostituisci, note di lavoro, statistiche.
13. **Le versioni del copione**: conservarne una, riprenderla, ristampare solo le pagine cambiate.

In fondo: **Prima di dare il copione alla compagnia** (al posto di "Prima di andare in scena": Bardo non si usa durante lo spettacolo), **Qualcosa non va**, **Tasti e parole**.

## Da sapere
- "Standby" non serve: in Bardo non c'è il GO.
- Nessuna Beta e nessuna PR aperta cambia le schermate di Bardo. La demo con *Antigone* è nel ramo `claude/demo-classici`, non pubblicata: cambia solo i testi di esempio. Nella 0.4.0 l'esempio è ancora *Amleto*, quindi la guida non deve dipendere dall'esempio incluso nell'app.
- Nella versione dimostrativa non si provano: salvataggio e recupero, importazione, PDF diretto e stampa, correttore, caratteri installati.
- Difetti dell'app trovati scrivendo la guida: in `docs/da-fare.md`. Quando si correggono, cambiano anche questi punti: "Incolla" (capitolo 3, Qualcosa non va), Tab nel riepilogo dell'importazione (3), nome del formato "Text" (4), "Segnale tutte" e l'apostrofo (8), numero dopo "Riporta" e pagine cambiate (13), avviso sulla 0.4.0 nella copia per i reparti (8).
- Uso delle versioni (Tommaso, 1/1/2027): due o tre a inizio lavori; le prime le vedono solo autore, regia e revisore, le altre anche gli attori; al più, a fine lavori, una copia per le maestranze.

## Rifare le schermate
`node scripts/guide-shots/shots.mjs bardo` da `apps/site` (un nome o un prefisso in fondo rifà solo quelle, per esempio `bardo versioni-`). Il copione è in `scripts/guide-shots/bardo/show.mjs`, la parte finta del computer in `fake-native.ts`.
Finché la demo con *Antigone* (`claude/demo-classici`) non è in `main`, `aspetto-modelli` e `aspetto-stile` mostrerebbero gli esempi di Shakespeare, e così il menu File: sono state prese in una copia locale di `main` unita a quel ramo. Dopo l'unione il comando dà da solo le stesse immagini.
