# 14 — Licenze di terze parti

Tutto ciò che distribuiamo e non è nostro: che cosa è, con quale licenza, che cosa chiede. Non è un parere legale.

## Stato attuale (2 gennaio 2027)
- **Online sul sito**: pagina `/licenze/` (e `/en/licenze/`), da un piccolo collegamento in fondo a Privacy e condizioni, con un elenco completo per ogni app (`/licenses/<app>.txt`).
- **Pronto, aspetta "pubblica"** (ramo `claude/sleepy-planck-jzzpxn`): l'elenco dentro ogni app installata, la voce "Licenze" in fondo alle Impostazioni, il generatore e il controllo della CI.
- **Aspettano una decisione di Tommaso**: dizionario italiano di Bardo, Liberation Sans in Cue e Video, Source Serif 4. Vedi "Da decidere". Nulla è stato cambiato.
- **Le versioni già uscite** non hanno l'elenco dentro l'app: launcher 0.8.0 e Cue 0.9.0 (Beta) portano solo la licenza dei caratteri, le altre nemmeno quella. Si sistema con la prossima versione di ogni app; fino ad allora l'elenco è sul sito.

## Inventario
Conteggi del 2/1/2027, Windows e Mac insieme. Le versioni precise sono negli elenchi generati.

| Che cosa | Dove | Licenza | Che cosa chiede |
|---|---|---|---|
| Geist, Geist Mono, Courier Prime, Source Serif 4 | app e sito (gli ultimi due solo Bardo e Cue) | SIL OFL 1.1 | licenza accanto ai file; non venderli da soli; nome riservato per Source Serif (sotto) |
| Icone: molti tracciati di `icons.tsx` sono quelli di **Lucide e Feather** | app e sito | ISC e MIT | citare autori e licenza (**prima non era dichiarato**) |
| Pacchetti npm (React, zustand, ProseMirror, docx, three.js, PDF.js…) | app | quasi tutti MIT; PDF.js Apache 2.0 | citare autori e licenza |
| Dentro PDF.js: CMap di Adobe, caratteri Foxit, decodificatori OpenJPEG, JBIG2, qcms, QuickJS, un profilo colore | Cue, Video | BSD, MIT, Apache 2.0, CC0 | citare autori e licenza |
| Dentro PDF.js: **Liberation Sans 1.07.4** | Cue, Video | **GPL-2.0 con eccezione per i caratteri** | vedi "Da decidere" |
| Crate Rust (da 250 a 320 per app) | app | MIT, Apache 2.0, BSD, ISC, Zlib, Unicode, Boost, CDLA | citare autori e licenza |
| Crate con **MPL 2.0**: symphonia (audio), serialport (cavo DMX), spellbook (ortografia), cssparser e selectors (Tauri) | app | MPL 2.0 | dire dove si trova il codice sorgente; rendere pubbliche solo le modifiche a quei file (non ne abbiamo fatte). Compatibile con "tutti i diritti riservati" |
| **Dizionario italiano** | Bardo | **GPL-3.0** | vedi "Da decidere" |
| Dizionario inglese (en_GB) | Bardo | MIT e BSD | citare autori e licenza |
| Libreria standard di Rust, caricatore di WebView2 | app (il secondo solo Windows) | MIT / Apache 2.0, BSD | citare autori e licenza |
| Programma di installazione NSIS e il suo componente di Tauri | installer per Windows | Zlib, Apache 2.0; compressione CPL 1.0 con eccezione espressa per chi fa installer | citare la licenza |
| Programma di Microsoft che installa WebView2 se manca | installer per Windows | condizioni di Microsoft, che ne permettono la distribuzione | nulla da allegare |
| Preact, Vercel Analytics, Pagefind (con Snowball) | sito | MIT, BSD | citare autori e licenza |
| Loghi, icone delle app, suono di prova, video e disegni delle demo | app e sito | nostri | — |

Gli strumenti che servono solo a costruire (Vite, TypeScript, Astro, sharp…) non si distribuiscono e non sono in elenco. Cantinella è messa da parte: non ha l'elenco, e se torna va aggiunta in `tools/licenses/`.

## Da decidere

### 1. Dizionario italiano di Bardo (GPL-3.0)
**Com'è oggi non va bene.** Il dizionario è incorporato dentro il programma (`include_str!` in `apps/bardo/src-tauri/src/spell.rs`). La GPL chiede che un'opera unica che la contiene sia tutta GPL, e "tutti i diritti riservati" è il contrario. Inoltre le versioni uscite non portano con sé il testo della GPL.

