# 16 — Come si scrivono le guide

Regole decise con Tommaso il 1/1/2027. Valgono per la guida di ogni app. L'indice e le idee di Diaframma, la prima da scrivere e il modello per le altre, sono in `docs/diaframma/GUIDA.md`.

## Obiettivo
Chi legge deve saper usare l'app **e diventare autonomo**: capire la logica, così da indovinare da solo ciò che la guida non dice.

## Per chi
Gente di teatro amatoriale: appassionati, esperti e no. Due letture diverse, da servire entrambe:
- **La prima volta**: fa per me? da dove comincio? posso fare danni? Vuole un risultato vero in circa dieci minuti.
- **Chi torna con un dubbio**: ha una domanda precisa e poco tempo. Cerca con parole sue ("la musica si ferma di colpo"), legge quel punto e chiude.

## Dove
- **Solo sul sito**, in `/app/<app>/istruzioni/`. Nessuna copia dentro le app: sarebbe un secondo testo da aggiornare.
- Un pulsante nel launcher e nelle app, e il tasto F1, apriranno la guida sul sito (`docs/da-fare.md`).

## Struttura
- **Capitoli per compiti**, non per schermate né per funzioni: il titolo dice che cosa vuole fare la persona.
- **Dall'essenziale all'approfondito, senza livelli visibili**: niente "base" e "avanzato", niente "puoi fermarti qui". Chi si ferma dopo i primi capitoli sa già andare in scena; chi arriva in fondo conosce tutto.
- **Le cose che incuriosiscono non si lasciano in fondo.** Il primo capitolo mostra tutto ciò che l'app può fare, in poche righe con i link; il capitolo su ciascuna cosa arriva presto.
- Ogni capitolo dà per noto solo ciò che viene prima. Se serve qualcosa che viene dopo, un link.
- Fuori dal percorso, in fondo e sempre a portata di mano: **Prima di andare in scena** (lista di controllo da stampare), **Qualcosa non va** (si parte da ciò che si vede o si sente; prima il rimedio, poi la causa), **Tasti e parole**.

## Causa ed effetto
Si deve sempre capire che cosa produce che cosa: **faccio questo → succede questo → quindi posso…**
- Un passo = un'azione, e subito dopo che cosa si vede o si sente. Al massimo sette passi.
- L'effetto sta accanto alla sua causa, nella stessa riga o in quella dopo, mai raccolto alla fine.
- Se l'effetto compare in un altro punto dello schermo, si dice dove guardare.
- Se una scelta cambia ciò che succederà più tardi (un'uscita decisa oggi, sentita al GO), si dice quando si vedrà.

> 1. Clicca sulla traccia. → Diventa ambra: è in standby, cioè è la prossima.
> 2. Premi **Spazio**. → Parte e diventa verde.

## Il perché
- Ogni guida si regge su **tre o quattro idee**, scelte prima di scrivere e approvate da Tommaso.
- Il perché arriva **dopo** che la persona ha provato. Poche frasi dentro il testo, mai un capitolo di teoria.
- Si chiude con una conseguenza pratica ("quindi, se un attore salta una scena…").
- **Solo motivi veri**: dalle specifiche e da `docs/decisions.md`. Se un motivo manca si chiede a Tommaso, non si inventa.

## Forma delle pagine (correzioni di Tommaso, 1/1/2027)
- **Sottotitolo = la frase dell'indice**, né più né meno: lo scrive l'impaginazione da `guide/<app>.ts`.
- In fondo: **Pagina precedente** e **Pagina successiva**.
- Le immagini **non si aprono al clic**, e non si spiega come ingrandirle.
- Frasi come si direbbero a voce, legate da connettori; niente frasi senza verbo.
- Un rimando dice che è una pagina: "Leggi la pagina …", non "È in …".
- Ogni scorciatoia da tastiera ha accanto **come fare con il mouse**, se si può.
- Termini tecnici giusti ("forma d'onda"), mai versioni infantili.
- Non contare gli esempi per l'utente ("i tre file"): interessa il gesto, non quanti sono.

## Schermate
- Servono, e si prendono da `/?demo` dell'app, mai da spettacoli veri.
- Ritagliate sul punto di cui si parla, accanto al passo; una intera solo per orientarsi nel primo capitolo.
- Se aiuta, due affiancate: prima e dopo l'azione.
- Il passo si deve capire anche senza immagine: testo alternativo sempre, e nessuna informazione solo nell'immagine.
- Si rifanno quando cambia l'interfaccia: meglio poche e utili. Annotare come si rigenerano.

## Scrittura
- **Tono**: un collega esperto seduto accanto in regia. Dà del tu, calmo e concreto. Niente pubblicità; mai "semplicemente", "basta", "ovviamente".
- Frasi corte. Prima la risposta, poi il perché. I dettagli tecnici in fondo alla voce.
- **Una parola per ogni cosa**, la stessa dell'app, spiegata in mezza riga la prima volta. I pulsanti con il nome esatto, in grassetto.
- **"Standby"** è ciò che parte al prossimo GO, in tutta la suite.
- Ogni voce sta in piedi da sola: niente "come visto sopra", ma un link.
- Avvisi prima del passo rischioso, e solo se si può perdere lavoro o rovinare una serata.
- Si dicono anche i limiti: che cosa l'app non fa e che cosa non è stato provato.
- Gli esempi vengono da un solo spettacolo: *Antigone*.
- Italiano e inglese. Prima si approva l'italiano, poi si traduce.

## Come si lavora
1. Idee chiave e indice, approvati da Tommaso.
2. Due capitoli di prova con schermate, in anteprima: si aggiustano tono e aspetto lì.
3. Il resto.
4. **Ogni passo si segue nell'app** prima di scriverlo. Ciò che qui non si può provare (suono, luci, proiettori, telefono) si elenca in `docs/da-fare.md` per Tommaso.

## È riuscita quando
Una persona della compagnia che non conosce l'app segue i primi capitoli senza chiedere nulla, e trova la risposta a un dubbio in meno di un minuto.
