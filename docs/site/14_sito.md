# 14 — Sito: download, guide, prove online

## Stato attuale (2 gennaio 2027, sito 0.20.0)
- **0.20.0**: pagina **Licenze** (`/licenze/`, vista `Licenses.astro`), raggiungibile dal piccolo collegamento in fondo a Privacy e condizioni e dalla mappa; un elenco per app a `/licenses/<app>.txt`, generato (`docs/suite/14_licenze.md`). In Privacy: la frase sui caratteri è passata lì, è aggiunto che le parti di altri autori seguono le loro licenze e che cosa fa il componente WebView2 di Microsoft. Nessuna riga nelle Novità, di proposito.
- **0.19.2**: nella guida di Granvelo, in pausa il GO riprende soltanto (deciso da Tommaso; l'app va ancora corretta).
- **0.19.1**: nella guida di Bardo la copia per i reparti è spiegata con più categorie insieme (chiesto da Tommaso), con un avviso finché l'app ne permette una sola.
- **0.19.0**: la **guida completa di Granvelo** a `/app/granvelo/istruzioni/`, quindici capitoli più "Prima di andare in scena" (si stampa), "Qualcosa non va" e "Tasti e parole". Esempi da *Antigone*. Descrive la Beta 0.10.0. Solo in italiano. Idee, indice e schermate: `docs/granvelo/GUIDA.md`.
- **0.18.1**: nelle Novità il launcher 0.8.0.
- **0.18.0**: la **guida completa di Video** a `/app/video/istruzioni/`, dieci capitoli più "Prima di andare in scena" (si stampa), "Qualcosa non va" e "Tasti e parole". Esempi da *Antigone*. Solo in italiano. Idee, indice e schermate: `docs/video/GUIDA.md`.
- **0.17.1**: nel piè di pagina "© 2027 Theatre Suite, di Tommaso Ruscitti. Tutti i diritti riservati." (chiesto da Tommaso).
- **0.17.0**: la **guida completa di Bardo** a `/app/bardo/istruzioni/`, tredici capitoli più "Prima di dare il copione alla compagnia" (si stampa), "Qualcosa non va" e "Tasti e parole". Esempi da *Antigone*. Solo in italiano. Idee, indice e schermate: `docs/bardo/GUIDA.md`.
- **0.16.0**: la **guida completa di Cue** a `/app/cue/istruzioni/`, quattordici capitoli più le tre parti in fondo, solo in italiano. Nella pagina di Cue il secondo computer non è più descritto come riserva. Dettagli in `docs/cue/GUIDA.md`.
- **0.15.3**: sul telefono le schermate larghe delle guide scorrono da sole; prima scorreva di lato tutta la pagina.
- **0.15.2**: base comune per le guide di tutte le app (elenco in `src/guide/registered.ts`, pagina iniziale e avviso inglese uguali per tutte, schermate per app). Chi visita non vede differenze. Come si aggiunge una guida: `16_scrivere_le_guide.md`, "Aggiungere la guida di un'app".
- **0.15.0**: la **guida completa di Diaframma** a `/app/diaframma/istruzioni/`, tredici capitoli più "Prima di andare in scena" (si stampa su un foglio), "Qualcosa non va" e "Tasti e parole". Struttura comune in `layouts/Guide.astro` e `components/Shot.astro`, da riusare per le altre app. Solo in italiano: le pagine senza inglese passano `english` a `Base.astro`, così il pulsante EN porta all'avviso inglese. Dettagli in `docs/diaframma/GUIDA.md`.
- **0.14.0**: titoli diretti e sottotitoli fatti di frasi; tolti i sopratitoli e i ruoli ("Il suono", "I copioni"…), al loro posto la descrizione; le pagine delle app hanno le schermate (`public/screens/<app>-<n>-<lingua>.webp`, testi in `lib/apps.ts` → `shots`) e in fondo le novità dell'app (`lib/news.ts`); le Guide sono divise in "Le app" e "Strumenti in più", con la pagina dell'estensione Chrome di Diaframma (`ChromeExtension.astro`); gli esempi sono di teatro greco e latino (Antigone).
- Le schermate vengono da `/?demo` delle app (ramo `claude/demo-classici`, 1280×800 a 1,25×): si rifanno quando cambia l'interfaccia.
- **0.13.0**: il manuale delle memorie dinamiche ha **57 funzioni** invece di 84 (tolte quelle di rado utili) e quelle dal vivo si suonano con **controller, tastiera o mouse**; `follow` muove le teste mobili.
- **0.12.0**: nel manuale delle memorie dinamiche la parte **"Suonate dal vivo, con il controller"** e le sue funzioni (`knob`, `trigger`, `strike`, `tap`…). Sulla pagina il controller è finto, come la musica. È detto che una memoria dinamica vale per l'intera memoria.
- **0.11.1**: la pagina si chiama **"Memorie dinamiche"** ovunque (titolo, scheda di Granvelo, Guide): lo stesso nome dell'app, così si riconosce. Nessun nome di intelligenze artificiali nei testi (deciso da Tommaso il 31/12).
- **0.11.0**: **manuale delle memorie dinamiche** di Granvelo (`/app/granvelo/memorie-dinamiche/`, vista `DynamicLights.astro`, script `lights.ts`): si scrive da solo da `packages/light-code` (`MANUAL` e `LIBRARY`), quindi una funzione nuova del linguaggio compare qui senza toccare il sito. Riquadro per provare il codice, lampade che si muovono accanto a ogni funzione; quelle che lampeggiano aspettano un clic (`FLASHES`, controllato da un test) e con "riduci movimento" stanno tutte ferme. **Per le AI**: lo stesso manuale come testo in `/app/granvelo/memorie-dinamiche.txt` (e `/en/…`), indicato da `/llms.txt`. In `robots.txt` questi indirizzi sono gli unici permessi mentre il sito è nascosto: un'AI a cui si dà il link deve poterlo leggere; restano `noindex`, quindi non compaiono nei motori di ricerca. La riga in `changes.ts` si aggiunge quando esce la versione di Granvelo; allora si toglie anche "Arriva con la prossima versione" dalla pagina.
- **0.10.5**: Cerca non attacca più le parole (`scripts/search-index.mjs`), i risultati hanno il nome della pagina, il pulsante dice "Cancella" e l'avviso di ricerca non disponibile è per chi visita.
- **0.10.4**: testi di Granvelo riscritti secondo il percorso dell'app (palco, luci, indirizzi, banco, sequenza, show). La riga in `changes.ts` si aggiunge quando esce la versione a sei pagine.
- **0.10.3**: tutte le pagine hanno la stessa larghezza; dove c'è molto testo sta in due colonne, con righe corte.
- **0.10.0**: **una sola pagina per scaricare e installare** (`/scarica/`: larga come le altre pagine; titolo e biglietto affiancati, poi tre passi; gli avvisi di Windows e Mac si aprono a richiesta, `#windows` e `#mac`, componente `InstallSteps.astro`). Le tre guide di installazione non hanno più pagine proprie (i vecchi indirizzi rimandano qui, `vercel.json`); "Guide" elenca solo le istruzioni delle app; dalla home è tolta la sezione con le guide. **Tema chiaro e scuro**: segue il computer, il pulsante accanto a IT/EN cambia e ricorda la scelta (`public/theme.js`, file esterno per le pagine con CSP). Sottotitoli larghi 34em (circa 70 caratteri). **SEO**: `sitemap.xml` (vuota finché `HIDDEN`), canonical e hreflang completi, anteprima per i link (`public/og.png`), dati strutturati su home e Domande, `noindex` sulle pagine vuote o di servizio.
- **0.9.1**: nella home la sezione delle prove è tre righe di testo semplice accanto alla tabella in un riquadro bianco. Piè di pagina senza la riga sui caratteri. **Statistiche** (volute dall'utente il 30/12): Vercel Web Analytics, senza cookie, da `src/scripts/visits.ts`; manda solo l'indirizzo della pagina (via ciò che segue `?` e `#`) e **non si carica mai nelle pagine `tool`** (sessioni di prove: il link è una chiave). Lo dice la pagina Privacy.
- **Caratteri**: stanno nel sito, niente chiamate a servizi esterni. Le licenze sono nella pagina `/licenze/` (il vecchio `/licenses/fonts.txt` rimanda lì).
- **0.9.0, prove online più immediate**: l'attore trova personaggi e date nella stessa pagina e non scrive il nome (vale il personaggio; un soprannome serve solo se il personaggio è già preso, se non ne ha uno o se la sessione non ha personaggi). Le risposte sono una tabella compatta con le persone sulle righe e le date sulle colonne, come Xoyondo (`grid.tsx`). Le date si aggiungono toccando il calendario (`month.tsx`). Dopo la creazione non si va avanti finché il link non è stato mandato, scaricato o copiato (`keep.tsx`). Ogni scena nuova dura 60 minuti, anche dal copione di Bardo. L'avviso sui dati compare solo dove si scrive; "Che cosa conserviamo" una volta per pagina.
- **Esempio** (`/prove/esempio/`, `example.tsx`): le pagine vere con dieci persone inventate; tutto resta nella memoria della pagina. Se cambia una risposta del server, va cambiata anche lì.
- **Neon è collegato** (30/12): il sito vero risponde che l'archivio è attivo e la pulizia gira. Manca una sessione vera con due telefoni.
- **0.8.1**: nella home, accanto ai tre passi delle prove, torna il disegno con le risposte (sì, forse, no): Tommaso lo trova utile.
- **0.8.0**: l'archivio delle prove online è **Neon** (Postgres), non più Redis. Ogni notte il sito cancella da solo le sessioni scadute e i contatori (`/api/prove/clean/`); una sessione scaduta è invisibile già prima. Provato qui con un Postgres vero, compresi molti che rispondono nello stesso istante; **non ancora con Neon vero**, che va collegato.
- **0.7.2**: sito più essenziale. Menu: Scarica, Guide, Domande, più "Organizza le prove" con un bordo leggero; Novità sta solo nel piè di pagina e nella mappa; nella home un solo pulsante "Scarica" che porta a `/scarica/`, e le prove sono una sezione come le altre; nella pagina di un'app due riquadri, installazione e istruzioni.
- **0.7.1**: tolta Cantinella; nelle prove online un avviso sempre visibile (creazione, chi organizza, attori) chiede solo nomi o soprannomi e niente dati personali; responsabile dei dati nella pagina Privacy: Tommaso Ruscitti. Il contatto si aggiunge alla release pubblica (`docs/da-fare.md`).
- **0.7.0**: dal sito si scarica **solo il launcher**; un solo avviso per il primo avvio su Windows e Mac; "Organizza le prove" è un pulsante a parte nel menu; Novità mostra la storia di ogni app anche con i download spenti; tolta la guida "Il tuo primo spettacolo". Provato qui: tipi, test, prove online dall'inizio alla fine, collegamenti di tutte le pagine, schermate da computer e da telefono.
- **Fatto**: prove online (`/prove/`), elenco delle versioni e download attraverso il sito (`/api/releases.json`, `/api/download/…`), pagine pronte per Windows e Mac, home, novità, privacy e FAQ aggiornate, prove automatiche in CI.
- **Online solo come prova (30/12)**: progetto Vercel senza dominio, `https://theatre-suite.vercel.app/` (Root Directory `apps/site`). Mancano ancora `GITHUB_RELEASES_TOKEN`, il deploy hook e il dominio: i passi, clic per clic, sono in "Mettere online il sito". `HIDDEN = true` e `DOWNLOADS_ENABLED = false` restano come prima. Il progetto di prova si può tenere: il dominio definitivo si aggiunge allo stesso progetto (Settings → Domains).
- **Da provare**: tutto su Vercel vero (pulizia notturna, download da repository privata), un iPhone e un Android veri, un file `.bardo` di uno spettacolo vero, lettore di schermo.
- **Limiti**: 150 date, 250 scene, 80 persone per sessione (`LIMITS` in `src/lib/prove/model.ts`); nessun recupero se si perde il link di chi organizza; nessun avviso automatico (il messaggio si copia nel gruppo). Se due persone hanno lo stesso personaggio ne basta una.

## Obiettivo
Un sito da cui scaricare gli installer (.exe) e dove trovare guide, istruzioni, consigli e FAQ della Theatre Suite. Vive in un sottodominio di `tomru.it`: **`suite.tomru.it` è provvisorio** (l'indirizzo sta in `SITE_URL`, `apps/site/src/config.ts`; l'utente pensa che non sarà questo il nome). Gratuito da gestire, spostabile altrove senza riscrivere nulla.

## Decisioni
- **Piattaforme**: GitHub = codice e **rilasci con gli installer**; Vercel = pubblica il sito e fa da tramite per le versioni (il launcher le legge dal sito); DNS probabilmente Aruba (**da verificare**). Basta **un record CNAME**. Gli installer non stanno su Vercel.
- **Vercel Hobby** va bene finché la suite è gratuita. Se diventasse a pagamento: sito di una srl dell'utente, sempre sotto `tomru.it`.
- **Nascosto**: `HIDDEN = true` (noindex + robots.txt che vieta tutto tranne il manuale delle memorie dinamiche), nessun link da `tomru.it` né dalle app. Aprirlo = **prima pubblicazione**: lo decide l'utente (`HIDDEN = false`); da allora i formati attuali diventano la versione 1 pubblica (vedi 00).
- **Interruttore dei download (11/12)**: il sito può andare online prima della prima release. Con `DOWNLOADS_ENABLED = false` (in `config.ts`) i pulsanti "Scarica per Windows" e "Scarica per Mac" ci sono ma non fanno nulla (sono `<button aria-disabled>`, senza link), nelle pagine non resta nessun link agli installer né alle pagine dei rilasci di GitHub, e in Scarica compare l'avviso "I download non sono ancora aperti" (`DownloadsNotice.astro`, testi in `i18n.ts`). Per riaccendere: `true` e commit; Vercel ricostruisce da solo. **Gli .exe restano comunque pubblici nei rilasci di GitHub** (repository pubblico) e il launcher continua a leggerli: l'interruttore nasconde solo i link del sito. Resta indipendente da `HIDDEN` (che governa i motori di ricerca e la "prima pubblicazione").
- **Tecnologia**: Astro 7 (niente Starlight), Pagefind per la ricerca (due lingue, indice per lingua), in `apps/site`. Pagine statiche; solo gli indirizzi sotto `/api/` girano a richiesta, come unica funzione Vercel (adattatore `@astrojs/vercel`, regione Francoforte). JavaScript per ricerca, finestra sulla home e prove online (Preact).
- **Stile "Programma di sala"** (chiaro, editoriale). Scartati A "Sipario" e C "Guide prima di tutto". Anteprima: https://claude.ai/artifact/MdpVAvZuwTgzdByFessu2G.
- **Testi dell'anteprima da non cambiare senza richiesta**: "Personaggi e interpreti", "Dietro le quinte", "Domande dal pubblico", "Ingresso libero".
- **Colori e caratteri**: `packages/ui/src/tokens.css` condiviso con le app. **I loghi sono ripetuti** in `apps/site/src/lib/apps.ts`: se cambiano in 02, cambiarli anche lì.
- **Due lingue**: italiano in `/`, inglese in `/en/`, pulsante IT/EN in alto a destra. Struttura: `src/views/*.astro` (una per pagina, prop `lang`), `src/pages/` e `src/pages/en/` sono solo involucri; testi condivisi in `src/i18n.ts`, apps in `apps.ts` (campo `en`), FAQ in `faq.ts`, passi di installazione in `InstallSteps.astro`. **Ogni testo nuovo va scritto nelle due lingue.**
- **Download** (30/12): solo il launcher. Niente più download delle singole app né dell'estensione Chrome (la apre Diaframma dalle Impostazioni). Gli indirizzi `/api/download/` restano: servono al launcher. Titolo "Le app si installano dal launcher." **Niente più impronte SHA-256 né guida di controllo** (tolte il 4/12: l'utente le considera per pochi). Versioni e link letti alla build dai rilasci (tag `<app>-v<versione>`), con ultimo elenco salvato in `src/data/releases.json`.
- **Biglietto**: largo (max 580 px), a destra i loghi delle app in colonna, senza bordo. Nella home ha un solo pulsante, "Scarica". Nella pagina di ogni app, al posto del biglietto, due riquadri: installazione e istruzioni.
- **Primo avvio** (30/12): sta nel passo 2 di Scarica (`InstallSteps.astro`), con un riquadro apribile per Windows e uno per il Mac, con **illustrazioni disegnate** (non vere schermate); le due domande sono anche nella FAQ.
- **Menu** (30/12): a sinistra le pagine da leggere, a destra gli strumenti. "Organizza le prove" ha un bordo leggero e i tre colori sì/forse/no, senza sfondo; sul telefono dice "Prove". Se l'utente manda schermate vere degli avvisi, si sostituiscono ai disegni.
- **FAQ in tre gruppi**: "Come la pensiamo" (gratuite, file tuoi, niente AI, non sostituiscono l'artista, perché le app non lavorano online, dati), "Per cominciare" (i computer su cui funziona; di Linux non si parla più, 30/12), "Ogni giorno". Link PayPal in `DONATE_URL` (`config.ts`), confermato il 30/12; niente pulsante "offrimi un caffè" (non richiesto).
- **Novità** (30/12): in cima le versioni delle app, giorno per giorno e **sempre visibili** (non dipendono da `DOWNLOADS_ENABLED`), con un filtro per app che sta nell'indirizzo (`/novita/#cue`); poi le novità del sito (`SITE_CHANGES`). Le Beta non compaiono. Per ogni app una riga per versione scritta a mano in `src/data/changes.ts` (le release di GitHub non hanno note; aggiungerne una a ogni rilascio). **La prima versione di ogni app mostra una citazione di Shakespeare** (`FIRST_RELEASE_QUOTES`): Theatre Suite "All the world's a stage", Diaframma "If music be the food of love, play on", Bardo "The play's the thing!", Granvelo "O, she doth teach the torches to burn bright!", Cue "The readiness is all".
- **Mappa del sito**: pagina `/mappa/` (con numero di pagine e **versione del sito, mostrata solo lì**), linkata nel piè di pagina con "Privacy e condizioni" e "Segnala un problema". Il piè di pagina ha copyright "© 2027 Theatre Suite, di Tommaso Ruscitti. Tutti i diritti riservati."; le licenze sono linkate da Privacy e condizioni. Il nome del titolare è nel piè di pagina dall'1/1/2027; **non** c'è la menzione di Claude.
- **Privacy e condizioni**: **approvate dall'utente il 4/12** (tolta la bozza). Spiegano anche i collegamenti app-telefono (Diaframma) e tra computer (Cue) sulla sola rete locale. Dal 30/12 citano anche il telefono di Granvelo. La **licenza del codice** resta da decidere (04).
- **Istruzioni per app**: pagina vuota `/app/<app>/istruzioni/` con sei sezioni segnaposto ("Vuota per ora"; Primi passi, Le schermate, Le funzioni una per una, Scorciatoie, Consigli per le serate, Problemi comuni), linkate dalla pagina dell'app e da "Guide". Le sei sezioni si sostituiscono con i capitoli per compiti di `16_scrivere_le_guide.md` (1/1/2027); si comincia da Diaframma.
- **Passi compatti**: poco spazio e titoli piccoli. Titoli con `text-wrap: balance`.
- **Nessun cookie; visite contate da Vercel Web Analytics** (vedi 0.9.1). Le prove online ricordano i propri link nel browser (`localStorage`), e lo dicono.
- Sottotitoli delle sezioni sotto il titolo (non accanto). Niente frecce né puntini nelle righe delle app.

## Prove online
Dal 23 dicembre 2026 (richiesta dell'utente). Fa online ciò che faceva Cantinella (messa da parte il 30/12) con date, disponibilità e piano, ed è del tutto indipendente.

**Come funziona per chi la usa**
1. Chi organizza apre `/prove/`, scrive titolo e nome. Riceve la sua pagina, con **un link segreto** (il suo) e **un link per gli attori**. Prima di tutto deve mandarsi, scaricare o copiare il suo link: fino ad allora non può fare altro e il browser avvisa se chiude. Il browser ricorda le sessioni.
2. **Date**: una alla volta o in serie (ogni martedì e giovedì fino a…), con orario, luogo e nota. Scadenza per rispondere nelle Impostazioni.
3. **Scene**: tabella personaggi × scene, da un copione `.bardo` o scritta a mano. Il file si legge nel browser: partono solo i nomi di atti, scene e personaggi, **mai il testo** (una prova automatica lo controlla). Ogni casella: serve / può esserci / non c'è. Minuti e numero di prove per scena. Rileggere il copione aggiorna senza perdere le scelte fatte.
4. **Risposte**: griglia date × persone; per ogni data quali scene hanno il cast al completo, quali contando i forse, chi manca. Testo pronto per chi non ha risposto. Chi organizza può correggere, aggiungere persone, dare un link personale nuovo a chi l'ha perso.
5. **Piano**: "Proponi un piano" mette ogni scena dove il cast è al completo e spiega perché; poi si aggiusta trascinando o dal menu di ogni data, si blocca, si conferma, si annulla. "Da sistemare" elenca i problemi.
6. **Pubblica**: solo allora gli attori vedono conferme, annullamenti e scene. Messaggio pronto per il gruppo, calendario `.ics`, stampa.
7. **Attori** (dal telefono), tutto in una pagina: personaggi (un soprannome solo se non bastano), sì/forse/no per data con nota. Si salva da solo. Poi trovano le prove confermate con le scene per cui sono chiamati, e le mettono in calendario. Le risposte degli altri si vedono solo se chi organizza lo sceglie (di partenza no).

**Regole di sicurezza e dati** (testo per le persone: pagina Privacy)
- Niente account. Le chiavi hanno 131 bit, stanno dopo `#` nel link (quella parte non arriva mai al server né ad altri siti) e viaggiano solo nell'intestazione `Authorization`. Nell'archivio c'è solo la loro impronta.
- Per questo **non c'è il pulsante che apre WhatsApp con il messaggio**: metterebbe la chiave nell'indirizzo di un altro sito. Si copia il testo, o si usa "Condividi…" del telefono.
- Conservati: titolo, nomi, personaggi, date, risposte, note. **Cancellazione da sola 60 giorni dopo l'ultima data**, "Elimina tutto adesso" per chi organizza, "Cancella le mie risposte" per gli attori.
- Limiti di dimensione e di richieste; pagine delle sessioni fuori dai motori di ricerca, senza codice di altri.
- Più persone insieme: ogni persona è un campo a sé nell'archivio e ogni scrittura controlla la revisione, quindi nessuna risposta si perde. Le modifiche di chi organizza si riapplicano sopra quelle arrivate nel frattempo.

**Dove sta il codice**: regole pure (date, piano, messaggi, `.ics`, lettura di `.bardo`) in `packages/rehearsals`; server in `apps/site/src/server`; pagine in `apps/site/src/prove`; stile in `src/styles/prove.css`; testi in `src/prove/strings.ts`.

## Versioni e download attraverso il sito
- `GET /api/releases.json`: tutte le versioni pubblicate, dalla più nuova, con i file per sistema, dimensione e SHA-256 (formato in `docs/suite/12_giro_dicembre_piano.md`). Solo tag `<app conosciuta>-v<versione>`; bozze escluse; i prerelease (Beta) stanno a parte in `betas`, li legge solo il launcher e non compaiono nelle pagine. Memoria breve (pochi minuti) per non superare i limiti di GitHub.
- `GET /api/download/<tag>/<file>`: controlla che il file sia in quel rilascio e rimanda all'indirizzo temporaneo di GitHub. L'indirizzo di GitHub e il token non compaiono mai nelle risposte.
- Con `GITHUB_RELEASES_TOKEN` funziona anche con la **repository privata**. Se il token scade e la repository è pubblica, continua senza.
- Un'app nuova è riconosciuta quando c'è in `src/lib/apps.ts`.
- **Questi indirizzi rispondono anche con `DOWNLOADS_ENABLED = false`**: servono al launcher. L'interruttore governa solo i pulsanti delle pagine.
- **Mac**: con i download accesi il pulsante per il Mac compare se il rilascio del launcher ha un file `.dmg`.

**Se la repository diventa privata, da cambiare nel sito** (non fatto: oggi è pubblica): "Segnala un problema" (piè di pagina, FAQ, Privacy: `ISSUES_URL`) e "Il codice è visibile su GitHub" in Privacy (`REPO_URL`). Aprirebbero una pagina inesistente. Inoltre senza `GITHUB_RELEASES_TOKEN` download e versioni si fermano.

## Pagine (0.10, 19 per lingua + 404)
Home · Scarica · **Prove (presentazione, pagina di chi organizza, pagina degli attori)** · 5 app + 5 istruzioni · Guide (solo l'indice delle istruzioni) · Domande · Novità · Privacy e condizioni · Mappa · Cerca. Porta di sviluppo **1426**. `apps/site/README.md` spiega comandi e struttura.

## Da fare
- **L'utente**: collegare il dominio (passi sotto); decidere il nome definitivo del sottodominio e la prima pubblicazione; dire se vuole il nome del titolare e l'attribuzione a Claude nel piè di pagina.
- **Claude**: scrivere le guide delle app (regole in `16_scrivere_le_guide.md`, prima Diaframma); screenshot delle app (le pagine app sono testo e download); lista "Prima di andare in scena" in ogni guida; leggere con il launcher davanti descrizioni e passi di installazione (scritte dai documenti, non da una prova); Vercel "Ignored Build Step" per non ricostruire a ogni push delle app.
- Le build Windows delle app si avviano a ogni PR; le modifiche del solo sito non le toccano.

## Mettere online il sito (passi per l'utente)
Circa mezz'ora. Serve solo il browser. I nomi dei pulsanti vengono dalla documentazione di dicembre 2026 letta con una ricerca, non da una prova: se uno è diverso, cerca quello più simile. Vercel è in inglese.

**1. Collegare il progetto**
1. Vai su `vercel.com` ed entra con **Continue with GitHub**.
2. In alto a destra **Add New…** → **Project**.
3. Nell'elenco, accanto a `theatre-suite`, premi **Import**. Se non c'è, premi il link per dare a Vercel il permesso su GitHub e scegli solo quella repository.
4. **Root Directory** → **Edit** → scegli `apps/site` → **Continue**. È il passo più importante.
5. Non toccare altro. Premi **Deploy** e aspetta un paio di minuti.
6. Dovresti vedere il sito a un indirizzo che finisce con `.vercel.app`. La pagina Prove dice che il servizio non è ancora attivo: è giusto, manca il passo 2.

**2. L'archivio delle prove (Neon, gratuito)**
1. Nel progetto apri la scheda **Storage**.
2. **Create Database** (o **Connect Store**) → **Neon**. Se chiede come, scegli di creare un nuovo account Neon.
3. Accetta le condizioni. Regione: **Frankfurt**. Piano: **Free**. Lascia spento "Auth" se compare.
4. Dagli un nome, per esempio `prove`, e premi **Create**.
5. **Connect Project** → scegli il progetto del sito → **Connect**. Lascia vuoto il campo per il prefisso.
6. Controllo: **Settings** → **Environment Variables** deve mostrare `DATABASE_URL`. Non copiarla da nessuna parte.
7. Scheda **Deployments** → i tre puntini sull'ultima riga → **Redeploy**. Le variabili valgono solo dalla costruzione successiva.
8. Apri la pagina Prove: ora c'è il modulo (le tabelle si creano da sole). Crea una prova finta, apri il link degli attori dal telefono, poi elimina tutto dalle Impostazioni.

I nomi dei pulsanti vengono dalla documentazione di Vercel e Neon: sullo schermo possono essere un po' diversi. Il piano gratuito dà 1 GB e 100 ore di calcolo al mese (circa 400 ore di archivio acceso). L'archivio si addormenta dopo 5 minuti senza richieste e la prima risposta dopo una pausa è un po' più lenta; una pagina dimenticata aperta smette di chiedere dopo 10 minuti. Se le ore finiscono, le prove si fermano fino al mese dopo, senza perdere dati e senza spese. Neon conserva per 6 ore la storia delle modifiche: ciò che si cancella sparisce subito dal sito, e da Neon dopo quelle ore.

**3. Il permesso per leggere i rilasci (facoltativo finché la repository è pubblica)**
Senza, tutto funziona, ma GitHub accetta meno richieste. **Serve per forza se la repository diventa privata.**
1. Su GitHub: la tua foto in alto a destra → **Settings** → in fondo a sinistra **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Nome: `sito theatre suite`. **Expiration**: un anno. Segnati la data: quando scade va rifatto.
3. **Repository access** → **Only select repositories** → `theatre-suite`.
4. **Permissions** → **Contents** → **Read-only**. Nient'altro.
5. **Generate token** e copia il codice: si vede una volta sola. Non mandarlo a nessuno, nemmeno in chat.
6. Su Vercel: progetto → **Settings** → **Environment Variables** → nome `GITHUB_RELEASES_TOKEN`, valore il codice → **Save**. Poi **Redeploy** come sopra.
7. Controllo: apri `/api/releases.json` sul sito. Devi vedere l'elenco delle versioni.

**4. Ricostruire il sito a ogni rilascio**
Vercel: **Settings** → **Git** → **Deploy Hooks**, nome `rilasci`, ramo `main` → **Create Hook** e copia l'indirizzo. GitHub, nella repository: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, nome `VERCEL_DEPLOY_HOOK`, valore l'indirizzo.

**5. Il dominio**
1. Vercel: **Settings** → **Domains** → scrivi il sottodominio (oggi `suite.tomru.it`, provvisorio) → **Add**.
2. Vercel mostra una riga di tipo **CNAME**. Copiala nel pannello DNS di `tomru.it` (probabilmente Aruba): nome `suite`, valore quello mostrato.
3. Aspetta: da pochi minuti a qualche ora. Quando accanto al dominio compare **Valid Configuration**, funziona.
4. Se scegli un altro nome, dillo a Claude: va cambiato `SITE_URL` in `apps/site/src/config.ts` e l'indirizzo nel launcher. **Fallo prima di mandare i link delle prove agli attori**: i link contengono il dominio.

**6. Prima pubblicazione**: quando lo dici tu, `HIDDEN = false`; per accendere i download, `DOWNLOADS_ENABLED = true`.
