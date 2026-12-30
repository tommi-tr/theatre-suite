# 03 — Sicurezza e installazione

Aggiornato il 23 dicembre 2026 (launcher: versioni dal sito). Obiettivo: poter installare la suite su qualsiasi computer, anche quelli condivisi dei teatri con software di luci e audio già presenti, **senza rischio di danneggiare nulla**. Le indicazioni qui sotto sono il comportamento predefinito: se una funzione richiede di fare diversamente, si propone, si spiega il motivo e si chiede l'ok, senza bloccarsi a priori.

## Sistemi supportati
- **Windows 10 e 11** (tutta la suite, Granvelo e Cue compresi). Su Windows 10 serve il componente Microsoft WebView2: l'installer lo installa se manca. Si può valutare di includerlo nell'installer per i computer senza internet.
- **macOS 13 o successivo**, Intel e Apple silicon (dal 23/12/2026, tutta la suite). Diaframma: volume e uscita degli altri programmi in Prove richiedono macOS 14.2.

### Le app per Mac
- **Senza account Apple** (99 $ l'anno): firma "ad hoc", gratuita, che non basta a macOS per fidarsi. Il **launcher** si apre la prima volta da Impostazioni di Sistema → Privacy e sicurezza → **Apri comunque** (guida sul sito: "Primo avvio su Mac"); le altre app, installate dal launcher, si aprono subito.
- Il launcher installa in `/Applications` se può scriverci, altrimenti in `~/Applications`; disinstallare sposta l'app nel Cestino. Controlla sempre lo SHA-256.
- File di un rilascio: `<Prodotto>_<v>_universal.dmg` (per chi scarica dal sito) e `<Prodotto>_<v>_universal.app.tar.gz` (per il launcher). Li prepara `tools/mac/pack.sh` nella CI, che controlla anche firma, processori e primo avvio.
- `tools/mac/config.mjs` scrive `Info.plist`, `tauri.macos.conf.json` e i testi dei permessi di ogni app partendo dalla configurazione normale; la CI si ferma se non sono aggiornati.
- I permessi (rete locale, automazione, audio di sistema, telecamera) li chiede macOS quando servono, con la spiegazione in italiano. **A ogni versione nuova macOS può chiederli di nuovo**: con la firma ad hoc ogni versione è un programma diverso.

## Installazione
- Di norma installazione **per utente**, senza diritti di amministratore. Valutare anche una versione "portable" che non si installa.
- Oggi il launcher e ogni app hanno il proprio installer (`*-setup.exe`); le app si installano e si aggiornano anche **dal launcher** (vedi 07). Le altre modalità (installer unico, portable) sono ancora da decidere.
- Di norma tutto resta nella cartella dell'app e nella sua cartella dati. Niente file in cartelle di sistema, servizi, programmi in avvio automatico o componenti condivisi con altri software, salvo scelta esplicita dell'utente e chiaramente spiegata.
- Associazioni di file: solo le estensioni delle app della suite, mai quelle comuni (.mp3, .pdf, .txt…) e **mai estensioni già usate da altri programmi** (per questo Cue usa `.tcue` e non `.cue`, che è dei file immagine dei CD).
- Disinstallazione pulita (dalle impostazioni di Windows o dal launcher), senza toccare i file creati dall'utente né le impostazioni dell'app.
- **Driver**: nessuna app installa driver. Per l'hardware (per esempio il cavo USB-DMX di Granvelo e Cue) si usano quelli che il sistema ha già; se ne servisse uno, si spiega e si chiede. Il pedale di Cue (Arduino che fa da tastiera USB) non richiede driver.

## Durante l'uso
- Le app scrivono nella propria cartella dati e dove l'utente sceglie di salvare. Il launcher non tocca i file dell'utente.
- **Aggiornamenti: il launcher può controllare una volta a settimana (a ogni apertura per chi ha acceso le versioni Beta) se esistono nuove versioni, ma non scarica e non installa mai nulla da solo.** Scarica e installa (un'app, una versione precedente, o se stesso) **solo quando l'utente preme Installa/Aggiorna e conferma**, con in chiaro cosa verrà sostituito e chiuso. Quando installare lo decide l'utente (durante uno spettacolo un aggiornamento a sorpresa sarebbe un rischio); "Resta su questa versione" blocca le proposte. Il controllo parte solo dopo un avviso mostrato al primo avvio, si può spegnere in qualsiasi momento, e se manca internet non fa nulla. Le app non controllano gli aggiornamenti per conto loro.
- Niente che possa entrare in conflitto con altri programmi: scorciatoie globali, porte di rete (OSC, MIDI…), dispositivi collegati (come l'uscita DMX) e comunicazioni tra app o con altri dispositivi sono disattivati finché l'utente non li attiva. In particolare **Granvelo e Cue non mandano nulla al cavo DMX finché non si preme "Connetti"**.
- **Rete di Cue (primario e secondario)**: spenta finché l'utente non attiva il collegamento; parla solo con il computer abbinato (codice a 6 cifre, messaggi firmati) e solo sulla rete locale (cavo diretto; Wi-Fi di riserva spento di default). La prima volta Windows chiede il permesso del firewall: Cue spiega prima cosa succede e perché, e non modifica il firewall da solo. Nessun dato esce dalla rete locale.
- **Sospensione**: mentre Cue è aperto chiede a Windows di non sospendere il computer né spegnere lo schermo (richiesta temporanea che finisce alla chiusura, nessuna impostazione cambiata). Le impostazioni di Windows (Non disturbare, aggiornamenti, alimentazione) non si toccano: la lista di controllo di Cue le ricorda all'utente.
- **PowerPoint** (Cue): il comando dal vivo usa PowerPoint già installato, solo quando l'utente lo collega; l'importazione delle diapositive come immagini non lo richiede aperto in scena.
- Un file danneggiato non deve mandare in crash l'app.
- Permessi minimi necessari per ciò che l'app fa.

## Privacy
Nessun dato lascia il computer senza una scelta esplicita dell'utente. Le uniche richieste in rete del launcher sono: il controllo settimanale delle versioni, o a ogni apertura con le Beta accese (sola lettura dell'elenco delle versioni dal sito, o da GitHub se il sito non risponde; nessun dato viene inviato; l'utente lo accetta al primo avvio e può spegnerlo) e il download di un installer quando l'utente lo chiede. L'installer si scarica in https solo dal sito della suite o dalla repository ufficiale su GitHub, all'indirizzo esatto previsto per quell'app e quella versione; si installa **solo se lo SHA-256 dell'elenco corrisponde** e si conserva per reinstallarlo senza internet. L'elenco viene dallo stesso sito: protegge da file rovinati o sostituiti per strada, non da un sito compromesso (per quello servirebbe la firma, qui sotto). Diaframma (telefono) e Cue (secondario) comunicano solo sulla rete locale e solo dopo che l'utente li ha attivati.

## Firma digitale (da decidere più avanti)
Senza firma, al primo avvio Windows mostra "Windows ha protetto il PC" (Ulteriori informazioni → Esegui comunque). Si può partire senza firma, spiegando agli utenti come procedere, e valutare dopo i costi.

## Prima di ogni rilascio
- Installazione e disinstallazione provate su un Windows "pulito" senza diritti di amministratore.
- Funzionamento senza internet.
- **Dopo la prima pubblicazione della suite**: apertura dei file creati con la versione precedente. **Fino ad allora non c'è retrocompatibilità dei file** (vedi la regola in 00): ogni app legge solo il formato attuale e rifiuta gli altri con un messaggio chiaro.
- Aprire un'app senza il launcher installato non deve dare errori.