Conta come è messo insieme: per OpenOffice, che aveva lo stesso problema, la Free Software Foundation ha detto (così riferisce il progetto) che un dizionario **separato** e il programma che lo legge sono due opere distribuite insieme, non una sola ([OpenOffice 65039](https://bz.apache.org/ooo/show_bug.cgi?id=65039), [Apache LEGAL-117](https://issues.apache.org/jira/browse/LEGAL-117)).

| Soluzione | Pro | Contro |
|---|---|---|
| **A. File separati accanto al programma (consigliata)**: cartella `dictionaries/it` con dizionario, GPL e indirizzo del sorgente; Bardo li legge all'avvio e funziona anche senza | per chi usa Bardo non cambia nulla; poco lavoro; è la strada di OpenOffice | resta un margine di interpretazione, piccolo |
| B. Il dizionario si scarica a parte, su richiesta | separazione più netta | serve internet una volta; un passaggio in più |
| C. Correttore di Windows e del Mac | nessun dizionario nostro | risultati diversi su ogni computer (già scartato il 3/12/2026) |
| D. Bardo sotto GPL-3.0 | compatibilità piena | chiunque può riusarne il codice |
| E. Dizionario con licenza permissiva | nessun vincolo | per l'italiano non ne conosco uno |

### 2. Liberation Sans dentro PDF.js (GPL-2.0, Cue e Video)
Serve a mostrare i PDF che usano Arial o Helvetica senza incorporarli. È una versione vecchia, sotto GPL-2.0 con un'eccezione che copre i **documenti**, non i programmi che la contengono. Stesso problema del dizionario.
**Consigliato**: sostituirla con Liberation Sans 2.1.5, stesse misure e licenza SIL OFL, compatibile. Si fa in `vite.config.ts` di Cue e Video. Da provare con qualche PDF vero.

### 3. Source Serif 4, nome riservato "Source" (Bardo e Cue)
Chi **modifica** il carattere non può chiamarlo ancora "Source". Ridurlo a un sottoinsieme, come fa `@fontsource` partendo da Google Fonts, di norma conta come modifica ([FAQ dell'OFL](https://openfontlicense.org/webfonts-and-reserved-font-names/)). Il quadro non è chiaro: Google Fonts lo pubblica con il suo nome e senza la riserva nel file di licenza, ma la riserva c'è nel repository di Adobe e dentro il carattere. Un eventuale accordo fra Adobe e Google non è pubblico e non varrebbe per forza per noi.
Rischio basso. **Consigliato**: usare i file originali di Adobe, non modificati (qualche centinaio di KB in più). Niente cambia alla vista; va riprovata l'impaginazione di Bardo e Cue, perché versione e misure potrebbero differire. In alternativa si lascia così.
Geist, Geist Mono e Courier Prime non hanno nomi riservati.

### 4. Poco chiaro, senza azioni consigliate
I crate `objc2-*` (Mac) sono MIT, Zlib o Apache, ma l'autore stesso avverte che derivano dalle intestazioni di Apple e che le condizioni di Xcode non sono esplicite. Li usa quasi tutto il software Rust per Mac.

## Come funziona l'elenco
*(sul ramo `claude/sleepy-planck-jzzpxn` fino al prossimo "pubblica")*
- `pnpm licenses:write` legge le dipendenze vere di ogni app per Windows e Mac (`cargo tree`, `pnpm ls`), prende i testi dai pacchetti e scrive `apps/<app>/src-tauri/licenses/third-party.txt` e la copia per il sito in `apps/site/src/data/licenses/`. **Si lancia ogni volta che cambia una dipendenza**, anche solo di versione; i file generati non si correggono a mano.
- `tools/licenses/manual.mjs`: le voci che non si possono rilevare, le licenze accettate (`ACCEPTED`), quelle in attesa di decisione (`WAITING`), i file di altri tenuti nella repository (`FILES`), le dipendenze del sito. I testi che mancano nei pacchetti stanno in `tools/licenses/texts/`.
- **La CI** (`licenses.yml`, e di nuovo prima di ogni rilascio) si ferma se un elenco è indietro, se entra una licenza non accettata, se manca un testo, se compare un carattere, un suono o un dizionario non dichiarato, se il sito ha una dipendenza nuova. Le voci in `WAITING` danno solo un avviso.
- **Limite**: se qualcuno copia a mano del codice, un'icona o un disegno altrui dentro un nostro file, nessun controllo lo vede. Va aggiunto a `MANUAL`.
