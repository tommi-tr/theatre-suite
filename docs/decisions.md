# Decisions

- 2026-11-04 · Monorepo with pnpm workspaces: `apps/*`, `packages/ui`, `packages/core`. One Cargo workspace at the root.
- 2026-11-04 · Shared UI written as plain React components + one CSS file of design tokens (no UI framework), so every app gets the same look with no extra weight.
- 2026-11-04 · i18n: tiny in-house helper (English text as key, Italian dictionary). No external library.
- 2026-11-04 · Fonts Geist / Geist Mono bundled through @fontsource (offline).
- 2026-11-04 · Windows installer: NSIS, per-user (no admin rights), WebView2 bootstrapper embedded.
- 2026-11-09 · One launcher for the whole suite. A show is a folder with an index file `progetto.theatre` (JSON, versioned, unknown fields preserved). Apps stay separate programs; the launcher lists and opens their documents. No links between documents in the launcher for now.
- 2026-11-09 · Show model and launcher logic live in Rust crates (`theatre-project`, `launcher-core`) with tests, so they can be checked without compiling the Tauri window.
- 2026-11-09 · Copy of a show = new folder with all the files, nested in `Copie/` of the original or anywhere the user chooses; copies are listed inside the original's card.
- 2026-11-09 · Weekly update check: only looks, never downloads or installs; starts only after a first-run notice; the user can turn it off.
- 2026-11-09 · Bardo: the page is an editable document (ProseMirror) paginated live with spacers; automatic blocks (title page, characters, lists) are written by Bardo from the script data.
- 2026-11-09 · Bardo: all non-text data (characters, categories, format…) lives in the document attributes, so undo covers it.
- 2026-11-09 · Bardo: old versions are kept gzip-compressed inside the .bardo file and are never exported.
- 2026-11-09 · Bardo: PDF = the pages on screen, printed by WebView2 PrintToPdf on Windows (system print window elsewhere). Word (.docx) and LibreOffice (.odt) use named paragraph styles and common system fonts.
- 2026-11-09 · Bardo: import of .docx/.txt by rules and statistics, no AI.
- 2026-11-09 · Bardo accent: copper (rame); icon: "battute".
- 2026-11-14 · Cantinella: one JSON file per production (`.cantinella`, format 1), sections as keys of `data`, unknown keys kept. Frame "C": sections on top, parts on the left. Accent slate (ardesia), icon "Telaio".
- 2026-11-14 · Shared: `TitleBar` takes `show` (show name + colour band) and `version`; `StatusLight`, `CopyPreview` in `packages/ui`; show index reading and show colour in `packages/core` (`show.ts`), reused by the launcher.
- 2026-12-03 · Bardo 0.3: the .bardo format is forward and backward compatible. Only optional fields are added, unknown fields and blocks are kept or opened as text, a newer file opens with a notice; `formatVersion` changes only if an old Bardo could lose data.
- 2026-12-03 · Bardo: images live inside the .bardo file as `auto` blocks (kind `image`, data URL, longest side ≤ 2000 px).
- 2026-12-03 · Bardo: system fonts listed by the Rust side (`fontdb`); Word/LibreOffice exports name the same font.
- 2026-12-03 · Bardo: "only the pages that changed" compares a fingerprint of each page (text, position, header/footer) with the last PDF or print.
- 2026-12-03 · Bardo: spelling with Hunspell dictionaries read by the `spellbook` crate (MPL-2.0), built into the program (Italian: GPL-3.0 dictionary of the Italian Writing Aids, English: en_GB, MIT/BSD; licences in `apps/bardo/src-tauri/dictionaries`). Same results on every computer, offline; the system spelling of the web view is turned off. Personal dictionary in the settings, "Ignore all" in the script data.
- 2026-11-16 · Granvelo phase 0: one flat JSON file per show (`.granvelo`, `app: "granvelo"`, `format: 1`), stable opaque ids, metres with origin at the centre of the proscenium (X left→right from the audience, Y upstage, Z up), `universe: 1` on every light, aim as a target point, unknown top-level keys kept.
- 2026-11-16 · Granvelo memories: one binding per document — `address` (default, 512 DMX values) or `fixture` (values per light and channel position); switching converts every memory with the current patch. Groups and Grand Master are output masters, not recorded in memories.
- 2026-11-16 · Granvelo crossfade reference in TypeScript (`apps/granvelo/src/model/crossfade.ts`) with test vectors that the Rust DMX engine (phase 1) mirrors: fade in for rising intensity, fade out for falling, fade in for everything else, delay, move in dark, rounding floor(x + 0.5).
- 2026-11-16 · Granvelo settings split: what belongs to the show (memory binding, default crossfade, emergency memory) is in the file; what belongs to the computer (language, theme, units, DMX device, preview detail) in the app's data folder. Same Settings window.
- 2026-11-16 · Shared: `GRANVELO_LOGO` (geometry + stroke per size) and icons `blackout`, `ftb`, `emergency`, `bench`, `stage`, `plug` in `packages/ui`; the launcher's "Luci" placeholder uses the Gelatina accent and the Banco icon (launcher 0.4.1).

