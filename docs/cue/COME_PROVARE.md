# Cue 0.7.0 — Come provare (test globale)

Cue lavora con i file di Diaframma (suono) e Granvelo (luci). Prima di iniziare tieni a portata di mano uno spettacolo con un copione in PDF, un file `.diaframma` con qualche traccia e un file `.granvelo` con qualche memoria (vanno bene quelli di prova).

## 0. Installare
1. Installa Cue 0.7.0 dal launcher (pagina Theatre Suite), oppure da GitHub → **Releases** → `cue-v0.7.0` → `Cue_0.7.0_x64-setup.exe`. Se compare "Windows ha protetto il PC": **Ulteriori informazioni → Esegui comunque**.
2. Aggiorna anche Diaframma, Granvelo e Bardo. **Se usi due computer, Cue 0.7.0 va installato su entrambi.**

## 1. Un solo PC
1. Apri Cue: "Da dove vuoi iniziare?" → **Nuovo spettacolo**, salvalo (Ctrl S) nella cartella dello spettacolo, accanto ai file di Diaframma e Granvelo.
2. **Prepara** → **Carica il copione** → scegli il PDF (o un copione `.bardo`, vedi punto 6). Prova rotella, W/S, ←/→ (zoom); tieni premuto **Ctrl** e scorri: lasciando Ctrl il copione torna dov'era. Premi **K** per una nota: compare la colonna Note a sinistra.
3. A sinistra **File collegati** → aggiungi il `.diaframma` e il `.granvelo`. Nelle schede **Luci** e **Audio** compaiono memorie e tracce: **trascinale sul copione**. Un elemento lasciato vicino a un GO esistente si unisce a quel GO. A destra, nel pannello del GO, prova "Chi lo dà", i tempi (diventano ambra), "Parte da sola".
4. Impostazioni (ingranaggio) → **Uscite**: scegli la scheda audio; per le luci collega l'interfaccia DMX (**chiudi prima Granvelo**: il cavo lo usa un programma alla volta, e Cue te lo dice).
5. **Show**: Spazio = GO, Backspace = Indietro; clic su un GO futuro = diventa standby (non parte). Prova P (pausa), B (blackout), F (fade to black), E E (emergenza), Esc (ferma l'audio), Ctrl L (blocco; si sblocca tenendo premuto). Le linee verde (ultimo GO) e ambra (standby) devono essere in primo piano e le scatole allineate ai pulsanti.
6. **Controlli**: una scheda per uscita con lo stato in parole e un comando in fondo (Prova le luci, Accendi l'uscita, Abbina un computer…), **Prova in silenzio** (prova a secco), lista "Prima del sipario" con una tua voce, **Registro della serata**, **Esporta il rapporto**, **Fine spettacolo**.
7. Chiudi Cue dal Gestore attività durante lo Show e riaprilo: deve proporre **Recupera** e ripartire dallo standby **senza lanciare nulla**; in Controlli il **registro della serata** deve essere tornato com'era.
8. Dai qualche GO e chiudi Cue normalmente (X): deve chiedere "Registro della serata non esportato" con **Annulla · Chiudi senza · Esporta il rapporto**. Dopo un'esportazione non chiede più (finché non arrivano voci nuove).
9. Impostazioni → **Test** → **Avvia il test**: 200 GO in silenzio (luci, audio e proiettore non si muovono, la serata sullo schermo nemmeno). Dimmi il **tempo medio** e il **massimo** che leggi: atteso medio entro 5 ms e massimo entro 50 ms.

## 2. Due istanze sullo stesso PC (prova della rete senza cavo)
1. Trova il programma: clic destro sull'icona di Cue → **Apri percorso file** (di solito `C:\Users\<nome>\AppData\Local\Cue\cue.exe`).
2. Apri **Prompt dei comandi** e scrivi (con il tuo percorso):
   `"C:\Users\<nome>\AppData\Local\Cue\cue.exe" --instance 2`
   poi, in un secondo Prompt, lo stesso con `--instance 3`. Nella barra del titolo vedi "Istanza 2" e "Istanza 3".
3. Nella prima: Impostazioni → **Collegamento** → **Primario** (leggi l'avviso del firewall, poi "Ho capito, attiva"; se Windows chiede, consenti sulle **reti private**). Compare un codice di 6 cifre.
4. Nella seconda: **Secondario** → scegli il primario trovato → scrivi il codice (chi aveva già abbinato i computer con una versione precedente deve rifarlo una volta). Il secondario riceve lo spettacolo ("Spettacolo ricevuto dal primario").
5. Prova: GO da entrambi; tieni premuto **C** su uno (prenotazione blu, l'altro vede "Prenotato…" con la linea grigia); "Togli i comandi" sul primario; "Non disponibile" sul secondario (velo blu, si torna tenendo premuto); chat; chiudi il primario → il secondario diventa rosso "Il primario non risponde".
6. **Premuti insieme** (servono due mani o due persone): premi **P** (o B, o E E) sui due computer nello stesso istante: la pausa (il blackout, l'emergenza) deve restare **attiva**, non annullarsi. Premi **Backspace** insieme: si torna indietro **di un solo GO**. Premi **Spazio** insieme: parte **un solo GO** e chi arriva secondo legge "Quel GO è già partito".

## 3. Due PC con il cavo Ethernet
1. Collega i due PC con un cavo Ethernet diretto (nessuno switch). Aspetta circa un minuto: Windows dà indirizzi automatici 169.254.x.x.
2. Installa Cue su entrambi, apri lo **stesso** spettacolo solo sul primario (il secondario lo riceve).
3. Stessi passi del punto 2 (senza `--instance`). Controlla il bordo verde e "Connesso · x ms". Stacca il cavo: bordo e pannello rossi "Scollegato da…", il primario continua normalmente; riattacca: torna verde. Tieni premuto **C** sul secondario e stacca il cavo: la prenotazione decade subito e il primario può dare il GO. Se hai il Wi-Fi su entrambi, prova "Wi-Fi di riserva" (ambra "Ora su Wi-Fi di riserva" quando stacchi il cavo).

## 4. Controller PlayStation
1. Collega il controller con il cavo USB (o via Bluetooth) e premi un tasto qualsiasi. **Controlli** → scheda "Controller PlayStation" → **Prova i tasti**: ogni tasto premuto si accende e dice cosa fa.
2. In **Show**: ✕ = GO, ○ = Indietro, □ = Pausa, ↓/↑ = standby, →/← = pagine. Tieni premuto per circa un secondo: L2 Blackout, R2 Fade to black, Options Emergenza, Share ferma l'audio.
3. Metti il **Lock** (Ctrl L): il controller deve continuare a dare i GO.
4. Apri le Impostazioni: ora ✕ **non** deve dare il GO. Lo stesso se davanti c'è un altro programma.
5. Stacca il cavo durante lo Show: compare una fascia e lo spettacolo continua; riattaccalo e premi un tasto.
6. I tasti si cambiano in Impostazioni → **Controller**. Funziona ancora anche un pedale che manda **F13** (= GO).

## 5. Proiettore
1. Collega il proiettore come **secondo schermo** (Windows: Win P → Estendi).
2. In **Video** prepara qualche immagine e un video MP4, salva `Proiezioni.tvideo` nella cartella dello spettacolo e chiudi Video. In Cue, Prepara → File collegati → **+** → scegli quel file; poi scheda **Video** a sinistra e trascina i passi sul copione.
3. Impostazioni → **Schermi**: scegli il monitor del proiettore, **Apri**, **Griglia di prova**. Passando allo Show gli schermi si aprono da soli. **T** = tappo.
4. **Durante lo Show**: dai due GO con immagini, poi **Indietro** (deve tornare l'immagine di prima); stacca il cavo del proiettore (fascia rossa, i GO continuano) e riattaccalo (l'immagine torna da sola); **E E** e poi "Torna allo spettacolo".
5. **Immagini tolte**: aggiungi un'immagine e salva; toglila e salva; chiudi e riapri lo spettacolo, cambia una cosa qualsiasi e salva: il file `.tcue` torna più piccolo. (Finché Ctrl Z può riportare l'immagine, l'immagine resta nel file.)
6. PowerPoint: consigliato esportare la presentazione in PDF e importarla come immagini; il comando dal vivo (avanti/indietro) richiede PowerPoint installato e aperto.

## 6. Copione di Bardo
1. In Bardo segna qualche parola come **Luce** o **Suono** e salva. In Cue: File → **Carica il copione** → scegli il file `.bardo`.
2. Prepara, a destra → **GO dal copione**: elenco delle luci e dei suoni segnati; quelli con lo stesso nome di una memoria o traccia sono già collegati. Scegli e premi **Aggiungi**.
3. In Bardo cambia una battuta che ha un GO, aggiungine una più in alto, salva. Torna in Cue: fascia "Il copione è cambiato in Bardo" → **Aggiorna il copione**. I GO devono restare sulle loro battute.

## 7. Prova del suono
**Controlli** → Audio → **Prova il suono**: Sinistra deve uscire solo dalla cassa sinistra, Destra solo dalla destra. Poi "Si sente dai lati giusti" spunta la prima voce della lista.

## 8. Scrivere le modifiche nei file
**Fallo con una copia dei file di Diaframma e Granvelo.**
1. In Show, mentre suona una traccia, premi **+** o **−** tre volte (volume); cambia anche il tempo di una luce.
2. **Controlli** → **Fine spettacolo** → **Scrivi nei file di Diaframma e Granvelo**: controlla i valori "adesso → nuovo", scegli, **Scrivi**.
3. Apri i file nelle loro app: i valori devono esserci. Accanto a ogni file la cartella `Nome.versions` contiene la copia di prima.
4. Prova a rifiutare: apri la finestra con l'elenco, salva il file da Diaframma, poi premi Scrivi: Cue deve dire che è cambiato e non scrivere nulla.

## Cosa dirmi
Per ogni punto: funziona / non funziona / strano, con una foto dello schermo se qualcosa non torna. Utilissimi: il ritardo che vedi con il cavo, se i video partono, se il proiettore si apre sullo schermo giusto, se Granvelo e Diaframma si comportano come prima.

## Limiti noti di questa versione
- Mai provato su Windows reale: finestre di sistema, recupero dopo crash, uscita sul secondo schermo, video, PowerPoint, rete vera.
- Se Diaframma o Granvelo sono aperti mentre Cue scrive nei loro file, vanno riaperti i file lì: salvando da lì senza riaprire si riscrivono i valori vecchi.
- Le pagine di un copione di Bardo possono non coincidere con quelle stampate da Bardo (Cue non sillaba).
- La batteria del controller non si vede.
- Il registro della serata sopravvive a un crash (sta nel salvataggio automatico), ma chiudendo Cue normalmente si perde se non lo esporti (Cue lo chiede).
- In rete i messaggi sono firmati, non cifrati: chi è sullo stesso Wi-Fi può leggerli, non cambiarli.
- Se premi C sul primario mentre la prenotazione del secondario sta arrivando (pochi millesimi), può partire un tuo GO: la prenotazione si decide sul primario e lo schermo la mostra un istante dopo.
