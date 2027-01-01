# Guida di Diaframma: idee e indice

Approvati da Tommaso il 1/1/2027. Le regole di scrittura sono in `docs/site/16_scrivere_le_guide.md`. Stato: **da scrivere**.

## Le quattro idee
1. **Il GO fa una cosa sola**: avvia la traccia in standby. Quindi, se cambia l'ordine, cambi lo standby e non il gesto.
2. **Ogni traccia sa come entrare e come uscire.** Lo decidi con calma prima. Quindi durante lo spettacolo premi solo Spazio.
3. **La scaletta non contiene i suoni, li indica.** Diaframma legge i file audio e non li modifica mai. Quindi puoi provare senza paura, ma se cambi computer porti anche i file.
4. **Tre modalità per tre momenti**: Spettacolo per ciò che è preparato, Prove per lavorare in sala, Console per mixare a mano. Quindi puoi usarne una sola.

## I capitoli
1. **Che cosa fa Diaframma**: una schermata e, in poche righe con i link, a che cosa servono Spettacolo, Prove, Console, telefono ed estensione Chrome. Chi legge non deve chiedersi più avanti che cosa siano.
2. **I primi tre suoni**: caricarli, dare il GO, fermare tutto (idea 1).
3. **Mettere in ordine la scaletta**: aggiungere, spostare, saltare una traccia.
4. **Far entrare e uscire la musica**: sfumare, incrociare, attaccare (idea 2).
5. **Salvare e cambiare computer** (idea 3).
6. **La sera dello spettacolo**: uscita audio, prova del suono, blocco.
7. **Comandare dal telefono**: collegarlo, che cosa comanda. Comanda Spettacolo e Prove, non la Console.
8. **Usare Diaframma durante le prove**: più file insieme, Spotify, uscite, estensione Chrome (idea 4). L'installazione dell'estensione ha già la sua pagina: link.
9. **Mixare a mano con la Console**.
10. **Volume, tagli e ripetizione**.
11. **Cambiare il carattere di un suono**: telefono, vecchia radio, stanza accanto.
12. **Rifinire una traccia**: curva del volume, pan, ripetere solo un pezzo, marcatori.
13. **Tornare indietro: le versioni salvate**.

In fondo: **Prima di andare in scena**, **Qualcosa non va**, **Tasti e parole**.

## Da sapere prima di scrivere
- **"Standby"**: l'app dice ancora "attenzione" (`src/i18n/it.ts`, testi inglesi e pagina del telefono `src-tauri/src/remote/phone.html`). **La guida non aspetta** (deciso da Tommaso il 1/1/2027): usa "standby" e va online subito. Finché l'app non cambia, alla prima comparsa una nota breve dice che nell'app si legge ancora "Attenzione"; la nota si toglie, e le schermate si rifanno, quando esce la versione con "standby".
- La guida interna (`GuideDialog.tsx`) dice "premi Add track", ma il pulsante si chiama "Aggiungi traccia".
- Schermate: `/?demo&lang=it`, con `&mode=console` o `&mode=rehearsal`, `&decks=4`, `&theme=light`. I nomi delle tracce di prova non vengono ancora da *Antigone* su `main`: controllare il ramo `claude/demo-classici`.
- Il suono non si sente nella versione dimostrativa: i capitoli 2, 4, 6, 7, 8 e 9 li segue Tommaso su Windows con le casse accese (e un telefono per il 7).