## Sintesi per date, 9/11–4/12/2026 (dal vecchio indice; il dettaglio è nelle specifiche)
- **9–15/11**: launcher unico, app separate, progetto = cartella con `progetto.theatre`; app installate e aggiornate dal launcher su richiesta; nessuna retrocompatibilità fino alla prima pubblicazione; Cantinella locale e offline; solo Windows; rilasci per tag per app; specifica di Granvelo.
- **16/11**: barra del titolo uguale e "Torna al launcher" (`suite-link`), conferme in-app, impostazioni uniformi; repository pubblico, rilasci e feedback in `theatre-suite`, nessuna licenza per ora; Granvelo: accento Gelatina, icona Banco, Show "Nastro", Open DMX a 30 aggiornamenti al secondo, Blackout / FTB / Grand Master solo sulle intensità, nessun buio alla disconnessione, in Blind nulla va all'uscita.
- **17/11 (Granvelo)**: completo alla 0.6.0, formato 1; bocciate "Punta qui", "Trova", taratura teste mobili; Indietro con i tempi della memoria precedente; Emergenza bloccante; Lock = Ctrl L esatto; stampe di sistema.
- **20/11 (Cue)**: specifica e design; fase 0 (motori in crate condivisi, Cue nel launcher); fasi 1–5 e revisione 0.6.1 (dettaglio in 13); stile di risposta sintetico.
- **21/11 (launcher 0.4.5)**: Granvelo entra nel launcher come app installabile; documenti `.granvelo` formato 1; tag dei rilasci spinti uno alla volta.
- **3–4/12 (sito)**: sito statico in `apps/site` (Astro, senza Starlight), Vercel in un sottodominio di `tomru.it` (provvisorio `suite.tomru.it`); gli .exe restano nei rilasci di GitHub; **nascosto** fino alla prima pubblicazione; suite gratuita (Vercel Hobby; link PayPal per offerte); stile "Programma di sala" (scartate A e C); colori e caratteri condivisi (`tokens.css`); niente tracciamento né cookie; **versione inglese** sotto `/en/`; installazione dal launcher messa in evidenza e avviso Windows spiegato in parole semplici (finestra sulla home); niente verifica SHA-256; FAQ in gruppi con la filosofia della suite (file tuoi, niente AI, non sostituisce l'artista, niente online); pagine di istruzioni per app vuote fino alla versione 1; mappa del sito in pagina propria; Novità con una riga per versione e citazioni di Shakespeare per le prime release; privacy e condizioni approvate. Dettaglio in 14.
2026-12-05 · Granvelo, Cue · Granvelo e Cue salgono a 0.6.2 (schema luci, telefono, banchi, controller PlayStation al posto dell'Arduino); il ramo è stato aggiornato con main.
- **11/12 (sito 0.5.2)**: interruttore `DOWNLOADS_ENABLED` (oggi `false`): il sito va online con i pulsanti di download inerti e l'avviso "Per ora non ci sono release"; nessun link agli installer nelle pagine. Resta `HIDDEN = true`. Dettaglio in 14.
2026-12-12 · Suite (packages/ui) · Con il touchpad i fader seguono le dita (rotella invertita rispetto al mouse); il touchpad si riconosce dai passi della rotella non multipli di 120.
2026-12-12 · Granvelo, Cue · "Parte da sola" si spunta sulla memoria che parte senza GO (non più sulla precedente); le memorie tolte dalla sequenza restano al loro posto come "saltate" (`skip` nel file), con la scelta se contarle nella numerazione.
2026-12-12 · Granvelo · Con "Muovi al buio" una testa mobile accesa ai due capi si abbassa nella prima metà, si sposta e risale nella seconda (stessa durata); per transizione si possono tenere accese alcune teste (`transition.stayLit`).
2026-12-12 · Granvelo · Blind si apre anche sulla memoria in scena; all'uscita, se è cambiata, si chiede se portare le modifiche in scena.
2026-12-12 · Granvelo · Proprietà della luce in quattro schede (Luce, Posizione, Canali, Gruppi) invece di una colonna unica: deciso senza anteprima, su richiesta di trovare più facilmente canali e gruppi.
2026-12-12 · Cue · Il puntino del GO sta sul testo nel punto scelto e si trascina in Prepara; un clic su un GO già dato lo rimette in standby e lo spettacolo riparte da lì.
2026-12-12 · Launcher · "Aggiorna tutto" mette in coda gli aggiornamenti delle app installate e li fa uno alla volta, il launcher per ultimo; "Usa una vecchia versione" è dentro "Tutte le versioni".
2026-12-12 · Bardo · "Margini speculari" diventa "Fronte-retro": anche intestazione e piè di pagina si specchiano sulle pagine pari, come in LaTeX (twoside).
2026-12-14 · Diaframma · Tolto il Launchpad (modalità, impostazioni, suoni standard); resta solo il rintocco di Test uscita, su un piccolo motore suo.
2026-12-14 · Diaframma · In Prove il registro delle modifiche (uscita e volume dei programmi, volume delle uscite) si riapplica solo alla chiusura o dopo un crash, non più a ogni aggiornamento: era il motivo per cui l'uscita scelta tornava indietro. Ogni sorgente ha anche l'elenco Uscita, oltre al pallino da trascinare.
