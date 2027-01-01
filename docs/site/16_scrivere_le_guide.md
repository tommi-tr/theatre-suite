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

## Come corregge Tommaso
**Leggi questa sezione prima di scrivere e rileggi il testo contro di essa prima di consegnare.** Viene dalle sue correzioni alla guida di Diaframma (1/1/2027). Una correzione fatta su una pagina vale per **tutte le pagine e per tutte le guide**: applicala ovunque senza aspettare che la ripeta.

1. **Come lo diresti a voce.** Le frasi si legano con i connettori (perché, così, quando, ovvero, ma). Tre frasi una dopo l'altra costringono chi legge a fare da sé i collegamenti.
2. **Ogni frase ha il suo verbo** e si capisce da sola.
3. **Dire che cosa sono le cose.** Un nome sottolineato non basta: «Leggi la pagina …».
4. **Concreto e letterale.** Niente metafore e niente parole da bambini: il termine giusto ("forma d'onda"), spiegato se serve.
5. **Solo ciò che serve a chi legge.** Quante tracce ha l'esempio, che cosa ho usato io, come ho verificato: sono cose mie.
6. **Esempi di vita vera**, non definizioni: «anche YouTube aperto sul browser», «anche senza stare in regia».
7. **Ciò che serve spesso si deve vedere**: il tasto per fermare la musica sta in un riquadro, non in fondo a un elenco.
8. **Prima di una funzione, che cosa vuol dire e perché serve** (vale per "Blocca" e per ogni parola dell'app).
9. **Mouse e tastiera, sempre insieme.** Accanto a ogni scorciatoia, il pulsante; se il pulsante non c'è, «con la tastiera».
10. **Se parli di un pulsante, fallo vedere**, soprattutto quando è un'icona senza nome.

| Scritto da Claude | Come lo vuole Tommaso |
|---|---|
| La sera della replica. | Per la sera della replica. |
| Comincia da *I primi tre suoni*. | Leggi la pagina *Le prime tracce*. |
| I suoni sono in ordine e li fai partire con il GO. | I suoni sono pronti per la messa in scena e li fai partire in ordine con il GO. |
| Ogni riga è una traccia: un file audio con le istruzioni su come parte e come finisce. | Ogni riga è una traccia, ovvero un file audio e le sue istruzioni per la riproduzione. |
| Dai il GO | Dare il GO significa fare play |
| Aspetta qualche secondo e premi di nuovo Spazio. | Quando vuoi cambiare traccia premi di nuovo Spazio. |
| Il disegno del suono | La forma d'onda |
| Controlla la scaletta senza sentirla | Controlla la scaletta, ma in silenzio |
| Diaframma tiene sveglio il computer. | Diaframma impedisce al computer di andare in sospensione e allo schermo di spegnersi. |
| Premi P. Per ripartire premi Spazio. | Premi P. Per ripartire premi P o Spazio. |
| Un secondo clic le spegne. | Un secondo clic su quei pulsanti toglie le scelte. |

## Forma delle pagine
- **Sottotitolo = la frase dell'indice**, che dice che cosa si impara, né più né meno. Lo mette l'impaginazione da `guide/<app>.ts`: nelle pagine non si scrive.
- La pagina iniziale della guida dice che i primi capitoli bastano per andare in scena e che gli altri sbloccano tutto il resto.
- In fondo: **Pagina precedente** e **Pagina successiva** (mai "Prima" e "Dopo").
- Le immagini **non si aprono al clic**, e non si spiega come ingrandirle.
- Niente avvisi in fondo su che cosa è stato provato: le prove stanno in `docs/da-fare.md`.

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

## Schermate
- Servono, e si prendono da `/?demo` dell'app, mai da spettacoli veri.
- Nomi dei pulsanti presi dal dizionario italiano dell'app, non tradotti a memoria: alcuni restano in inglese (Stop all), altri no (Riprendi tutto).
- Ritagliate sul punto di cui si parla, accanto al passo; una intera solo per orientarsi nel primo capitolo.
- Se aiuta, due affiancate: prima e dopo l'azione.
- Il passo si deve capire anche senza immagine: testo alternativo sempre, e nessuna informazione solo nell'immagine.
- Si rifanno quando cambia l'interfaccia: meglio poche e utili. Annotare come si rigenerano.

## Scrittura
- **Tono**: un collega esperto seduto accanto in regia. Dà del tu, calmo e concreto. Niente pubblicità; mai "semplicemente", "basta", "ovviamente".
- Frasi brevi ma collegate (vedi "Come corregge Tommaso"). Prima la risposta, poi il perché. I dettagli tecnici in fondo alla voce.
- **Una parola per ogni cosa**, la stessa dell'app, spiegata in mezza riga la prima volta. I pulsanti con il nome esatto, in grassetto.
- **"Standby"** è ciò che parte al prossimo GO, in tutta la suite.
- Ogni voce sta in piedi da sola: niente "come visto sopra", ma un link.
- Avvisi prima del passo rischioso, e solo se si può perdere lavoro o rovinare una serata.
- Si dicono anche i limiti: che cosa l'app non fa.
- Gli esempi vengono da un solo spettacolo: *Antigone*.
- Italiano e inglese. Prima si approva l'italiano, poi si traduce.

## Come si lavora
1. Idee chiave e indice, approvati da Tommaso.
2. Due capitoli di prova con schermate, in anteprima: si aggiustano tono e aspetto lì.
3. Il resto.
4. Tommaso legge e corregge a gruppi di pagine. Le correzioni si applicano anche alle pagine che non ha ancora letto, e le regole nuove si scrivono qui nella stessa consegna.
5. Se dice che l'app dovrebbe comportarsi in un altro modo, la guida descrive quello e la modifica all'app va in `docs/da-fare.md`, avvisandolo che per ora non coincidono.
6. **Ogni passo si segue nell'app** prima di scriverlo. Ciò che qui non si può provare (suono, luci, proiettori, telefono) si elenca in `docs/da-fare.md` per Tommaso.

## Aggiungere la guida di un'app
Tutto in `apps/site`; il modello è Diaframma. `<app>` è il nome in `src/lib/apps.ts` (`bardo`, `cue`, `granvelo`, `video`).

**File da creare**, tutti propri dell'app:
| File | Che cosa contiene |
|---|---|
| `src/guide/<app>.ts` | Frase iniziale, capitoli, parti in fondo ed eventuali pagine in più (`tools`: per Granvelo le memorie dinamiche) |
| `src/pages/app/<app>/istruzioni/<capitolo>.astro` | Una pagina per capitolo: `<Guide slug="<capitolo>">`, con le immagini in `<Shot name="…" alt="…" />`. L'app si capisce dall'indirizzo |
| `scripts/guide-shots/<app>/steps.mjs` | I passi per le schermate |
| `public/guide/<app>/*.webp` | Le schermate, create dal comando qui sotto |
| `docs/<app>/GUIDA.md` | Idee chiave, indice e cose da sapere |

**Registrarla**: in `src/guide/registered.ts` si toglie il commento alla riga dell'app. Si fa subito, sul proprio ramo, perché senza quella riga i capitoli non si costruiscono. Da lì vengono la pagina iniziale, l'avviso in inglese, il menu dei capitoli, la mappa e `sitemap.xml`; la ricerca legge le pagine. Finché la riga è commentata, in `main` restano le istruzioni brevi.

**Schermate**: `node scripts/guide-shots/shots.mjs <app>` da `apps/site` le rifà tutte; con l'inizio di un nome, solo quelle (`shots.mjs diaframma suoni-`).
- `steps.mjs` esporta una funzione che riceve `app`, `group`, `save` e `crop`. `app.open()` apre `/?demo`. Se l'app mostra una finestra di benvenuto (Bardo lo fa), va chiusa prima di fotografare.
- Se la demo non basta si usa un motore finto, come `diaframma/fake-native.ts`. Le app non si modificano.
- Se l'interfaccia giusta sta su un altro ramo (una Beta, la demo con Antigone), si apre quel ramo in una cartella a parte (`git worktree`), ci si copia `scripts/guide-shots`, si lancia lì e si riportano le immagini.

**Controlli**: `pnpm --filter site typecheck`, `test` e `build`. Il test delle guide dice se manca la pagina di un capitolo o una schermata.

**Evitare conflitti con le altre chat**
- In `registered.ts` si tocca solo la propria riga e si lasciano le righe vuote: così le registrazioni si uniscono da sole.
- `Guide.astro`, `Shot.astro`, `GuideHome.astro`, `site.css` e `guide-shots/lib.mjs` sono di tutti. Se serve cambiarli, la modifica va in una PR a sé, piccola e unita subito.
- Versione del sito, riga in `changes.ts` e "Stato attuale" di `14_sito.md` si scrivono **per ultimi**, dopo aver unito `main` nel ramo. Se confliggono, si tengono tutte le righe e il numero più alto.
- Le regole nuove che vengono dalle correzioni di Tommaso vanno in questo file e in `main` subito, così le altre chat le leggono.

## È riuscita quando
Una persona della compagnia che non conosce l'app segue i primi capitoli senza chiedere nulla, e trova la risposta a un dubbio in meno di un minuto.
