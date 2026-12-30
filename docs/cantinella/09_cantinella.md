# 09 — Cantinella (produzione)

## Stato attuale (aggiornare a fine lavoro)
**Messa da parte il 30/12/2026 (deciso da Tommaso): non fa più parte della suite.** Tolta dal launcher (0.6.1) e dal sito; non si aggiorna e non si rilascia. Codice, documenti e rilasci già fatti restano. Per recuperarla: una riga in `crates/launcher-core/src/apps.rs`, `apps/launcher/src/lib/apps.ts` e `apps/site/src/lib/apps.ts` (dalla storia di git) e i comandi automatici di `cantinella.yml`.

Quello che segue è lo stato di allora.

**Cantinella** (`it.theatresuite.cantinella`, porta 1422): completa, tutte le fasi fatte. Stato al 4/12/2026: rilasciata. **Da provare su Windows**: Ctrl V fuori dai campi, stampa, trascinamento nel Piano, date, `.ics` e vCard. Legge i copioni di Bardo formato 1. **0.9.1** (18/12/2026, non ancora rilasciata): nessun cambiamento visibile; Tauri 2.13 e librerie aggiornate, codice e traduzioni inutilizzati tolti. **0.10.0** (23/12/2026, non ancora rilasciata): **versione per Mac**; su Windows nessun cambiamento visibile. Resta un'app a sé: le prove online del sito non la leggono e non la cambiano.


Specifica di partenza del 13 novembre 2026; aggiornata il 15 novembre 2026 (**versione 0.8.0: tutte le fasi fatte**). Prende il posto dell'app provvisoria "Produzione". Concetti di lavoro, non regole rigide. Ciò che è realizzato è descritto nella sezione "Realizzato"; le idee non ancora fatte sono in "Prossimi passi".

## Obiettivo
Aiutare chi produce uno spettacolo (spesso una sola persona che fa da produttore, regista e organizzatore, anche in compagnie amatoriali) a organizzare prove, conti, reparti e tournée. Tutto in **locale e offline**: nessun server, nessun sito, nessun invio automatico. I messaggi si **copiano e incollano** (WhatsApp, email…); i file (calendario, rubrica) si salvano dove sceglie l'utente; il PDF si fa con la stampa di sistema.

