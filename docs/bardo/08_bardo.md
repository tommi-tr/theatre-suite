# 08 — Bardo (scrittura dei copioni)

## Stato attuale (aggiornare a fine lavoro)
**Bardo** (`it.theatresuite.bardo`, porta 1421): correttore Hunspell, incolla come copione, immagini, copia per più personaggi con colori, interlinea, fronte-retro. Stato al 12/12/2026 (0.3.2, non ancora rilasciata): "Margini speculari" diventa **Fronte-retro** (pagine pari e dispari si specchiano: margini, intestazione e piè, come `twoside` di LaTeX; con il fronte-retro le colonne dell'intestazione si chiamano Interno/Esterno e l'anteprima mostra due pagine affiancate); in Formatta l'elenco a sinistra comincia con il gruppo **Pagina** (Formato e margini · Intestazione e piè · Regole tipografiche) e le schede in alto selezionano l'elemento corrispondente; **Ripristina predefiniti** in ogni sezione e nello stile di ogni elemento (torna ai valori del modello di partenza; se non resta nulla di cambiato il formato torna "Classico" e non "Personalizzato") e **Ripristina tutto il modello** nella barra di stato; barra di Componi: Taglia/Copia/Incolla e Elenco/Tabella/Immagine in colonna, vocali accentate maiuscole (À È É Ì Ò Ù) con il carattere della barra. **Da provare nell'app installata**: ortografia, elenco dei caratteri installati, PDF delle sole pagine cambiate, copia per attore con più personaggi, stampa fronte-retro (intestazione speculare nel PDF e in Word). Aperto: le esportazioni compaiono nel launcher solo se salvate nella cartella dello spettacolo con il nome proposto; possibile anomalia tra due pagine con battuta vuota (non riprodotta). **0.3.3** (18/12/2026, non ancora rilasciata): nessun cambiamento visibile; Tauri 2.13 e librerie aggiornate, codice e traduzioni inutilizzati tolti, avvio più leggero (l'esportazione Word/LibreOffice si carica solo quando serve).


