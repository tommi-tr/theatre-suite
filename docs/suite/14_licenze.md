# 14 — Licenze di terze parti

Tutto ciò che distribuiamo e non è nostro: che cosa è, con quale licenza, che cosa chiede. Non è un parere legale.

## Stato attuale (2 gennaio 2027)
- **Online sul sito**: pagina `/licenze/` (e `/en/licenze/`), da un piccolo collegamento in fondo a Privacy e condizioni, con un elenco completo per ogni app (`/licenses/<app>.txt`).
- **Pronto, aspetta "pubblica"** (ramo `claude/brave-edison-87ft6r`): l'elenco dentro ogni app installata, la voce "Licenze" in fondo alle Impostazioni, il generatore e il controllo della CI.
- **Pronte sullo stesso ramo, aspettano "pubblica"** (ok di Tommaso il 2/1/2027): dizionario italiano in file separati, Liberation Sans 2.1.5, Source Serif 4 originale di Adobe. Vedi "Questioni risolte". Nelle versioni già uscite restano com'erano.
- **Le versioni già uscite** non hanno l'elenco dentro l'app: launcher 0.8.0 e Cue 0.9.0 (Beta) portano solo la licenza dei caratteri, le altre nemmeno quella. Si sistema con la prossima versione di ogni app; fino ad allora l'elenco è sul sito.

## Inventario
Conteggi del 2/1/2027, Windows e Mac insieme. Le versioni precise sono negli elenchi generati.

| Che cosa | Dove | Licenza | Che cosa chiede |
|---|---|---|---|
| Geist, Geist Mono, Courier Prime, Source Serif 4 | app e sito (gli ultimi due solo Bardo e Cue) | SIL OFL 1.1 | licenza accanto ai file; non venderli da soli; nome riservato per Source Serif: file mai modificati (`packages/ui/fonts`) |
| Icone: molti tracciati di `icons.tsx` sono quelli di **Lucide e Feather** | app e sito | ISC e MIT | citare autori e licenza (**prima non era dichiarato**) |
| Pacchetti npm (React, zustand, ProseMirror, docx, three.js, PDF.js…) | app | quasi tutti MIT; PDF.js Apache 2.0 | citare autori e licenza |
| Dentro PDF.js: CMap di Adobe, caratteri Foxit, decodificatori OpenJPEG, JBIG2, qcms, QuickJS, un profilo colore | Cue, Video | BSD, MIT, Apache 2.0, CC0 | citare autori e licenza |
| Liberation Sans 2.1.5, al posto della 1.07.4 (GPL) che è dentro PDF.js | Cue, Video | SIL OFL 1.1 | licenza accanto ai file; nome riservato: file mai modificati |
| Crate Rust (da 250 a 320 per app) | app | MIT, Apache 2.0, BSD, ISC, Zlib, Unicode, Boost, CDLA | citare autori e licenza |
| Crate con **MPL 2.0**: symphonia (audio), serialport (cavo DMX), spellbook (ortografia), cssparser e selectors (Tauri) | app | MPL 2.0 | dire dove si trova il codice sorgente; rendere pubbliche solo le modifiche a quei file (non ne abbiamo fatte). Compatibile con "tutti i diritti riservati" |
| **Dizionario italiano**, file separati accanto a Bardo | Bardo | **GPL-3.0** | testo della GPL e indirizzo del sorgente insieme ai file; **mai dentro il programma** |
| Dizionari inglesi, britannico e americano (en_GB, en_US) | Bardo | MIT e BSD | citare autori e licenza |
| Libreria standard di Rust, caricatore di WebView2 | app (il secondo solo Windows) | MIT / Apache 2.0, BSD | citare autori e licenza |
| Programma di installazione NSIS e il suo componente di Tauri | installer per Windows | Zlib, Apache 2.0; compressione CPL 1.0 con eccezione espressa per chi fa installer | citare la licenza |
| Programma di Microsoft che installa WebView2 se manca | installer per Windows | condizioni di Microsoft, che ne permettono la distribuzione | nulla da allegare |
| Preact, Vercel Analytics, Pagefind (con Snowball) | sito | MIT, BSD | citare autori e licenza |
| Loghi, icone delle app, suono di prova, video e disegni delle demo | app e sito | nostri | — |

Gli strumenti che servono solo a costruire (Vite, TypeScript, Astro, sharp…) non si distribuiscono e non sono in elenco. Cantinella è messa da parte: non ha l'elenco, e se torna va aggiunta in `tools/licenses/`.

