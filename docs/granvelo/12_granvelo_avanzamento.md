# 12 — Granvelo: cosa è stato realizzato e come provarlo (0.10.0)

`10_granvelo.md` resta la **specifica** (cos'è, design approvato, simboli, hardware, fasi 0 e 1, prova del cavo). Questo documento dice **cosa esiste davvero nella 0.10.0**, le scelte prese costruendo, cosa resta e come provare. (La fusione di 12 dentro 10 è stata lasciata perdere apposta: specifica e realizzato restano due documenti corti.)

## Stato
**Granvelo 0.10.0** (memorie dinamiche e sei pagine, qui sotto): in preparazione, uscirà come Beta per Windows. L'ultima pubblicata è la **0.9.3** (stabile **solo per Windows**, il Mac è fermo alla 0.7.0 e riprende dopo le prossime novità, per scelta di Tommaso). Prima: 0.9.2, 0.9.1 e 0.9.0, Beta provate da Tommaso su Windows. Storia: 0.6.0 sul ramo `granvelo-dev`. **Tutte le fasi (D, 0–5) sono fatte.** 356 test dell'interfaccia verdi in locale. Formato `.granvelo` **1**, mai cambiato. Provata dall'utente su Windows reale e con il cavo USB-DMX (dicembre 2026).

## Novità della 0.10.0: memorie dinamiche (30/12/2026; provate nel browser con l'uscita simulata, non su Windows, né con luci o musica vere)
- **Che cosa sono**: una memoria con un codice che fa muovere le luci da sole. A sinistra dell'`=` le luci (`light(1-4)`, `group("Fronte")`, `all`) o gli indirizzi (`dmx(1-16)`), a destra una funzione o una formula: `light(1,2,3,4) = lightning(speed=0.9, color=#fffcf5)`. Il codice è **della memoria intera**, non della singola luce (Banco → Memorie → **Nuova dinamica**) e vince sui valori dei canali DMX; le luci che non nomina restano come sono nella memoria.
- **Il linguaggio** è in `packages/light-code`, unico per Granvelo, Cue e sito: funzioni pronte (`library.ts`), manuale (`guide.ts`), messaggi in italiano e inglese. Una funzione nuova si aggiunge lì e compare da sola nell'editor, nel manuale e sul sito. Il codice diventa un elenco di conti che il motore (`crates/dmx-engine/src/fx.rs`) rifà a ogni fotogramma: niente dipende dall'interfaccia, che può anche bloccarsi. `vectors.json` controlla che i due calcoli diano gli stessi valori. Tempo misurato qui: l'effetto più pesante su 512 canali, 34 microsecondi su 25.000 disponibili a fotogramma.
- **La finestra del codice** (`src/modes/code/`): suggerimenti mentre si scrive, errori con riga e proposta, funzioni pronte con un clic, manuale a fianco, "Fallo scrivere a un'AI" (copia istruzioni ed elenco delle luci). L'anteprima si muove da sola; il palco vero solo con "Prova sul palco".
- **Musica** (`crates/sound-listen`): `listen` segue ciò che suona sul computer, o un microfono scelto in Connessioni → Musica. Si ascolta solo quando una memoria in scena lo chiede; niente viene registrato.
- **Suonate dal vivo, con controller, tastiera o mouse** (`packages/light-code/src/pad.ts`, `crates/dmx-engine/src/pad.rs`): otto funzioni (`knob`, `strike`, `flash`, `hold`, `toggle`, `next`, `tap`, `follow`). Ognuna ha già un tasto del controller e una lettera (`strike` = ○ o J, `hold` = □ o G, `toggle` = △ o H); se ne scrivono altri tra parentesi quadre: `strike([circle, k, click])`. Le lettere sono sempre della tastiera, le frecce valgono come una levetta, il mouse si trascina sul palco disegnato nel Banco. L'interfaccia manda al motore solo lo stato quando cambia (`dmx_pad`; tastiera e mouse in `show-files/granvelo/liveKeys.ts`), il resto lo ricorda il motore per ogni effetto. Finché la memoria è sul palco, tasti, lettere e levette che il codice nomina non danno il loro solito comando; **GO ed Emergenza restano sempre tali**. In Cue valgono controller, lettere e frecce, non il mouse.
- **Seguipersona** (`follow()`, `aim.ts` / `aim.rs`): la levetta destra, le frecce o il mouse spostano un punto sul pavimento e tutte le teste mobili nominate lo guardano, ognuna secondo la sua taratura; parte da dove guarda la prima. Una testa non tarata dà un avviso. Con le luci fisse accende quelle più vicine al punto. La levetta destra nel Banco (testa selezionata) resta com'era.
- **57 funzioni** (erano 84): tolte quelle che si userebbero di rado, chiesto da Tommaso.
- **Regole**: la stessa memoria dinamica due volte di seguito continua senza ripartire; l'emergenza con una memoria dinamica sta ferma nel momento più luminoso; lo strobo non supera 20 lampi al secondo e avvisa per l'epilessia; le dissolvenze valgono anche tra effetti; Main, Gruppi, Blackout e FTB comandano anche gli effetti.
- **Nel file**: il campo `code` della memoria, formato ancora 1. Granvelo 0.9.3 e Cue 0.8.0 non lo conoscono: mostrano la memoria ferma.
- **Da provare**: Windows; luci vere (fulmini, strobo, fuoco, semaforo); `disco(listen)` con la musica del computer e con il microfono; una dissolvenza tra due memorie dinamiche; una memoria suonata con un controller vero e con la tastiera (`strike()`, `fire(speed=knob())`), in Granvelo e in Cue; `follow()` con una testa mobile vera, tarata; lo stesso file in Cue 0.9.0.

## Le sei pagine, nella 0.10.0 (30/12/2026; provata nel browser con l'uscita simulata, non su Windows né con luci vere)
- **Sei pagine in alto al posto di Allestimento · Banco · Show**: Palco, Luci, DMX, Banco, Sequenza, Show (Ctrl 1–6). Sono fasi, non passi obbligati: ciò che si cambia in una vale in tutte. In alto restano solo i pulsanti sempre attivi. Un punto ambra su DMX avvisa di luci senza indirizzo o in conflitto.
- **Connessioni** (in alto a sinistra) è una **pagina** come le altre, non una finestra (`modes/ConnectionsMode.tsx`): a sinistra cavo DMX, telefono, controller e musica con il loro stato, a destra tutto ciò che serve per collegarli. In alto solo simboli: grigio = niente arriva alle luci (scollegato o simulato), verde = collegato, rosso = problema. Si apre anche senza uno spettacolo; con il Lock no. Si dice sempre "controller"; le marche compaiono solo dove si scelgono i simboli dei tasti e nei passi del Bluetooth.
- **Palco**: colonna a sinistra con misure, americane, scenografia, punti. Le americane nascono e si tolgono solo qui: trascinare una luce non ne crea più. `Canc` elimina ciò che è scelto.
- **Luci**: elenco, aggiunta, posizione (Posiziona / Orienta), gruppi e **Taratura teste**: una vista con l'elenco di quelle da fare (punto ambra finché ne manca una); una puntina le segna nell'elenco delle luci e la apre. Sta qui perché dice com'è montata la testa: cambiando indirizzo resta valida.
- **DMX**: si apre sullo schema luci, accanto la mappa degli indirizzi; "Numera a clic", canali, Controllo luci, stampa. È l'unica pagina dove si vedono e si danno i canali. **Prova questa luce**: i suoi canali come fader, senza toccare le memorie; parte dal primo fader toccato e lasciando la luce o la pagina il palco torna com'era (`LightTest.tsx`, `trialUniverse`).
- **Banco**: sopra l'anteprima si sceglie da dove guardare (pubblico, dall'alto, tutte e due, 3D), Gruppi e Main, e a destra **Dal vivo | Blind** accanto a **Finestra palco dal vivo**. **Copia**: clic sul nome = tutta la luce (solo su luci uguali), clic sulla scritta sotto un fader = solo quello (Ctrl: più di uno, su ogni luce che ha quei canali); poi clic sulle luci di arrivo, Esc finisce (`copy.ts`, `CopyBar.tsx`). A destra **Colore | Punti**: un clic manda lì le teste selezionate.
- **Sequenza**: pagina propria. Una sola sequenza per spettacolo (deciso da Tommaso: per averne altre si copia il file).
- **Show**: Controllo luci e Lock nella riga del GO; Dal vivo | Blind e finestra del palco nella riga del banco.
- **Le memorie seguono le luci** quando si cambia un indirizzo. I file che le ricordavano per canale si convertono all'apertura; i valori su canali che nessuna luce usa si perdono. Tolta l'impostazione "Le memorie ricordano".
- **Da provare**: tutto su Windows; "Prova questa luce" con il cavo e luci vere; uno spettacolo vero già fatto, controllando le memorie dopo l'apertura.

