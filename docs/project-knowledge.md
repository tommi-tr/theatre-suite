# Theatre Suite — sintesi per le chat normali (Progetto Claude)

Testo pensato per essere incollato nelle istruzioni, o caricato come conoscenza, del Progetto Claude usato nelle
chat normali (non Claude Code). Aggiornato al 2026-12-04 leggendo il repository `tommi-tr/theatre-suite`
(branch `main`). Per i dettagli di un'app vedi `docs/<app>/`; le decisioni stanno in `docs/decisions.md`.

## Cos'è
Famiglia di app desktop per il teatro, solo **Windows 10/11** (Tauri 2 + React 19 + TypeScript, parte nativa in Rust).
Ogni app si installa e funziona da sola; condividono aspetto e componenti. Utenti: compagnie amatoriali e piccole
produzioni, quindi parole semplici e nessun gergo non spiegato. Italiano predefinito, inglese previsto
(il testo inglese è la chiave del dizionario). Gli installer non sono firmati (Windows mostra "Windows ha protetto il PC").
Nessuna licenza scelta: codice visibile, tutti i diritti riservati.

## App e stato (versioni lette dai `package.json`)

| App | Versione | Cosa fa | File |
|---|---|---|---|
| Launcher | 0.4.6 | Un posto per gli spettacoli: ogni spettacolo è una cartella con `progetto.theatre`; elenca i documenti delle app, li apre, copia lo spettacolo (versioni di tournée), mostra e installa app e versioni | `progetto.theatre` |
| Diaframma | 0.3.2 | Cue audio (GO con la barra spaziatrice) e controllo dei lettori audio aperti durante le prove; estensione Chrome opzionale e pagina per il telefono | `.diaframma` (formato 3) |
| Bardo | 0.3.1 | Scrittura dei copioni su pagine vive: battute, didascalie, atti e scene, personaggi, elenchi automatici; modelli di formato; esporta PDF, Word, LibreOffice, testo; correttore ortografico integrato | `.bardo` |
| Cantinella | 0.9.0 | Produzione: prove e disponibilità, budget, reparti e contatti, tournée, calendario; locale e offline | `.cantinella` (formato 1) |
| Granvelo | 0.6.1 | Luci: allestimento con palco 3D, banco, memorie, sequenza dello spettacolo, uscita DMX (cavi USB-DMX) | `.granvelo` (formato 1) |
| Cue | 0.6.1 | Regia dal vivo: l'unica schermata da guardare in scena; si posizionano i GO sul copione e si comanda luci, audio, immagini e video; un secondo computer può condurre alla pari | `.tcue` |
| Sito | 0.5.0 | Sito statico (Astro) di download e guide, italiano e inglese | — |

Nota: nel `README.md` principale la tabella elenca ancora solo Launcher, Diaframma, Cantinella e Bardo; Granvelo, Cue
e il sito non ci sono ancora.

Accenti di colore: Bardo rame, Cantinella ardesia, Granvelo gelatina (magenta), Diaframma indaco, Cue gesso.
Nei reparti di Cue: luci magenta, audio indaco, proiezioni ciano.

## Struttura del repository
```
apps/       launcher, diaframma, bardo, cantinella, granvelo, cue, site
packages/   ui (identità visiva e componenti), core (lingue, temi, undo/redo, formattazione, show.ts), show-files (lettura file di Diaframma e Granvelo)
crates/     theatre-project (modello dello spettacolo), launcher-core, suite-link, audio-engine, dmx-engine
docs/       specifiche e note per sviluppatori, una cartella per app + decisions.md
```
Monorepo pnpm + un solo workspace Cargo. Node ≥ 22.12, pnpm 10, Rust stabile (MSVC su Windows).
Una build di installer Windows per app con GitHub Actions a ogni push; i rilasci sono tag `<app>-v<semver>` su GitHub
e il launcher installa e aggiorna le app da lì (controllo settimanale, mai download automatico).

## Scelte di fondo da ricordare
- Uno spettacolo = una cartella con l'indice `progetto.theatre` (JSON versionato; i campi sconosciuti si conservano).
  Le app restano programmi separati; il launcher apre i loro documenti.
- Tutti i formati di file: JSON (o contenitore) versionato, campi sconosciuti mantenuti, scritture atomiche, autosalvataggio
  e recupero dopo crash. Cantinella e Granvelo sono al formato 1 e lo tengono finché la suite non è pubblicata.
- Interfaccia grafica solo da `packages/ui` (componenti React semplici + un CSS di token, nessun framework UI);
  un componente usato da due app va lì. Caratteri Geist / Geist Mono inclusi offline.
- Motori condivisi: l'audio di Diaframma (`audio-engine`) e il DMX di Granvelo (`dmx-engine`) sono crate usati anche da Cue.
  Durante lo spettacolo è aperto un solo programma; il cavo DMX lo apre un programma alla volta.
- Bardo: documento ProseMirror impaginato dal vivo; PDF = le pagine a schermo; importazione .docx/.txt con regole, senza AI;
  formato compatibile avanti e indietro (solo campi opzionali aggiunti); correzione con dizionari Hunspell dentro il programma.
- Granvelo: metri con origine al centro del boccascena, canali DMX da 1, crossfade di riferimento in TypeScript che il motore Rust rispecchia.
- Installer: NSIS per utente (senza diritti di amministratore), WebView2 incluso.

## Stato noto e cose aperte
- Granvelo: tutte le fasi fatte (306 test verdi all'ultima nota), ma **mai provato con un cavo USB-DMX vero né su Windows reale**.
- Cue: spec e design approvati il 20/11/2026; piano in `docs/cue/WORKPLAN.md`. Prova a due computer con `--instance <n>`.
- Il sito è nascosto ai motori di ricerca (`HIDDEN = true`) e usa un indirizzo provvisorio.
- Il `README.md` principale va allineato (vedi nota sopra).

## Come lavorare con me (per le chat)
Il repository è la fonte di verità: se questa sintesi e il codice divergono, vale il codice. Quando serve modificare il
codice si usa Claude Code, non la chat. Qui in chat si discute di scelte, testi, specifiche e documentazione.
