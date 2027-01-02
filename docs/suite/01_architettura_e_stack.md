# 01 — Architettura e tecnologia

Aggiornato il 20 novembre 2026 (Cue e motori condivisi). Questo documento raccoglie un punto di partenza per ordinare il lavoro. Ciò che c'è scritto si può cambiare quando c'è un buon motivo: basta dirlo e annotare la decisione.

## Struttura della suite
- Un **launcher** unico (vedi 07): apre, installa e aggiorna le app (dal 23/12/2026 non gestisce più gli spettacoli).
- Una famiglia di **app desktop**, ciascuna un programma a sé, riconoscibile come parte della stessa suite e utilizzabile anche da sola: **Diaframma** (suono), **Bardo** (copioni), **Cantinella** (produzione), **Granvelo** (luci), **Cue** (regia dello spettacolo dal vivo, vedi 13). Altre ne verranno (aiuto regia…).
- I documenti di uno spettacolo sono collegabili tra loro; come, lo definiamo app per app. Oggi i collegamenti tra app sono facoltativi e a senso unico (vedi 09). **Cue è il primo collegamento forte**: legge i file di Diaframma, Granvelo e Bardo e li manda in scena con gli stessi motori.

## Tecnologia di partenza
Proposta di base, da confermare quando si inizia una nuova app:

- **Tauri 2**: la "scatola" desktop. Installer piccoli, pochi consumi. Usa il motore web già presente nel sistema (WebView2 su Windows). Lo stesso codice potrà servire per macOS (WebKit) quando ci arriveremo.
- **React + TypeScript**: per costruire l'interfaccia.
- Librerie per stile, componenti e icone da scegliere al primo sviluppo, privilegiando quelle moderne, accessibili e che funzionano offline (di norma nessun font o icona caricato da internet).

Se un'app ha esigenze particolari (per esempio audio, video, MIDI, DMX, rete) si valuta caso per caso se lo stack di base basta o serve altro (Diaframma: motore audio in Rust; Granvelo: motore DMX in Rust e three.js; Cue: rete tra due computer, lettore PDF, proiezioni a schermo intero).

**Motori condivisi (deciso il 20/11/2026 con Cue)**: il motore audio di Diaframma e il motore DMX di Granvelo diventano crate Rust condivisi in `crates/` (nomi indicativi `audio-engine` e `dmx-engine`), usati identici da Diaframma, Granvelo e Cue. Una sola implementazione, testata una volta; le app restano utilizzabili da sole.