## Questioni risolte (2/1/2027)

### 1. Dizionario italiano di Bardo (GPL-3.0)
Era incorporato nel programma (`include_str!`): la GPL chiede che un'opera unica che la contiene sia tutta GPL, il contrario di "tutti i diritti riservati". Ora i dizionari sono **file separati** nella cartella d'installazione (`dictionaries/`, con licenza e indirizzo del sorgente), letti mentre Bardo è aperto; se mancano, Bardo funziona e la finestra Ortografia lo dice.
Per OpenOffice, che aveva lo stesso problema, la Free Software Foundation ha detto (così riferisce il progetto) che un dizionario separato e il programma che lo legge sono due opere distribuite insieme ([OpenOffice 65039](https://bz.apache.org/ooo/show_bug.cgi?id=65039), [Apache LEGAL-117](https://issues.apache.org/jira/browse/LEGAL-117)). Resta un piccolo margine di interpretazione. Scartati: scaricarlo a parte (serve internet), il correttore del sistema (risultati diversi su ogni computer), Bardo sotto GPL.
Il controllo delle licenze (`SEPARATE` in `manual.mjs`) si ferma se i dizionari tornano dentro il programma; la CI guarda che siano nell'installer.

### 2. Liberation Sans (Cue e Video)
Serve ai PDF che usano Arial o Helvetica senza incorporarli. La copia dentro PDF.js è la 1.07.4, GPL-2.0 con un'eccezione che copre i documenti e non i programmi. Al suo posto si distribuisce la **2.1.5** (SIL OFL, stesse misure per l'italiano): `packages/ui/pdfjs-data.ts`. Circa 1 MB in più per app. File presi dal pacchetto `fonts-liberation` di Ubuntu, costruito dai sorgenti del progetto.

### 3. Source Serif 4 (Bardo e Cue)
Il nome "Source" è riservato a chi non modifica il carattere, e i sottoinsiemi di `@fontsource` di norma contano come modifiche ([FAQ dell'OFL](https://openfontlicense.org/webfonts-and-reserved-font-names/)). Ora si usano i **file originali di Adobe**, interi (`packages/ui/fonts/source-serif-4`). Fra i cinque tagli si usa "SmText", il più vicino a quello di prima: le righe sono circa il 2% più corte (con il taglio normale il 6%), quindi qualche a capo cambia.
I file di Adobe hanno anche il **maiuscoletto disegnato** (nel tondo, non nel corsivo): nomi e titoli sono un po' più grandi e larghi di prima. Bardo lo prende dal browser, Cue da `smallCap` in `font.ts`, così le due app restano uguali.
Geist, Geist Mono e Courier Prime non hanno nomi riservati.

### 4. Poco chiaro, senza azioni consigliate
I crate `objc2-*` (Mac) sono MIT, Zlib o Apache, ma l'autore stesso avverte che derivano dalle intestazioni di Apple e che le condizioni di Xcode non sono esplicite. Li usa quasi tutto il software Rust per Mac.

## Come funziona l'elenco
*(sul ramo `claude/brave-edison-87ft6r` fino al prossimo "pubblica")*
- `pnpm licenses:write` legge le dipendenze vere di ogni app per Windows e Mac (`cargo tree`, `pnpm ls`), prende i testi dai pacchetti e scrive `apps/<app>/src-tauri/licenses/third-party.txt` e la copia per il sito in `apps/site/src/data/licenses/`. **Si lancia ogni volta che cambia una dipendenza**, anche solo di versione; i file generati non si correggono a mano.
- `tools/licenses/manual.mjs`: le voci che non si possono rilevare, le licenze accettate (`ACCEPTED`), quelle in attesa di decisione (`WAITING`, ora vuoto), le opere GPL in file separati (`SEPARATE`), i file di altri tenuti nella repository (`FILES`), le dipendenze del sito. I testi che mancano nei pacchetti stanno in `tools/licenses/texts/`.
- **La CI** (`licenses.yml`, e di nuovo prima di ogni rilascio) si ferma se un elenco è indietro, se entra una licenza non accettata, se manca un testo, se compare un carattere, un suono o un dizionario non dichiarato, se il sito ha una dipendenza nuova. Le voci in `WAITING` danno solo un avviso.
- **Limite**: se qualcuno copia a mano del codice, un'icona o un disegno altrui dentro un nostro file, nessun controllo lo vede. Va aggiunto a `MANUAL`.