## Novità della 0.9.3 (30/12/2026; nate dalla prova della 0.9.2, provate nel browser)
- **Striscia dello Show**: le schede si spostano tutte di un posto, nello stesso verso, e non si incrociano più. Quando la memoria pronta non è la vicina ("Dall'inizio", una scelta a mano) la striscia resta ferma e la transizione si riempie tra "In onda" e "Pronta". Prima, con la stessa memoria due volte nella striscia, restavano schede vecchie sotto le nuove (`stripStep` in `Nastro.tsx`).
- **Uscire dall'emergenza**: `E` `E` anche per tornare allo spettacolo, scritto sul pulsante rosso. Per 1,5 secondi dopo l'ultima pressione che l'ha accesa `E` non conta: premerlo tante volte di fretta non la spegne.
- **Togliere la selezione** (Banco e Show): un altro clic sulla luce, un clic nel vuoto (tra le schede o sul palco) o `Esc`; un altro clic sul nome del gruppo.
- **Da provare**: controller senza cavo (Tommaso ora non ne ha uno).

## Novità della 0.9.2 (30/12/2026; provate nel browser, con l'uscita simulata e scollegata)
- **La dissolvenza si vede dappertutto**: nel Palco dal vivo anche senza cavo DMX (il motore la calcola comunque), nei cursori del Banco e dello Show, nell'anteprima del Banco e nella memoria "In onda" della striscia. Prima saltavano subito al valore finale. Un cursore mosso a mano durante la dissolvenza resta dove lo si mette.
- **Ordine delle luci**: per numero in tutte le densità, anche Stretto (prima per indirizzo DMX); un test con i numeri della prova di Tommaso lo controlla in ogni densità. Per posizione, apposta, restano l'elenco dell'Allestimento e lo schema luci.
- **Controller senza cavo**: Impostazioni → Controller → "Senza cavo": passi per PlayStation, Xbox, Nintendo e altre marche, e pulsante che apre le impostazioni Bluetooth del computer. Se si spegne durante la serata, l'avviso dice come risvegliarlo.
- Codice: `fadingValues` in `src/model/desk.ts`, `sendFade` in `src/store/output.ts`, comando `open_bluetooth`.
- **Da provare**: un controller vero via Bluetooth su Windows.