**Luci che si muovono da sole (30/12/2026)**: `packages/light-code` (il linguaggio, il manuale, l'editor) e `crates/sound-listen` (che cosa si sente: livello, bassi, medi, acuti, battiti; dal suono del computer o da un microfono), usati da Granvelo e Cue; il sito usa il primo.

**Server dei telefoni (18/12/2026)**: `crates/phone-server`, solo libreria standard, usato da Diaframma e Granvelo per la pagina del telefono: al massimo 16 richieste insieme, 5 s per richiesta, solo indirizzi della rete locale, richieste piccole, una richiesta per connessione. Sostituisce `tiny_http`.

**Piattaforme**: Windows 10 e 11, macOS 13 o successivo (dal 23/12/2026). Il codice che dipende dal sistema sta in un solo modulo per funzione, con una versione per ciascuno; ciò che serve a tutte le app (menu, stampa, computer sveglio, file aperti con doppio clic) è in `crates/suite-shell`.

## Organizzazione del codice: monorepo
Un unico repository GitHub che contiene launcher, app e parti in comune:

```
theatre-suite/
├─ apps/          # launcher + una cartella per ogni app
├─ crates/        # logica Rust condivisa e testata (launcher-core,
│                 # suite-link; con Cue anche i motori audio e DMX)
├─ packages/
│  ├─ ui/         # identità visiva condivisa: colori, caratteri, componenti
│  └─ core/       # funzioni condivise: salvataggio, file recenti, lingue,
│                 # modello del progetto di spettacolo e del suo file indice
└─ docs/          # specifiche delle app e decisioni
```
Vantaggio: una modifica alla grafica, al modello di progetto o a un motore vale subito per tutti.

## Concetti di base
- Ogni app (launcher compreso) ha un identificativo univoco (es. `it.theatresuite.<nomeapp>`) che non cambia dopo il primo rilascio.
- Ogni app ha una propria versione (es. 1.0.0, 1.1.0…). Il launcher e le app dichiarano quali versioni del formato di progetto capiscono, così versioni diverse possono convivere.
- I file salvati dalle app sono leggibili e hanno un numero di versione del formato. **Fino alla prima pubblicazione della suite ogni app legge solo il formato attuale** (regola in 00); **dalla prima pubblicazione** i file restano apribili anche con le versioni successive. Un file può essere un **contenitore zip** con dentro JSON leggibile e allegati (Cue `.tcue`: dati + PDF del copione).
- Elementi che possono essere collegati tra documenti (scene, battute, cue, memorie…) hanno identificativi stabili, indipendenti da nome, numero e posizione.
- Interfaccia predisposta per più lingue (almeno italiano e inglese), anche se all'inizio ne usiamo una sola.
- Funzioni utili da offrire in tutte le app dove hanno senso: salvataggio automatico e recupero dopo un crash, annulla/ripeti, scorciatoie da tastiera, esportazione (PDF/CSV) per condividere con la compagnia.

## Porte di sviluppo (solo per chi sviluppa)
Quando si lavora a un'app, il suo schermo di prova è servito da un piccolo programma locale che usa un **numero di porta**. Due programmi non possono usare lo stesso numero nello stesso momento. Per poterli avviare insieme ogni app ha il suo numero (l'utente finale non le vede e non le usa: valgono solo in sviluppo):

| App | Porta |
|---|---|
| Diaframma | 1420 |
| Bardo | 1421 |
| Cantinella | 1422 |
| Granvelo | 1423 |
| Launcher | 1424 |
| Cue | 1425 |
| Sito | 1426 |
| Video | 1427 |
| prossima app | 1428 |

Il numero sta in `vite.config.ts` e in `src-tauri/tauri.conf.json` (`devUrl`) di ogni app. Una nuova app prende il numero successivo e lo annota qui. (Le porte di rete di Cue tra primario e secondario sono un'altra cosa: si scelgono nella fase 3 e si annotano in 13.)

## Versioni delle librerie (verificate il 4, 9, 14 e 20/11/2026; il 3/12 solo quelle del sito; il 18/12 tutte)
Tauri 2.13.1 (richiede Rust 1.92) · tauri-build 2.8.1 · @tauri-apps/cli 2.13.1 e api 2.13.0 · plugin dialog 2.9.0, opener 2.7.3, clipboard-manager 2.5.0, single-instance 2.5.5 · React 19.3.1 · TypeScript 7.1.2 · Vite 8.4.4 · zustand 5.1.0 · cpal 0.18.2 · symphonia 0.5.5 · windows 0.62.2 (Granvelo con `Win32_Media`) · pnpm 10.28 · ProseMirror (model 1.25.13, view 1.44.4) · docx 9.18.0 · fflate 0.8.4 · vitest 5.1.2 · jsdom 31.3.0 · @resvg/resvg-js 2.6.2 · ureq 3.5 (fermo: la 3.6 passa ad aws-lc) · sha2 0.11.1 · serde 1.0.229 · serde_json 1.0.154 · winreg 0.56.0 · tempfile 3.27.0 · serialport 4.10.1 · three.js 0.187.0 · `zip` 9.10.0 · `pdfjs-dist` 6.5.438 · `pdf-lib` 1.17.1 (solo sviluppo) · `hmac` 0.13.0, `if-addrs` 0.16.0, `getrandom` 0.4.4 (anche Diaframma e Granvelo, per il codice del telefono) · qrcode 0.15.0 · fontdb 0.24.0 · base64 0.23.1 · **sito: Astro 7.5.2, Pagefind 1.6.0** (Starlight scartato; `@astrojs/check` non usato perché non supporta TypeScript 7).
