# 14 — Sito di download, guide e FAQ

Aggiornato il 4 dicembre 2026 (sera). Stato: **sito 0.5.0 in `main`** (PR #10 e #11 unite); **PR #12** (0.5.1, titoli bilanciati) aperta su `site-dev`, non unita. Build del sito verde. **Non ancora collegato a Vercel e ai DNS** (a quanto ne sappiamo: Vercel ha scritto all'utente che il repository è visibile, ma non risultano deployment su GitHub). Per riprendere: l'utente apre una chat con **"continua sito"**.

## Obiettivo
Un sito da cui scaricare gli installer (.exe) e dove trovare guide, istruzioni, consigli e FAQ della Theatre Suite. Vive in un sottodominio di `tomru.it`: **`suite.tomru.it` è provvisorio** (l'indirizzo sta in `SITE_URL`, `apps/site/src/config.ts`; l'utente pensa che non sarà questo il nome). Gratuito da gestire, spostabile altrove senza riscrivere nulla.

## Decisioni
- **Piattaforme**: GitHub = codice e **rilasci con gli .exe** (il launcher li legge già); Vercel = pubblica il sito; DNS probabilmente Aruba (**da verificare**). Basta **un record CNAME**. Gli installer non stanno su Vercel.
- **Vercel Hobby** va bene finché la suite è gratuita. Se diventasse a pagamento: sito di una srl dell'utente, sempre sotto `tomru.it`.
- **Nascosto**: `HIDDEN = true` (noindex + robots.txt che vieta tutto), nessun link da `tomru.it` né dalle app. Aprirlo = **prima pubblicazione**: lo decide l'utente (`HIDDEN = false`); da allora i formati attuali diventano la versione 1 pubblica (vedi 00).
- **Tecnologia**: Astro 7.4.14 statico (niente Starlight), Pagefind 1.6.0 per la ricerca (due lingue, indice per lingua), in `apps/site`. JavaScript solo per ricerca e per la finestra sulla home.
- **Stile "Programma di sala"** (chiaro, editoriale). Scartati A "Sipario" e C "Guide prima di tutto". Anteprima: https://claude.ai/artifact/MdpVAvZuwTgzdByFessu2G.
- **Testi dell'anteprima da non cambiare senza richiesta**: "Personaggi e interpreti", "Dietro le quinte", "Domande dal pubblico", "Ingresso libero".
- **Colori e caratteri**: `packages/ui/src/tokens.css` condiviso con le app. **I loghi sono ripetuti** in `apps/site/src/lib/apps.ts`: se cambiano in 02, cambiarli anche lì.
- **Due lingue**: italiano in `/`, inglese in `/en/`, pulsante IT/EN in alto a destra. Struttura: `src/views/*.astro` (una per pagina, prop `lang`), `src/pages/` e `src/pages/en/` sono solo involucri; testi condivisi in `src/i18n.ts`, apps in `apps.ts` (campo `en`), FAQ in `faq.ts`, guide in `src/content/guide/` e `.../en/`. **Ogni testo nuovo va scritto nelle due lingue.**
- **Download**: biglietto del launcher; titolo "Le app si installano dal launcher."; app una per una più piccole con "Scarica solo questa app"; estensione Chrome ("Scarica l'estensione per Chrome"). **Niente più impronte SHA-256 né guida di controllo** (tolte il 4/12: l'utente le considera per pochi). Versioni e link letti alla build dai rilasci (tag `<app>-v<versione>`), con ultimo elenco salvato in `src/data/releases.json`.
- **Biglietto**: largo (max 580 px), a destra i cinque loghi delle app in colonna, senza bordo (nella pagina di un'app gli altri sono attenuati). Nella pagina di ogni app la nota "Di norma si installa dal launcher…" sta in un riquadro accanto al biglietto.
- **Avviso Windows**: spiegato in parole semplici ("firma" a pagamento, "Windows avvisa per prudenza"). Link alla guida solo nel riquadro di Scarica e nella FAQ. **Sulla home**, dopo "Scarica per Windows", si apre una finestra ("Il download è partito, ma Windows potrebbe avvisarti") solo lì. La guida «Windows ha protetto il PC» ha due **illustrazioni disegnate** (non vere schermate): se l'utente manda schermate vere, si sostituiscono.
- **FAQ in tre gruppi**: "Come la pensiamo" (gratuite, file tuoi, niente AI, non sostituiscono l'artista, niente online, dati), "Per cominciare" (include Mac e Linux: rimandati, non esclusi), "Ogni giorno". Link PayPal **provvisorio** (`DONATE_URL = "#"` in `config.ts`): l'utente manderà il link.
- **Novità**: una riga per versione scritta a mano in `src/data/changes.ts` (le release di GitHub non hanno note; aggiungerne una a ogni rilascio). **La prima versione di ogni app mostra una citazione di Shakespeare** (`FIRST_RELEASE_QUOTES`): Theatre Suite "All the world's a stage", Diaframma "If music be the food of love, play on", Bardo "The play's the thing!", Cantinella "We few, we happy few, we band of brothers", Granvelo "O, she doth teach the torches to burn bright!", Cue "The readiness is all".
- **Mappa del sito**: pagina `/mappa/` (con numero di pagine e **versione del sito, mostrata solo lì**), linkata nel piè di pagina con "Privacy e condizioni" e "Segnala un problema". Il piè di pagina ha copyright "© 2026 Theatre Suite. Tutti i diritti riservati." e attribuzione ai caratteri Geist (Vercel, SIL OFL), a Vercel e a GitHub. **Non** c'è il nome del titolare né la menzione di Claude: l'utente non li ha chiesti.
- **Privacy e condizioni**: **approvate dall'utente il 4/12** (tolta la bozza). Spiegano anche i collegamenti app-telefono (Diaframma) e tra computer (Cue) sulla sola rete locale. L'utente ha citato Granvelo per il collegamento al telefono, ma nei documenti non risulta: da chiarire. La **licenza del codice** resta da decidere (04).
- **Istruzioni per app**: pagina vuota `/app/<app>/istruzioni/` con sei sezioni segnaposto ("Vuota per ora"; Primi passi, Le schermate, Le funzioni una per una, Scorciatoie, Consigli per le serate, Problemi comuni), linkate dalla pagina dell'app e da "Guide". **Si riempiono dalla versione 1.**
- **Guide più compatte**: passi con meno spazio, titoli più piccoli. Titoli con `text-wrap: balance`.
- **Nessun tracciamento né cookie.**
- Sottotitoli delle sezioni sotto il titolo (non accanto). Niente frecce né puntini nelle righe delle app.

## Pagine (0.5.x, 21 per lingua + 404)
Home · Scarica · 5 app + 5 istruzioni · Guide (indice + "Scarica e installa", «Windows ha protetto il PC», "Il tuo primo spettacolo") · Domande · Novità · Privacy e condizioni · Mappa · Cerca. Porta di sviluppo **1426**. `apps/site/README.md` spiega comandi e struttura.

## Da fare
- **L'utente**: collegare Vercel e il dominio (passi sotto), mandare il link PayPal, decidere il nome definitivo del sottodominio e la prima pubblicazione; dire se vuole il nome del titolare e l'attribuzione a Claude nel piè di pagina; chiarire se Granvelo collega un telefono.
- **Claude**: unire la PR #12 se l'utente è d'accordo; riempire le istruzioni per app dalla versione 1; screenshot delle app (le pagine app sono testo e download); guida "Prima di una serata"; eventuale tema scuro; leggere con il launcher davanti descrizioni e guide (scritte dai documenti, non da una prova); Vercel "Ignored Build Step" per non ricostruire a ogni push delle app.
- Le build Windows delle app si avviano a ogni PR; le modifiche del solo sito non le toccano.

## Passi per l'utente (Vercel e DNS)
1. **Vercel** → Add New → Project → `tommi-tr/theatre-suite`. **Root Directory `apps/site`** (comandi in `vercel.json`), Node 22 o 24. Il sito si vede nell'anteprima del ramo (`…vercel.app`).
2. **Deploy hook**: Settings → Git → Deploy Hooks, nome "rilasci", ramo `main` → GitHub → Settings → Secrets and variables → Actions → `VERCEL_DEPLOY_HOOK`. Il workflow `site-redeploy.yml` (ora in `main`) ricostruisce il sito a ogni rilascio.
3. **Dominio**: Vercel → Settings → Domains → aggiungere il sottodominio → inserire il CNAME nel pannello DNS di `tomru.it` (Aruba?). Un solo record. Poi cambiare `SITE_URL`.
4. **Prima pubblicazione**: quando l'utente lo dice, `HIDDEN = false`.