## Novità della 0.9.1 (29/12/2026; provate nel browser con controller simulati)
- **GO nello Show da qualsiasi tasto**: dopo "Riconosci i tasti" quelli non chiesti (touchpad, Share, PS) restavano muti. Ora valgono dove li mette il sistema, anche per i riconoscimenti già salvati, e la procedura chiede anche Share e touchpad. Nella barra dello Show il controller dice se aspetta perché davanti c'è un altro programma.
- **Tipi di controller**: Automatico, PlayStation, Xbox, Nintendo (nomi e disegno; i comandi restano nelle stesse posizioni). Per quelli che Windows non conosce due ordini dei tasti già pronti, A e B, e "Riconosci i tasti" per tutti gli altri.
- **○ tenuto**: solo il gruppo della luce, bianco al 100%, e tutto il resto spento. **□ tenuto**: dal minimo al massimo e dal massimo al minimo; da metà al minimo (pan e tilt al centro). Una luce senza Main spenta con □ riprende il suo colore. Su "Punto" sgancia la testa.
- **Istruzioni**: ruota dei colori della levetta sinistra, calcolata con le stesse formule del controller, e come si dà il GO.
- **I miei colori** (Banco, sotto la tavolozza): "Salva questo colore" tiene i livelli esatti della prima luce selezionata nel file dello spettacolo (campo facoltativo `colours`); un clic li ridà, × li toglie, Ctrl Z annulla. Su luci con altri canali di colore: il più vicino possibile.
- **Ordine delle luci**: per numero, sia nelle schede del Banco sia con L1/R1.
- **Taratura sugli angoli del palco**, niente segni a terra (altri posti possibili se un angolo non si vede). Stessi tasti del Banco: GO = è sull'angolo, movimenti fini, luce precedente = angolo precedente, frecce = piccoli movimenti. Appena la testa è conosciuta (di solito dal terzo angolo) la levetta sposta il punto illuminato come nel Banco. Conta che le misure del palco nel disegno siano giuste.
- **Da provare**: controller Xbox, Nintendo e di altre marche veri; taratura e punti con una testa vera. Il Mac si riprende più avanti.

