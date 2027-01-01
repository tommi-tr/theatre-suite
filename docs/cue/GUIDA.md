# Guida di Cue: idee e indice

Stato: **online dal 1/1/2027**, a `/app/cue/istruzioni/`, in italiano. Indice approvato da Tommaso lo stesso giorno: "Fermare e rimediare" più in fondo perché non è essenziale. Le regole di scrittura sono in `docs/site/16_scrivere_le_guide.md`.

## Le quattro idee
1. **I GO stanno sul copione.** Ogni GO è legato a un punto del testo, non a un orario o a un numero. Quindi segui le battute e vedi arrivare il GO; se il copione cambia, i GO si ricollocano cercando il loro testo.
2. **Il GO avvia ciò che è in standby**, anche se sullo schermo stai guardando un'altra pagina. Un GO solo può far partire insieme luci, audio e video. Quindi, se un attore salta una scena, cambi lo standby e il gesto resta lo stesso.
3. **Cue usa i file delle altre app, non li contiene.** Le luci arrivano da Granvelo, i suoni da Diaframma, le proiezioni da Video. Quindi si preparano là, la sera si apre solo Cue, e se cambi computer porti tutta la cartella. Ciò che ritocchi in Cue resta in Cue finché non scegli di scriverlo nei file.
4. **Comanda un computer solo, il primario.** Luci, casse e proiettore sono collegati a lui. Il secondario è una seconda tastiera con un secondo schermo. Quindi, se il secondario si scollega, lo spettacolo continua; se si spegne il primario, dal secondario non si può continuare.

## I capitoli
1. **Che cosa fa Cue**: Prepara, Controlli e Show; che cosa si prepara nelle altre app e in che ordine (il percorso intero, dal copione alla serata: decisione del 30/12/2026).
2. **Il primo GO**: nuovo spettacolo, copione, file collegati, una luce trascinata su una battuta, Spazio (idee 1 e 2).
3. **Mettere i GO sul copione**: unire luci, audio e video, spostare, fermare un suono, far partire un GO da solo.
4. **Condurre lo spettacolo**: leggere lo schermo, cambiare lo standby, tornare indietro, bloccare i clic.
5. **Collegare casse, luci e proiettore**: scegliere le uscite, provarle, prova a secco.
6. **Salvare e cambiare computer**: una cartella sola, file collegati, "Trova…" (idea 3).
7. **Condurre in due**: primario e secondario, chi dà il GO, prenotare, chat, che cosa succede se il cavo si stacca (idea 4).
8. **Leggere e annotare il copione**: note, zoom, sbirciata, carta scura, scorrimento automatico.
9. **Quando il copione cambia**: sostituire il PDF, usare un copione di Bardo, GO dal copione.
10. **Dare il GO con un controller**: controller PlayStation, cambiare i tasti, pedale (F13).
11. **Fermare e rimediare**: Pausa, Stop audio, Blackout, Fade to black, Tappo, Piazzato, Emergenza.
12. **Ritoccare tempi e volumi**: modifiche della serata, Fine spettacolo, Scrivi nei file di Diaframma e Granvelo.
13. **Il registro della serata**: GO, intervallo, rapporto da esportare o stampare.
14. **Tornare indietro: le versioni salvate**: versioni e recupero dopo una chiusura improvvisa.

In fondo: **Prima di andare in scena**, **Qualcosa non va**, **Tasti e parole**. Con i primi sei capitoli si va in scena; Pausa, Stop audio ed Emergenza sono anticipati in un riquadro nei capitoli 2 e 4.

## Le schermate
Da `apps/site`: `node scripts/guide-shots/cue/retake.mjs` le rifà tutte, con un prefisso solo alcune (`retake.mjs show- versioni`). Prende la demo *Antigone* dal ramo `claude/demo-classici` in una copia temporanea, perché quella di `main` mostra ancora *La locandiera*. Quando quel ramo sarà in `main` basterà `node scripts/guide-shots/shots.mjs cue`. I passi sono in `scripts/guide-shots/cue/steps.mjs`.

## Da sapere
- **Versione**: la guida descrive Cue 0.8.0. La Beta 0.9.0 (PR #52) non cambia schermate: aggiunge solo le memorie dinamiche di Granvelo, che al GO si muovono da sole. Si aggiunge un paragrafo quando diventa stabile.
- **"Standby"**: Cue usa già la parola. Sul pulsante del GO è abbreviata in **STBY**: nota breve alla prima comparsa.
- **Pausa e GO**: in pausa il GO deve soltanto riprendere, come in Diaframma (deciso da Tommaso l'1/1/2027). L'app 0.8.0 riprende e dà anche il GO in standby: la guida lo avvisa in "Fermare e rimediare" e dice di riprendere con P. Quando l'app cambia si toglie quell'avviso.
- **Primario e secondario**: il primario sta in regia, il secondario dietro le quinte. Si conduce in due; se il collegamento cade resta la regia (confermato da Tommaso).
- **Da provare su Windows** (qui le uscite sono simulate): suono, luci, proiettore, due computer, controller, scrittura nei file, recupero dopo una chiusura improvvisa.