- ID: `it.theatresuite.cantinella` · ramo `cantinella-dev` (PR #4) · versione attuale **0.8.0**
- Stack e struttura come le altre app (vedi 01); stili da `packages/ui` (vedi 02), accento **Ardesia**
- Documento: un file per spettacolo, JSON leggibile (`.cantinella`, **formato 1**), salvato nella cartella dello spettacolo e collegato dal launcher

## Struttura dell'app
5 sezioni indipendenti in alto, parti a sinistra (struttura C). Ognuna funziona anche se le altre sono vuote.
1. **Prove**: Date · Disponibilità · Scene e ruoli · Piano
2. **Conti**: Costi · Teatro e posti · Pareggio
3. **Reparti e rubrica**: Reparti · Rubrica · Report di prova
4. **Tournée**: Piazze · Scheda tecnica · Viaggi · Materiale · Riepilogo
5. **Calendario**: Mese · Settimana · Elenco (sola lettura)

## Design (deciso il 13 novembre 2026)
Anteprima originale: https://claude.ai/artifact/4JVhDWWvBaUHnroM7eSb4k (il contenuto delle schermate vale com'è, la cornice è la struttura C).
- **Accento Ardesia** (#A9B6CF scuro, #3F4C66 chiaro, logo #55627E), tema predefinito chiaro, **icona "I · Telaio"** (geometria in 02).
- **Struttura C**: barra del titolo `[logo] Spettacolo / Produzione` con fascia e sfumatura del colore dello spettacolo; barra delle sezioni (Segmented centrato, azioni della parte a destra: il pulsante pieno è l'azione che conclude); colonna delle parti (~200 px) con contatori rosso/ambra; barra di stato con riepilogo e scorciatoia. Sotto 1440 px le azioni secondarie restano solo icona; sotto 1100 px le sezioni restano solo icona. Mai su due righe.
- **Primo avvio "Da dove vuoi iniziare?"**: 4 schede (Prove, Conti, Reparti e rubrica, Tournée) + "Hai già qualcosa?" (Leggi scene e personaggi da Bardo; Importa la rubrica).
- Colori nel Calendario: prove nell'accento, repliche in verde, tournée in inchiostro, scadenze in ambra ("Scade · …") e rosso se scadute ("Scaduta · …").

## Formato del file (formato 1)
`{ format: "cantinella", formatVersion: 1, app, savedAt, data }`. Chiavi di `data`: `id`, `title`, `people`, `rehearsals`, `budget`, `departments`, `tour`; chiavi sconosciute conservate (`extra`). Ogni elemento collegabile ha un `id` stabile. Cifre **in centesimi interi**; giorni `YYYY-MM-DD`, ore `HH:MM`, istanti locali `YYYY-MM-DDTHH:MM`. In lettura si scartano i riferimenti a cose che non esistono (risposte, piano, posti, cose da fare…) e si correggono i valori fuori misura, senza rifiutare il file. Il formato è rimasto 1 per tutta la 0.x (prima della pubblicazione non c'è retrocompatibilità: vedi 00).
- `people[]`: `id, name, aliases, phone, email, roles, notes, prod { sizes, needs, documents, tour }`
- `rehearsals`: `dates, answers, words, intro` (0.2) + `characters[] { id, name, actorIds (il primo interpreta, gli altri sono sostituti), bardoId }`, `scenes[] { id, name, act, characterIds, optional (persone facoltative), weight (prove richieste 1–20), minutes, bardoId }`, `plan[] { id, dateId, sceneId, locked }`, `allowMaybe`, `bardo { path, title, hash, readAt } | null`
- `budget`: `costs[] { id, name, category, supplier, kind (fixed | perShow | perSeat | percent | mixed), amount, entered (net | gross), vat, percent (centesimi di punto: 1000 = 10%), mix (max | plus), sectors, state (estimate | quote | confirmed | paid), link, notes }`, `basePrice`, `sectors[] { id, name, rows, perRow, seats, level (stalls | upper), price { mode (base | percent | minus | fixed), value } }`, `reductions[] { id, name, rule, share }`, `performances[] { id, day, time, label }`, `seats { all | <performanceId>: { "<settore>:<fila>:<posto>": sold | reserved | comp | blocked | limited } }`, `scenarios[] { id, name, fill, sectorFill }`, `showCount`
- `departments`: `list[] { id, key, name, light (ok | warn | stop | info), ownerId, todos[] { id, text, personId, due, done, reportId }, links[], comments[] }`, `reports[] { id, day, dateId, general, notes[] { id, deptId, text, todoId } }`
- `tour`: `venues[] { id, theatre, city, address, day, contactId, contact, state (contact | proposal | confirmed | done), deal (fee | takings | split | rent), amount, percent, hostWidth/Depth/Height (cm), has { <needId>: yes | no | bring }, schedule { depart, arrive, setup, check, doors, show, strike, back }, trips[] { id, vehicle, people, km, fuel, tolls }, rooms, roomCost, gear { <itemId>: { out, back } }, takings, audience, siae, notes }`, `sheet { width, depth, height, setupMinutes, strikeMinutes, crew, needs[] { id, text }, notes }`, `gear[] { id, name, group (set | costumes | props | tech), qty }`

## Realizzato

### 0.1.0 (14/11, fase 0)
Cornice C, primo avvio, Rubrica con importazione vCard/CSV e "Copia l'elenco", file formato 1 con salvataggio atomico, copia automatica e recupero; launcher 0.3.1 apre, crea e aggiorna Cantinella. Scorciatoie: Ctrl 1–5 sezioni, Ctrl N/O/S, Ctrl Shift S, Ctrl Z/Y, Ctrl ,.

### 0.2.0 (15/11, fase 1) — Date e disponibilità
Date con "Copia il messaggio" (`Lunedì 4 novembre ore 16:00`), "Incolla le risposte" con riconoscimento dei messaggi WhatsApp (regole in `src/model/replies.ts`: non indovina mai, le righe incerte restano in ambra e non entrano senza conferma), tabella attori × date con StateCell, storico delle risposte, promemoria per chi non ha risposto. I messaggi alla compagnia sono sempre in italiano.

### 0.3.0 (15/11, fase 2) — Scene, ruoli e piano prove
- **Scene e ruoli** con tre viste: *Scene* (ordinabili, raggruppate per atto, prove richieste e durata modificabili sulla riga, pannello con personaggi, chi serve e chi è facoltativo), *Personaggi* (interpretato da + sostituto; doppi ruoli ammessi), *Chi serve* (tabella scene × persone: pieno = necessario, anello = facoltativo; clic per cambiare).
- **Lettura da Bardo** (facoltativa, solo lettura): legge atti, scene, chi parla e i personaggi muti in scena dal file `.bardo` formato 1; collega per **identificativo** (rinominare una scena in Bardo non perde pesi, durate e cast); propone la durata di prova dalla lunghezza del testo (circa 3 × il tempo di lettura); cerca l'attore scritto in Bardo nella rubrica. Barra "Letto da «…»": **"Il copione è cambiato: Aggiorna"** quando l'impronta del file non corrisponde più (controllo ogni 15 s), "Togli il collegamento" (scene e personaggi restano). Le scene sparite dal copione restano, come inserite a mano.
- **Piano prove**: proposta **deterministica** (stesse risposte → stesso piano): per ogni data, in ordine, la scena più indietro rispetto alle prove richieste fra quelle in cui tutti i necessari hanno detto sì e che entrano nel tempo; a parità, quella con meno date possibili rimaste, poi l'ordine della lista. I sostituti coprono un personaggio quando l'attore non può (e sono convocati al suo posto). "Ammetti i forse" accetta i forse, che restano in ambra. Il regista ha l'ultima parola: trascina una scena su un'altra data, la aggiunge dal menu della colonna (✓ possibile / ✕ manca qualcuno), la toglie, la **fissa** (lucchetto); **ciò che si sposta o si aggiunge a mano resta fissato**; "Ricalcola il resto" lascia fissate e prove passate.
- **Avvisi** (pannello a destra, rosso/ambra): convocato che ha detto no, che ha detto forse o non ha risposto; scena mai in programma con il **perché** ("manca Enrico in tutte le date", "il cast non è mai completo nella stessa data", "è più lunga delle prove", "le prove in cui entra sono piene"); scena sotto le prove richieste; prova troppo piena; personaggio senza attore. "Prove fatte / richieste" a barrette per scena.
- **Esportazioni**: "Copia il messaggio" ha ora *Piano prove* (`Lunedì 4 novembre ore 16:00, Sala — Scena 8, Scena 3 · convocati: Giovanni, Enrico (facoltativi: …)`) e *Per un attore* (solo le sue prove); file **.ics** del piano; **Stampa / PDF**.

### 0.5.0 (15/11, fasi 3 e 4) — Conti
- **Costi**: quattro riquadri (Fissi, Per replica × repliche, In base al pubblico, Già pagato), tabella con tipo e **regola scritta sotto** ("il maggiore tra 150,00 € e il 10% dell'incasso", "0,30 € per spettatore, solo Platea"), netto, IVA, lordo, stato a pillola; la riga si apre sotto con nome, categoria, fornitore, tipo (Fissi · Per replica · Per spettatore · Sull'incasso · Misto), **NetGrossField**, percentuale, regola del misto (il maggiore / sommati), IVA a segmenti (22, 10, 4, Esente, Altra), settori per i costi per spettatore, **Steps** dello stato, preventivo (file o indirizzo, "Mostra" nella cartella), note. **Voci suggerite** (eliminabili) per partire. Totali per stato con lo scenario Realistico.
- **Teatro e posti**: biglietto intero, settori (piano platea o galleria; file × posti per fila oppure solo il numero; prezzo intero, −%, −€, fisso; prezzo medio con le riduzioni), **riduzioni** con quota prevista del pubblico, **repliche**. **Piantina disegnata da sola**: palco in alto, corridoio centrale, galleria separata da un tratteggio, lettera della fila ai lati. Vista *Ogni sera* (posti bloccati ×, visibilità ridotta V, uguali per tutte le repliche) e vista per **replica** (venduto pieno, riservato R, omaggio O); si segnano con clic o trascinando; un posto bloccato non si vende. "Incasso dalla piantina" per replica.
- **Pareggio**: *Da costi a biglietti* (numero grande, % dei posti, circa quanti a replica, per settore; "Non basta" se nemmeno il tutto esaurito copre i costi) e *Da biglietti a incasso* (scenario a segmenti, cursori per tutti i settori o per settore, biglietti, incasso, costi, **Utile / Perdita** in verde o rosso); sotto gli **scenari a confronto** (Pessimista 40%, Realistico 65%, Pieno 95%, più quelli aggiunti). I costi percentuali, misti e per spettatore entrano nel calcolo in modo esatto (ricerca del numero minimo di biglietti, distribuiti sui settori in proporzione ai posti).
- **Conti al lordo**: si confronta ciò che si paga con ciò che paga il pubblico. Numero di repliche: quelle elencate, altrimenti un numero scritto a mano.

### 0.6.0 (15/11, fase 5) — Reparti, rubrica completa, report
- **Reparti** (predefiniti eliminabili o a mano): semaforo (A posto, In corso, Bloccato, Informativo) con StatusLightPicker, responsabile, **cose da fare** (persona, scadenza, fatto; "dal report del…"), link e file, commenti con data. Riquadri **Scadute** e **In scadenza nei prossimi 7 giorni**.
- **Promemoria solo dentro l'app**: all'apertura del file una riga sotto la barra del titolo ("Reparti: 1 cosa scaduta e 3 in scadenza nei prossimi 7 giorni") con "Apri i reparti"; contatori rossi/ambra nella colonna delle parti.
- **Report di prova**: elenco per giorno; note generali e una scheda per reparto; ogni nota diventa con un clic una **cosa da fare** del suo reparto ("→ da fare", una sola volta); "Copia il report".
- **Rubrica completa**: *Dati di produzione (facoltativi)* nel pannello della persona (taglie, allergie ed esigenze, documenti per l'agibilità, disponibilità per la tournée); **Esporta…** in vCard 3.0 o CSV per Excel (`;`, con BOM), di base **senza** i dati di produzione (interruttore). Le esportazioni rientrano identiche con l'importazione.

### 0.8.0 (15/11, fasi 6 e 7) — Calendario e Tournée
- **Piazze**: elenco per data con stato; per ogni piazza teatro, data, città, indirizzo, referente (dalla rubrica o scritto), **Steps** contatto → proposta → confermata → fatta, **accordo** (Cachet · Incasso · Percentuale con garantito · Affitto del teatro) con quanto va alla compagnia; **confronto con la scheda tecnica** (palco del teatro contro quello minimo; per ogni esigenza "Ce l'hanno / Lo portiamo / Manca"; avviso ambra con cosa manca e cosa portare, verde se c'è tutto); **giornata in piazza** (partenza, arrivo, montaggio, prova, apertura porte, spettacolo, smontaggio, rientro); **dopo la data** (incasso effettivo, presenze, borderò SIAE, note per la prossima volta). **Copia il foglio di convocazione** (anche stampa).
- **Scheda tecnica** unica dello spettacolo: palco minimo, montaggio e smontaggio, personale, elenco di ciò che serve, note; stampa/PDF.
- **Viaggi**: per piazza, mezzi con chi viaggia, km, carburante, pedaggi; camere × costo. **I costi di viaggi e alloggi delle date confermate o fatte entrano nei Conti** (riga automatica "Tournée: viaggi e alloggi" e nel pareggio).
- **Materiale**: lista di carico per gruppi (Scene, Costumi, Attrezzeria, Tecnica) con quantità e, per la piazza scelta, spunte di andata e rientro.
- **Riepilogo**: date confermate, cachet e incassi, viaggi e alloggi, saldo; tabella per piazza (le proposte non contano).
- **Calendario** in sola lettura (nulla si inserisce due volte): prove (con le scene del piano), repliche dei Conti, date confermate della tournée, scadenze dei reparti. Viste Mese (lunedì per primo), Settimana, Elenco; clic su un evento → apre la parte da cui viene. Filtro **Persona** (cosa fa Stefania: prove in cui è convocata, viaggi, sue scadenze, più le repliche). **Esporta .ics** (tutto o per persona).

### Test e qualità
116 test (vitest): riconoscimento delle risposte, piano (determinismo, sostituti, fissate, avvisi), lettura e unione da Bardo, cifre (lettura e scrittura in italiano, IVA), costi di ogni tipo, pareggio, scenari, posti, reparti, report, rubrica in uscita, tournée, calendario, file completo. **Un test controlla che ogni testo dell'interfaccia (`t("…")` e tabelle `*_LABELS`) abbia la traduzione italiana e che lo stesso testo non sia tradotto in due modi** (dizionari in `src/i18n/it*.ts`, uno per gruppo di parti).

## Collegamenti con la suite
Principio: **ogni app resta padrona dei propri file**. I collegamenti sono **facoltativi** e **a senso unico**.
- **Bardo → Cantinella**: fatto nella 0.3.0 (sopra). Cantinella non scrive mai nel copione.
- **Diaframma**: il reparto Musiche e suono può avere un link al file dello show (oggi come link/file generico; un'apertura diretta arriverà quando le app sapranno aprirsi a vicenda).
- **Launcher**: Cantinella è un documento dello spettacolo (launcher 0.3.1). Idea: nella scheda dello spettacolo un riepilogo (prossima prova, semafori dei reparti con StatusLight).

## Prossimi passi (idee, non promesse)
- Prova dell'utente su Windows, con messaggi WhatsApp veri (diventano test) e un copione vero di Bardo.
- Riepilogo nel launcher; apertura diretta di Diaframma dal reparto Musiche e suono; "torna al launcher".
- Piano: vista per attore nella tabella; durate di scena diverse per data; più prove della stessa scena nello stesso giorno.
- Conti: importare le repliche dalla tournée; incasso effettivo dalle piantine nel confronto scenari.
- Se serve un PDF senza la finestra di stampa, valutare una libreria (oggi si usa "Microsoft Print to PDF").

## Fasi di sviluppo
| Fase | Contenuto | Versione |
|---|---|---|
| D | Design (13/11) | — |
| 0 | Scheletro, struttura C, formato 1, rubrica (14/11) | 0.1.0 |
| 1 | Date, messaggi, incolla e riconoscimento, disponibilità (15/11) | 0.2.0 |
| 2 | Scene e ruoli, Bardo, piano prove, esportazioni (15/11) | 0.3.0 |
| 3–4 | Conti: costi, teatro e posti, pareggio (15/11) | 0.5.0 |
| 5 | Reparti, report, rubrica completa, promemoria (15/11) | 0.6.0 |
| 6–7 | Calendario e Tournée (15/11) | 0.8.0 |

## Note tecniche
- Codice: `apps/cantinella` (panoramica aggiornata in `docs/cantinella/README.md`). Modello puro in `src/model` con test; stato in `src/store` (zustand; selezioni e viste delle parti in `ui.sel` / `ui.view`; conferma generica `ui.ask`); cornice in `src/shell`; parti in `src/sections`; finestre in `src/common`; esportazioni in `src/lib/exports.ts` (salva un file di testo, stampa); Bardo in `src/lib/bardo.ts`.
- Anteprima nel browser: `npx vite build` e `npx vite preview --port 4173`, poi `/?demo` (La locandiera con dati in tutte le sezioni; `/?demo&start` per il primo avvio).
- Nessuna libreria nuova: PDF con la stampa di sistema, `.ics` e vCard/CSV scritti a mano (con test). Nessuna modifica al lato Rust (solo la versione).
- I test Rust (`cargo test -p cantinella --lib`) li verifica la build su GitHub Actions.

## Stato
**Tutte le fasi fatte il 15/11 (0.8.0)**, codice su `cantinella-dev` (PR #4), test e anteprima verdi, build Windows su GitHub Actions. Prossimo passo: prova completa dell'utente su Windows ("Come provare" in 00).