## Novità della 0.9.0 (29/12/2026; provate nel browser con un controller simulato, le finestre anche nell'app compilata su Linux)
- **Finestre vere, da portare su un secondo schermo**: "Istruzioni del controller" e **Palco dal vivo** (pulsante con lo schermo in alto a destra). Ricordano posto e misura; se lo schermo non c'è più tornano su quello principale; si chiudono con Granvelo. Con una di queste in primo piano il controller funziona e nello Show i tasti della tastiera (Spazio = GO) arrivano lo stesso alla finestra principale. Le finestre di dialogo (Impostazioni, taratura, Sequenza…) restano dentro l'app.
- **Palco dal vivo**: ciò che esce davvero, dissolvenze, Blackout ed emergenza compresi; mai il Blind. Con l'uscita DMX non collegata mostra cosa farebbe il Banco e lo dice. Dalla platea, dall'alto, tutte e due, 3D libero; F11 = schermo intero.
- **○ e △**: finché si tengono, anche l'anteprima del Banco fa ciò che fa il palco.
- **□** porta sempre a zero (pan e tilt al centro; su "Punto" sgancia la testa) e non rialza mai un cursore. Prima tornava al valore della memoria.
- **Levetta destra**: sposta il **punto illuminato** come sulla pianta, destra = destra vista dal pubblico, giù = verso il pubblico; fino a 2 m fuori dal palco. Tolte "Inverti destra e sinistra" e "Inverti su e giù". Con un cavo collegato, la prima volta che si muove una testa non tarata un avviso dice che il punto vero può andare altrove.
- **"Riconosci i tasti"** rifatto: ogni pressione faceva ricominciare la procedura, quindi non andava mai avanti. Ora valgono anche i tocchi brevi, si vede cosa arriva dal controller, si può tornare indietro, e levette che tremano o un tasto bloccato non lo fermano. Con più controller elencati da Windows si usa quello su cui si preme.
- **Fumo**: la macchina del fumo in funzione fa una nuvola nell'anteprima (più denso col canale Fumo, più lontano col Ventilatore, verso dove punta) e i fasci si vedono meglio.
- Codice: `src/side/` (finestre: `link.ts` messaggi, `host.tsx` lato principale, `SideApp.tsx`), `src-tauri/src/side.rs`, `src/model/spot.ts`, `src/stage/smoke.ts`, `createPadLearner` in `packages/core/src/gamepad.ts`.
- **Da provare**: su Windows due schermi veri; il controller con la finestra del palco in primo piano, soprattutto sul Mac; una testa vera tarata seguita con la levetta.

