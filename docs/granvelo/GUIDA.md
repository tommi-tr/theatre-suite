# Guida di Granvelo: idee e indice

Stato: **online dal 1/1/2027**, a `/app/granvelo/istruzioni/`, in italiano. Indice scelto da Claude su richiesta di Tommaso, che ha chiesto di arrivare in fondo senza domande: si corregge quando la legge. Le regole di scrittura sono in `docs/site/16_scrivere_le_guide.md`.

## Le quattro idee
1. **Una memoria è la fotografia di tutte le luci.** La si prepara con calma e si ritrova uguale, qualunque cosa ci fosse prima in scena. Quindi un ritocco fatto dal vivo dura fino al GO seguente, se non si salva.
2. **Il GO manda in scena la memoria in standby, con i tempi decisi prima.** La sera si sceglie solo il momento. Quindi, se un attore salta una scena, si cambia lo standby e il gesto resta lo stesso.
3. **Il palco disegnato si comporta come quello vero.** Quindi si prepara quasi tutto a casa, senza cavo e senza luci, e finché non si collega il cavo non si può fare danno.
4. **L'indirizzo DMX unisce la luce disegnata a quella vera**, e le memorie ricordano la luce, non il numero. Quindi, se un faro cambia indirizzo, si corregge un numero e le memorie restano giuste.

## I capitoli
1. **Che cosa fa Granvelo**: le sei pagine, Connessioni, e le cose che incuriosiscono con i link.
2. **Le prime memorie**: quattro PAR, un'alba, una notte, due GO (idee 1 e 2). Da fare a casa.
3. **Disegnare il palco e mettere le luci**: misure, americane, tipi di luce, Posiziona e Orienta (idea 3).
4. **Collegare le luci vere**: cavo, indirizzi, prova di una luce, canali, Controllo luci (idea 4).
5. **Creare e correggere le memorie**: cursori, colori, copia, gruppi, Blind, finestra palco dal vivo.
6. **Ordine e tempi**: salita, discesa, ritardo, parte da sola, memorie saltate.
7. **Salvare e cambiare computer**: un file solo, recupero, Cue.
8. **La sera dello spettacolo**: GO, rimedi, buio, emergenza, Lock, cavo staccato, fine.
9. **Luci che si muovono da sole**: memorie dinamiche, AI, musica, dal vivo. Il manuale resta nella sua pagina.
10. **Puntare le teste mobili**: punti, taratura, spostarle al buio, seguipersona.
11. **Usare un controller da videogioco** · 12. **Comandare le luci dal telefono** · 13. **Stampare lo schema luci** · 14. **Aggiungere la scenografia** · 15. **Tornare indietro: le versioni salvate**.

In fondo: **Prima di andare in scena**, **Qualcosa non va**, **Tasti e parole**. Con i primi otto capitoli si va in scena.

## Le schermate
Da `apps/site`: `node scripts/guide-shots/granvelo/retake.mjs` le rifà tutte, con un prefisso solo alcune (`retake.mjs sera- versioni`). In una copia temporanea prende l'app dal ramo della Beta (`claude/kind-feynman-6yc7nw`) e l'*Antigone* da `claude/demo-classici`. Quando tutti e due saranno in `main` basterà `node scripts/guide-shots/shots.mjs granvelo`. I passi sono in `scripts/guide-shots/granvelo/steps.mjs`; `fake-native.ts` sostituisce la parte che manca nel browser (telefono e versioni). Il cavo nelle schermate è finto. La pagina del telefono è quella vera (`phone.html`), con i dati di *Antigone*.

## Da sapere
- **Versione**: descrive la **0.10.0**, che per ora è una Beta (deciso da Tommaso). Il capitolo 1 lo dice in una riga, che si può togliere quando la 0.10.0 è stabile. Se la Beta cambia schermate, si rifanno.
- **"Standby"**: Granvelo scrive **PRONTA**. Nota alla prima comparsa (capitolo 2), nel capitolo 8 e in "Tasti e parole".
- **Pausa e GO**: in pausa il GO manda in scena la memoria seguente. La guida lo avvisa nel capitolo 8. In Diaframma, Cue e Video Tommaso ha deciso che deve solo riprendere: per Granvelo va chiesto.
- **Non provato qui**: tutto ciò che riguarda cavo, luci, teste mobili, controller, telefono, musica, stampa, salvataggio e recupero è scritto in base al codice. L'elenco delle prove è in `docs/da-fare.md`.
