# Theatre Suite — istruzioni per Claude Code

Famiglia di app desktop per il teatro (Windows 10/11), coordinate da un launcher unico. Repository pubblico
`tommi-tr/theatre-suite`. Tommaso non è uno sviluppatore: spiega cosa eseguire, dove e cosa dovrebbe vedere.

## Prima di lavorare
Leggi **`docs/00_indice_e_stato.md`** (stato di ogni app, problemi aperti, flusso tecnico, quale documento aprire).
Gli altri documenti si aprono solo se servono. Il codice vince sempre sui documenti: se divergono, correggi il documento.

## Lingua e stile
- Rispondi in italiano; codice, nomi di file e commit in inglese. Messaggi brevi, solo l'essenziale.
- Nel resoconto finale non elencare ciò che è andato a buon fine: solo cosa non è riuscito e perché, decisioni prese da solo (una riga di motivo), problemi e rischi, cosa resta (in ordine di priorità).
- Le scelte ordinarie di grafica e interfaccia le prendi tu, coerenti con la suite. Chiedi prima, con anteprima, solo per modifiche importanti (palette, stile generale, struttura delle schermate, nuove modalità, collegamento tra le app).
- Nuova app: poche domande mirate, breve specifica, aspetta l'ok prima di scrivere codice.

## Regole del codice
- Grafica solo da `packages/ui` (`theme.css`, `components.tsx`, `icons.tsx`, `tokens.css`); ogni app aggiunge solo il proprio accento. Un componente usato da due app nasce in `packages/ui` ed è annotato in `docs/02_design.md`.
- Il modello dello spettacolo e i motori (audio, DMX) stanno in `crates/` / `packages/`, condivisi.
- Testi: l'inglese è la chiave, l'italiano nel dizionario dell'app; un test controlla che ogni chiave sia tradotta.
- File dell'utente: formati leggibili e versionati, campi sconosciuti conservati, scritture atomiche. Nessuna retrocompatibilità fino alla prima pubblicazione (vedi 00).
- Offline, nessun dato fuori dal computer senza scelta esplicita, installazione innocua (per utente, senza amministratore).
- Mai due file che differiscono solo per le maiuscole (Windows).
- Prima di scegliere versioni di librerie, controlla quelle attuali e dillo.
- Ogni consegna cambia la versione dell'app (`package.json`, `src-tauri/Cargo.toml`, `tauri.conf.json`, riga in `Cargo.lock`) e deve avere la build verde su GitHub Actions: dopo ogni push controlla l'esito.
- Rilasci: li crea la CI dai tag `<app>-v<versione>`, che spinge l'utente uno alla volta. Non creare tag né rilasci, non unire PR senza richiesta.
- Mai dati veri (messaggi, rubriche, copioni, foto) nella repository pubblica.

## Comandi
`pnpm install` · `pnpm -r typecheck` · `pnpm --filter <app> exec vitest run` ·
`cargo test -p suite-link -p launcher-core -p theatre-project -p audio-engine -p dmx-engine -p cue` ·
anteprima di un'app nel browser: `/?demo` (porte: Diaframma 1420, Bardo 1421, Cantinella 1422, Granvelo 1423, launcher 1424, Cue 1425, sito 1426).
Librerie Linux per compilare i crate Tauri: `libwebkit2gtk-4.1-dev libgtk-3-dev libasound2-dev libsoup-3.0-dev librsvg2-dev libudev-dev`.

## Documentazione: regola di chiusura
A fine lavoro, **nello stesso ramo del codice**:
1. aggiorna la riga dell'app in `docs/00_indice_e_stato.md` (versione, stato, prossimo passo) e i problemi aperti;
2. aggiorna la specifica dell'app (il dettaglio di ciò che è finito vive lì, in 00 resta una riga);
3. aggiungi le decisioni importanti a `docs/decisions.md` (data · app · decisione);
4. per il sito, aggiungi una riga a `apps/site/src/data/changes.ts` a ogni rilascio.
Il Progetto Claude per le chat normali legge `main`: i documenti arrivano lì solo dopo l'unione.