## Novità della 0.8.0 (27/12/2026; provate dall'utente su Windows, vedi 0.9.0 per ciò che è cambiato)
- **Controller nel Banco e nello Show, stessi tasti**, senza combinazioni. Si accende in Impostazioni → Controller (spento di base: collegandone uno, un avviso lo propone). Levetta destra = pan e tilt (premuta: movimenti fini); levetta sinistra = ruota dei colori (premuta: bianco ottico, neutro, freddo); ↑↓ muovono il cursore corrente, ←→ lo cambiano; L1/R1 luce, L2/R2 memoria; ✕ GO; △ tenuto = solo quella luce, bianca al 100%; ○ tenuto = il suo gruppo; □ tenuto mezzo secondo = azzera il cursore; Options tenuto mezzo secondo = salva la memoria, le luci lampeggiano due volte.
- **L2/R2**: nel Banco mettono in scena la memoria (con modifiche non salvate chiedono una seconda pressione), dopo l'ultima ne comincia una nuova con le stesse luci; nello Show scelgono la memoria pronta per il GO.
- **Fascia del controller** sopra il banco: luce e cursore correnti, punto a cui è legata la testa, memoria. **Istruzioni** (pulsante ⓘ nella fascia, o nelle Impostazioni): riquadro che resta aperto e si sposta, stampa in un foglio A4 orizzontale, scheda "Controller" sul telefono.
- **Controller non originali**: "Riconosci i tasti" fa premere i tasti uno alla volta e li ricorda per quel modello. Personalizzabili: tasti, velocità delle teste, versi del pan e del tilt, lampeggio, vibrazione. I tasti scelti nella 0.7.0 non si conservano.
- **Punti sul palco** (Allestimento → Punti, tasto P): posti con un nome. Nel Banco, sulla scheda della testa mobile, si sceglie il punto: etichetta piena con il nome = legata, ambra tratteggiata "Sganciata da…" = mossa a mano (si salva così), grigia = libera. Spostando il punto si ricalcolano le teste legate in **tutte le memorie**, con un avviso che dice luci e memorie toccate e chi non ci arriva; Ctrl Z annulla tutto. Vale anche se si sposta la testa o l'americana.
- **Taratura delle teste** (pulsanti "Tara" e "Tarale tutte, una dopo l'altra"): si mettono tre segni sul pavimento, gli stessi per tutte (salvati nello spettacolo), e si punta ogni testa su ciascuno. Granvelo ricava com'è montata quella testa e trova da sola tutti i punti. Un quarto segno è facoltativo. Dopo i primi segni la testa va da sola vicino al successivo; quelle dopo la prima quasi sempre già dal secondo. Dice l'errore tipico e, se le corse di pan e tilt sembrano sbagliate, propone quelle giuste. In simulazione (letture a occhio di 0,5–1°, luce disegnata fino a 40 cm fuori posto): 4–13 cm di errore tipico sul palco. Senza taratura il calcolo si fida del disegno: può mancare il punto anche di molto.
- L'**anteprima del palco** segue il pan e il tilt veri delle teste (prima puntavano sempre dove diceva il disegno).
- File: campi nuovi facoltativi `points`, `headMarks`, `memories[].points`, `fixtures[].head`; formato sempre 1.
- Codice: `packages/show-files/src/granvelo/heads.ts` (geometria e taratura), `src/model/points.ts`, `src/model/looks.ts`, `src/modes/pad/`, `src/modes/setup/PointsPanel.tsx`, `HeadDialog.tsx`.
- **Da provare**: controller vero (originale e non) via USB e Bluetooth, testa mobile vera con la taratura, stampa e telefono veri.

## Novità della 0.7.0 (23/12/2026; provate solo nell'anteprima del browser)
- **Schema luci rifatto**, con l'aspetto di Granvelo (scuro e chiaro, niente foglio bianco né Courier). Un solo disegno al posto di "per americane" e "pianta": contorno del palco, boccascena, fondo, lato del pubblico; americane alla loro profondità con nome, distanza e altezza; un simbolo per famiglia di luce, girato dove punta, con numero sopra e canali DMX sotto; luci a terra e su stativo; scenografia in ombra. Le scritte non si coprono mai: se le luci sono troppo vicine il disegno le allarga e un trattino segna il punto vero; se due americane sono troppo vicine le distanzia; la sala vuota è accorciata (linea spezzata).
- **Uso**: clic seleziona (la stessa selezione delle altre viste, Ctrl o Maiusc per più luci), passando sopra compaiono i dettagli, doppio clic o "Canali DMX" apre la mappa degli indirizzi. Interruttori Indirizzi, Nomi, Colori, Puntamento; rotella per lo zoom, trascinare per spostarsi, "Adatta". La lente mostra il colore che la luce sta facendo.
- **Stampa**: Tutti / Schema / Elenco. Schema in A4 o A3 orizzontale, con Nomi e Puntamento a scelta; in A3 l'elenco sta accanto al disegno se ci sta (circa 46 righe), altrimenti ha il suo foglio A4 verticale. Tutto in inchiostro, leggibile in bianco e nero.
- **Telefono**: lo stesso disegno, con "Tutto" e "Grande".
- **Controller di gioco** finito (Impostazioni → Controller): PlayStation, Xbox e simili, tasti assegnabili. Tasti di allora (cambiati nella 0.8.0): ✕ = GO, ○ = Indietro, □ = Pausa, △ tenuto premuto 1 secondo = Blackout. Funziona solo nello Show, con Granvelo in primo piano, anche con il Lock attivo (come la tastiera); avvisa se il controller si scollega. Vibrazione spenta di base.
- Codice: `src/plot/` (`layout.ts` calcola le posizioni, `PlotDrawing.tsx` disegna per schermo, carta e telefono), `src/lib/pad.ts`, `packages/core/src/gamepad.ts`.
- **Da provare**: controller vero, Windows, stampante vera, telefono vero. A 1024×600 lo schema è piccolo: serve lo zoom.