Stato: sezione "Stato attuale" qui sotto. Specifica approvata il 9/11/2026; versione 0.1.1 del 13/11/2026 (ramo `bardo-dev`, PR #3). Anteprima: https://claude.ai/artifact/9ZjUgMZj2fS9WY7dTkfM3V. Identificativo `it.theatresuite.bardo`. Porta di sviluppo 1421.

## Decisioni di partenza
- Utenti: autori, registi, compagnie amatoriali e professionisti. **Windows 10/11** (macOS rimandato per tutta la suite, vedi 00). Una persona alla volta, tutto sul computer.
- **Pagina = documento modificabile tipo Word** (non anteprima PDF). I blocchi automatici ("macro": frontespizio, personaggi, cast, elenchi, indici, tabelle) sembrano testo normale ma li scrive Bardo dai dati.
- Schede in **finestra** (es. Personaggi). Accento **Rame** (#C8642C logo; #A9501F chiaro, #F2955E scuro); icona "A · Battute" in rame.
- Versioni **dentro il file `.bardo`** (gzip); le esportazioni contengono solo il testo attuale.
- Importazione da .docx e .txt con **regole e un po' di statistica, senza AI**, tutto sul computer.
- Bardo prima del launcher.

## Cos'è
Si scrive senza preoccuparsi della forma: impaginazione, numerazioni, elenchi, indici e tabelle si aggiornano da soli (filosofia LaTeX), ma la pagina si vede com'è stampata. Esempi: tolgo "pugnale" dal testo → sparisce dall'elenco oggetti; rinomino AMLETO in HAMNET nella scheda Personaggi → cambia ovunque. Tre fasi: **Componi · Formatta · Invia**. Interfaccia italiano (predefinito) o inglese; tema chiaro (predefinito), scuro o sistema; esempi da Shakespeare nella lingua del copione.

## Componi
Tre colonne: **Struttura** (albero trascinabile o **miniature reali delle pagine**, come la barra laterale di PowerPoint; clic = vai alla pagina), **pagina**, **parentesi delle schede** (etichetta + matita → finestra).
- Schede: Titolo · Personaggi (nome, descrizione breve/lunga, "nel copione mostra", ordine, dati calcolati; rinominare = ovunque) · Cast e troupe · Atto/Quadro · Scena (titolo breve, luogo e tempo stampati, descrizione non stampata, dati calcolati, "in scena senza battute") · Elenco automatico (una finestra per elenchi, indici, sommari, tabelle).
- Elementi: Battuta, Didascalia, Didascalia in battuta. Tastiera: nome a inizio riga → Tab → battuta; Invio a fine battuta → nuova riga con proposta di chi risponde; Ctrl D didascalia; "(" didascalia in battuta; Maiusc+Invio a capo nel verso.
- **Scrittura libera (0.1.1)**: Invio su un blocco automatico o su un titolo selezionato = spazio libero dopo di esso; Ctrl+Invio = interruzione di pagina; Ctrl+Maiusc+Invio = riga vuota prima del blocco (per scrivere sopra il frontespizio); Alt+↑/↓ sposta un blocco libero (elenco, paragrafo, interruzione). Un clic nello spazio bianco che resta in fondo a una pagina (prima di una scena a pagina nuova) mette il cursore in fondo al testo sopra, non all'inizio della pagina dopo. Da chiarire con l'utente: cosa manca ancora per "scrivere il frontespizio per conto mio" (la proposta blocchi automatico/libero è stata rifiutata).
- Barra (ribbon), in ordine: Appunti · **Suddivisione** (Atto, Quadro, Scena) · **Testo** (Battuta, Didascalia, In battuta) · Categorie (Personaggio, Oggetto, Scenografia, Costume, Luce, Suono, Altre; Ctrl 1…6, tasto destro o completamento dalla seconda lettera; "Segna anche le altre N volte") · Inserisci (Elenco, Tabella, Immagine*, Simbolo; **niente Indice**: un indice è un elenco) · Note (Nota, Piè di pagina*) · **Trova** (Trova, Sostituisci) · Revisione (Versione, Suggerimenti*, Ortografia) · Formattazione manuale. Annulla/Ripeti nella barra del titolo; Statistiche, Concentrazione, Segni, Pagine/Continua e zoom nella barra di stato. (*prossima versione)
- **Pannelli comprimibili**: la barra, la struttura, l'elenco elementi e lo stile di Formatta si nascondono con un tastino (la scelta resta tra una sessione e l'altra); è indipendente da Concentrazione, che toglie tutto.
- Note di lavoro accanto alla pagina (non stampate); versioni consultabili e ripristinabili.
- Elenchi: i numeri di pagina sono scritti "pag. 3" (inglese "p. 3").
- Tasto destro: Taglia · Copia · Incolla · Incolla solo testo │ Segna come ▸ · Togli segno │ Trasforma in ▸ │ Rinomina ovunque… · Mostra dove compare · Apri la scheda │ Aggiungi nota · Inizia una nuova scena qui.

## Formatta
Barra: **Modello** (in alto a sinistra → finestra Modelli: Classico predefinito, Contemporaneo, Leggio, Dattiloscritto; **Personalizzato** dopo la prima modifica; **Salva come modello** per tutti i copioni) · Pagina (A4/A5/Letter, fronte-retro) · Nomi (sinistra, sopra, nella riga) · Numerazione · Pagine (atto/scena su nuova pagina) · Filigrana.
Schermata (0.1.1): a sinistra gli **elementi**, accanto la colonna **Stile** dell'elemento scelto (carattere, dimensione, grassetto/corsivo, maiuscoletto, spaziatura, allineamento, spazi, interlinea, colore), poi l'area principale con **una sezione alla volta** (schede): Battute · Atti e scene · Frontespizio ed elenchi · Pagina e margini · Intestazione e piè · Regole tipografiche. Un clic su una parte dell'esempio la seleziona; un clic sullo **spazio tra nome e battuta** o a sinistra di una didascalia fa lampeggiare il controllo che lo regola. Nuovi controlli: **Spazio tra nome e battuta** (mm, `speech.gap`) e **Rientro della didascalia** (mm, `speech.dirIndent`, vuoto = segue la battuta). Spazio prima/dopo del nome appare solo con il nome sopra (con il nome di lato lo spazio tra le battute è nello stile Battuta).
Predefiniti Classico: A4; Source Serif 4 12 pt, interlinea 1,35; nome a sinistra in maiuscoletto semigrassetto 11,5 pt; battuta rientrata 34 mm adattata al nome più lungo, 3 mm di spazio; didascalie in corsivo; atto su pagina nuova; numero di battuta a margine; intestazione titolo · atto e scena, numero pagina in basso; margini documentazione 25 mm, copione 22/20/25/25 mm.
Regole tipografiche: niente titolo in fondo pagina, niente righe isolate, didascalia unita alla battuta che segue, battuta divisa con nome ripetuto e "(segue)", sillabazione, virgolette e trattini tipografici.

## Invia
1. **Formato**: PDF (predefinito, identico allo schermo), Word .docx, LibreOffice .odt (stili "Bardo · Battuta"…), testo .txt, copia .bardo senza versioni vecchie.
2. **Contenuto**: tutto il copione, copia per un attore (battute evidenziate) o per un reparto (parole della categoria evidenziate); filigrana nessuna/BOZZA/nome destinatario/altro.
3. **Nome e destinazione**: nome con versione (es. "Amleto - copione 2.3 - Ofelia.pdf"); salva · stampa · condividi e cloud (in arrivo). Registro degli invii nel file; anteprima dal vivo. Nulla esce dal computer senza scelta esplicita.

## Impostazioni
Lingua interfaccia · lingua del copione (per documento) · tema · autore · ortografia · scorciatoie (elenco; modificabili in futuro) · salvataggio automatico e recupero dopo crash.

## Bardo nella suite
Il copione è la fonte naturale della struttura dello spettacolo (atti, quadri, scene, personaggi, battute, voci di categoria) con id stabili; in futuro una voce "Suono" può collegarsi a un cue di Diaframma, una "Luce" al banco luci (Granvelo). Funziona sempre anche da solo. **Da fare**: passare `show` alla `TitleBar` (fascia e barra con lo spettacolo) e adottare il pulsante "Torna al launcher" (02, 07).

## Tecnologia
Tauri 2 · React · TypeScript · ProseMirror · docx · fflate · Source Serif 4 e Courier Prime via @fontsource · vitest (versioni in 00). Impaginazione dal vivo con spaziatori invisibili; fogli, intestazioni e piè dietro il testo. Le miniature copiano i blocchi reali di ogni pagina (stesso foglio di stile) e si disegnano solo quando sono visibili. PDF: su Windows WebView2 PrintToPdf (salvataggio diretto). File `.bardo`: JSON leggibile con versione del formato, dati, testo e versioni compresse. Installer Windows per utente, associazione `.bardo`. Verifiche: typecheck, 21 test (modello, esportazioni, importazione), compilazione Rust Linux e Windows, prova in browser con dati finti.