## Novità della 0.6.3 (12/12/2026, ramo `claude/stoic-ritchie-523zxm`; provate solo nell'anteprima del browser)
- **Fader con il touchpad**: il fader segue le dita (prima era invertito). Il mouse resta com'era. Regola in `packages/ui` (`isTouchpadWheel`), vale per tutte le app.
- **Tasti in Allestimento**: Canc/Backspace elimina le luci selezionate, Ctrl D duplica, Ctrl A tutte, F2 rinomina, Ins o + aggiunge, Esc deseleziona, M/O/G strumenti (Sposta, Orienta, Scenografia), 1/2/3 Palco/Mappa/Schema. Suggerimento sotto il palco.
- **Proprietà della luce a schede** (Luce · Posizione · Canali · Gruppi): la scheda resta la stessa passando da una luce all'altra. La scheda Gruppi spunta in quali gruppi stanno le luci selezionate.
- **Gruppi**: finestra "Gruppi" (matita accanto ai fader dei gruppi) con una tabella luci × gruppi, nomi modificabili, metti/togli le luci selezionate, tutte/nessuna, elimina. Nel Banco e nello Show **Gruppi** e **Main** si mostrano e nascondono separatamente.
- **Blind** parte anche sulla memoria in scena: il palco non cambia; all'uscita, se la memoria è cambiata, chiede "Portare le modifiche in scena?" (dissolvenza con il crossfade predefinito).
- **Teste mobili al buio**: con "Muovi al buio" una testa mobile accesa prima e dopo **si abbassa, si sposta e risale** (prima metà del tempo giù, posizioni a metà, seconda metà su; durata invariata). Nella finestra Sequenza, per ogni transizione, si scelgono le teste che **restano accese** e si muovono a vista. Stessa regola nel motore Rust e in TypeScript (vettori condivisi).
- **Memorie saltate**: togliere una memoria dalla sequenza non la sposta più in fondo: resta al suo posto, segnata "saltata", e il GO la salta (come una diapositiva nascosta). Switch "Conta le saltate nella numerazione" nella finestra Sequenza. Campi nuovi del file: `skip` (id saltati) e `settings.countSkipped`.
- **"Parte da sola"** cambia significato: si spunta sulla memoria che parte senza GO quando la precedente è finita (prima si spuntava sulla precedente). Anche Cue legge così.
- **Show**: con Emergenza, Blackout o Fade to black la fascia in alto ha al centro un grande pulsante rosso per tornare allo spettacolo. Il pulsante del Controllo luci ha la scritta.
- **Controllo luci**: nel riepilogo si colora solo il riquadro che dice qualcosa (rosso con guasti, giallo con luci non controllate, verde se funzionano tutte).
- **Test di affidabilità**: resta su "Test in corso…" almeno un secondo, poi mostra il rapporto con l'ora e il bordo del colore dell'esito (prima durava pochi millisecondi e sembrava non partire).

## Novità di dicembre 2026 (0.6.2, unite in main; provate su Windows e con il cavo)
- **Schema luci**: prima versione, sostituita nella 0.7.0 (vedi sopra).
- **Telefono** (pulsante col telefono in alto, come in Diaframma): pagina sul Wi-Fi locale (porta 47813, QR e codice di accesso) con Banco (cursori di ogni luce, gruppi, Grand Master, GO / Indietro / Pausa), mappa DMX e schema luci. I cursori muovono le luci solo con Banco o Show aperti, mai con Lock o emergenza. Codice: `src/lib/phone.ts`, `src-tauri/src/remote/`.
- **Banco**: altezza del banco regolabile (barra trascinabile, anche nello Show), pianta accanto alla vista frontale, pulsante Sequenza, "Gruppi e Main" mostra/nascondi; con più luci selezionate, cambiare un canale in una lo cambia nelle altre (stesso canale per funzione).
- **Show**: banchi No · Gruppi · Compatto (senza numero sotto il cursore) · Stretto (tutti i canali, spazio minimo) · Esteso; pulsante **Dall'inizio** accanto a GO, Indietro, Pausa.
- **Sequenza e transizioni**: si riordina trascinando il numero a sinistra; il testo spiega che salita = discesa è un crossfade.
- **Emergenza**: "Tutte le luci rosse o bianche al massimo" (chi può fare il rosso va rosso, le altre bianco).
- **Tipi nuovi**: Lampadina dimmerabile (1 canale, sorgente puntiforme in scena) e Lampadina on/off (il cursore va solo a 0 o al massimo).
- **Palco 3D**: assi X Y Z in un angolo che girano col palco; tenendo premuto X, Y o Z mentre si sposta o si orienta una luce quella coordinata resta ferma.
- **Controller PlayStation**: prima versione, completata nella 0.7.0.

## Allestimento (fasi 1, 2 e 5; ora diviso nelle pagine Palco, Luci e DMX)
- Elenco luci per posizione, proprietà, indirizzi con conflitti in ambra, **Numera a clic**, mappa dei 512 canali, Controllo luci.
- **Palco 3D** (three.js 0.187.0, caricato solo quando serve, ridisegnato solo quando cambia qualcosa) con viste Prospettiva / Pianta / Frontale; ripiego 2D automatico senza WebGL. Il palco è sempre scuro.
- Strumenti **Sposta** (luci e, dalla 0.6.0, **americane**: un passo di Annulla per trascinamento), **Orienta**, **Scenografia**. **Selezione a riquadro**: Maiusc o Ctrl + trascina nel 3D, trascina e basta nel 2D.
- Soglie del trascinamento: sotto 0,5 m la luce va a terra; zona alta da max(2 m, 60% dell'altezza): un'americana entro 0,6 m di profondità e 1 m di altezza la aggancia, altrimenti resta fluttuante (le americane si creano nella pagina Palco).
- **Scenografia per memoria**: Scenografia → "Scenografia di una memoria": i pezzi entrano, escono e si spostano memoria per memoria (il formato 1 lo prevedeva già). Si modifica in Allestimento, non dal Banco.
- **Stampe per gli elettricisti** (pulsante "Stampa" e File → Stampa…): anteprima con Tutti / Schema / Elenco (dettaglio nelle novità della 0.7.0), stampa di sistema ("Microsoft Print to PDF" per il PDF).
- **Dettaglio dell'anteprima**: Essenziale, Media, **Alta** (ombre della scenografia, fasci come nel fumo, alogeni più caldi quando si abbassano), **Automatica** (misura breve: al massimo 30 immagini o 2,5 s, su un palco di prova; sceglie il livello, lo salva sul computer, "Misura di nuovo" nelle Impostazioni).

## Banco (fase 3, rifinito nella 5)
- Vista frontale che segue i cursori; una scheda per luce con un cursore per canale; gruppi e Grand Master; memoria in scena con "modificata, non salvata" (Salva / Salva come nuova / Ripristina); selettore colore; elenco delle memorie **nell'ordine dello spettacolo**, con i pulsanti prima / dopo.
- Cursori: trascinamento, rotella (Maiusc = fine), valore digitabile, frecce; 0–255 o %.
- **Blind** (pulsante, Ctrl B, fascia blu, Esc): nulla va all'uscita. Cambiando modalità si esce da Blind in modo pulito (chiede se salvare).
- Entrando nel Banco i cursori partono da ciò che è davvero in scena. Caricare una memoria sopra i cursori alzati del "banco libero" chiede conferma.
- Annulla proprio del banco (movimenti raggruppati in 1,2 s). I gruppi li applica l'interfaccia, il Grand Master solo il motore.

## Show (fase 4)
- **Nastro**: IN ONDA (verde) · riquadro della transizione che si riempie · PRONTA (ambra) · le successive. **GO** (Spazio), **Indietro** (Backspace), **Pausa** (P). "Sequenza" per ordine e transizioni (crossfade, salita e discesa, ritardo, parte da sola, teste mobili al buio).
- Banco **No · Mini · Compatto · Esteso** su una riga propria. Barra in basso: Memoria N di M, durata della serata, **Blackout `B`**, **Fade to black `F`**, **Emergenza `E E`**.
- **Lock** (Ctrl L esatto; Ctrl+Maiusc+L è "Torna al launcher"): restano GO, Indietro, Pausa, Blackout, FTB, Emergenza, Ctrl S e Connetti.
- **Blind in Show** lavora sulla memoria pronta. **Controllo luci** dallo Show.
- **Test di affidabilità** (Impostazioni → Test): fa girare tutta la sequenza senza uscita e dà un rapporto a parole.
- Codice: `src/model/show.ts` (macchina a stati pura), `src/store/show.ts`, `src/model/sequence.ts`, `src/model/reliability.ts`. Le dissolvenze le calcola il motore Rust (non toccato nelle fasi 4 e 5): finiscono anche se l'interfaccia si blocca. Tabella delle scorciatoie in `README.md`.

### Scelte prese dove la specifica taceva
- **Indietro**: va alla memoria prima di quella in onda, con i tempi di quella memoria, mai "parte da sola"; sulla prima non fa nulla.
- **Parte da sola**: si legge alla fine della dissolvenza (toglierla sulla memoria in onda ferma la catena); continua anche se si passa al Banco.
- **Emergenza**: la memoria scelta va in scena com'è (gruppi e Grand Master non la abbassano); finché è attiva rifiuta GO, Indietro, Pausa, Blackout, FTB e il cambio di modalità, e il banco è spento; si esce con "Torna allo spettacolo" (dissolvenza con il crossfade predefinito).
- **GO senza uscita collegata**: lo spettacolo avanza lo stesso, con un avviso.
- **Cursore mosso durante una dissolvenza**: la dissolvenza prosegue fino alla sua fine (si perdono solo ritardo e "al buio").
- Impostazioni nuove sul computer: tempo del Fade to black (5 s), banco dello Show (Compatto), livello misurato dell'anteprima.

### Revisione indipendente dello Show (17/11)
Quattro difetti corretti, ognuno con un test: salto del palco muovendo un cursore in dissolvenza; lo stesso nei primi 100 ms dopo il GO; l'Emergenza sostituibile da una modifica al documento; "parte da sola" letta al GO invece che alla fine.

## Limiti noti
- Muovere un cursore con una dissolvenza **in pausa** fa saltare il palco alla fine della dissolvenza.
- Nello Show i cursori mostrano la memoria verso cui si va, non i valori intermedi.
- "Parte da sola" dipende dall'orologio dell'interfaccia (100 ms): può tagliare gli ultimi millisecondi della dissolvenza precedente; non si accumula.
- Durante una dissolvenza il riquadro della transizione tra IN ONDA e PRONTA è nascosto finché non c'è spazio.
- Automatica provata solo con grafica software. Stampe provate solo come PDF di Chromium.
- `model/ops` dipende ancora da `stage/geometry` (entrambi puri).
- **Proposte LightStage bocciate dall'utente (16/11) e non costruite**: "Punta qui", "Trova", taratura delle teste mobili.
- Non decisi: inserimento nel launcher (aprire, creare, installare Granvelo), collegamenti con le altre app.

## Come provare la 0.6.0
1. GitHub → **Actions** → "Granvelo · Windows installer" → ultimo run verde del ramo `granvelo-dev` → in fondo, **Artifacts** → scaricare, scompattare, lanciare `Granvelo_0.6.0_x64-setup.exe` ("Windows ha protetto il PC" → Ulteriori informazioni → Esegui comunque). In alto a destra deve esserci **Granvelo 0.6.0**.
2. "Apri lo spettacolo di prova" (*La locandiera*). **Allestimento**: girare il palco (sinistro gira, destro sposta, rotella zoom); con **Sposta** trascinare una luce e poi un'americana, Ctrl Z; Maiusc + trascina nel vuoto per selezionare più luci; **Scenografia** → scegliere una memoria e togliere o spostare un pezzo.
3. **Stampa** → guardare i fogli → "Stampa…" → "Microsoft Print to PDF".
4. Impostazioni → **Anteprima**: Alta, poi Automatica e "Misura di nuovo". Impostazioni → **Test**: avviare il test di affidabilità e leggere il rapporto.
5. In alto a sinistra **Connetti** → "Usa l'uscita simulata" (o il cavo vero). **Banco**: muovere cursori, gruppi e Grand Master; cliccare una memoria; cambiare un cursore (compare "modificata, non salvata"); Ctrl+clic su un'altra memoria e **Ctrl B** per Blind, Esc.
6. **Show**: Spazio (GO) più volte, P durante una dissolvenza, Backspace; B due volte; F due volte; E due volte e poi "Torna allo spettacolo"; provare No / Mini / Compatto / Esteso; "Sequenza" per cambiare un tempo; **Lock** (Ctrl L) e controllare che il GO funzioni ancora.
7. Salvare, chiudere, riaprire con doppio clic sul file `.granvelo`.
8. **Con il cavo USB-DMX**: la prova del cavo di `10_granvelo.md` ("Come provare la 0.2.0"), soprattutto Impostazioni → Uscita DMX → "Copia i dettagli del cavo"; poi rifare il punto 6 con le luci vere, guardando che prima di Connetti non succeda nulla e che Blind non cambi il palco.
9. Annotare ciò che non è chiaro a prima vista.
