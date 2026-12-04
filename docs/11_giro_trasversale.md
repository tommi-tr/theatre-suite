# 11 — Giro trasversale (16 novembre 2026): barra del titolo, "Torna al launcher", conferme, impostazioni

Ramo `suite-coerenza` (PR #5 verso `main`). Versioni: launcher **0.4.0**, Diaframma **0.3.0**, Bardo **0.2.0**, Cantinella **0.9.0**. Granvelo esclusa. Questo documento è il dettaglio; in 00 resta una riga, in 02 le regole di grafica.

## Barra del titolo (regola unica, `TitleBar` in `packages/ui`)
- **Launcher**: logo + scritta "Theatre Suite" (unica eccezione: ha il nome perché è la casa della suite); la versione a destra.
- **Tutte le altre app**: in alto a sinistra **solo il logo dell'app**, mai il nome del programma. Accanto: **nome dello spettacolo**, poi `/`, poi **nome del file** (senza estensione per Cantinella, con estensione in Diaframma; Bardo mostra il nome del file e, per un copione senza spettacolo, `TITOLO — file`). Un documento che non appartiene a uno spettacolo mostra logo + nome del file (in grassetto) e basta. Un file mai salvato mostra "Non ancora salvato" al posto del nome.
- Il gruppo **logo + spettacolo / file** è **un solo pulsante "Torna al launcher"**: nessun altro logo o icona si aggiunge lì. Al passaggio del mouse tutto il gruppo si colora con il colore dello spettacolo (sfondo tenue, `rgba(var(--show-rgb) …, 0.22)`); tooltip "Torna a Theatre Suite · <spettacolo> · Ctrl Maiusc L". Compare solo se lo spettacolo è riconosciuto (`progetto.theatre` accanto al file) **e** il launcher è installato; altrimenti è un'etichetta normale.
- **Scorciatoia Ctrl+Maiusc+L** (cattura sulla finestra). Conflitto risolto: il Lock di Diaframma ora scatta solo con Ctrl+L **esatto** (senza Maiusc/Alt). Granvelo, quando sarà collegata, deve fare lo stesso (nota in 10).
- La versione ("Diaframma 0.3.0") sta **sempre a destra**, prima dei pulsanti della finestra. Quando manca spazio cedono prima il testo di salvataggio e il nome del file (minimo 80 px); il nome dello spettacolo resta leggibile (minimo 90 px).
- Azioni a destra: solo icona con tooltip (Guida, Impostazioni, annulla/ripeti…); il menu **File** ha sempre l'etichetta "File" (Diaframma: prima "Salva", ora "File").
- L'icona `launcher` **non serve più** (il blocco cliccabile è il logo stesso): se resta in `icons.tsx` si può togliere.

## Come funziona "Torna al launcher"
- Crate nuovo **`crates/suite-link`** (10 test): `show_dir_from_args` (legge `--show <cartella>`, `--show=<cartella>` o un percorso `.theatre`), `find_launcher` (registro `Uninstall\Theatre Suite`, `DisplayIcon` / `InstallLocation`; altrimenti `%LOCALAPPDATA%\Theatre Suite\Theatre Suite.exe`), `open_launcher(cartella)` (su Windows chiama `AllowSetForegroundWindow` con il collegamento a `user32` e avvia staccato). Usato dalle app e da `launcher-core` (`show_requested`).
- Ogni app ha i comandi Tauri `launcher_available` e `open_launcher`. Il launcher è a istanza unica: riceve l'argomento, emette `open-show`, la finestra viene in primo piano e apre lo spettacolo.
- `packages/core`: `findShow(percorsoFile, io)` legge l'indice accanto al file e restituisce `ShowInfo` con `dir`; `packages/ui`: hook `useBackToLauncher(show, io, testo)`.
- Nel browser (`/?demo`) le tre app mostrano uno spettacolo finto e il pulsante funziona come prova (scrive in console).

## Conferme (decisione B)
Finestra **in-app** nel tema dell'app (niente pop-up di sistema): `confirmSave` (Annulla · Non salvare · **Salva**; Invio = Salva, Esc / X = Annulla) e `confirmYesNo` (Annulla · azione; l'azione in rosso se distrugge qualcosa). `ConfirmHost` va montato una volta per app. Chiudere la finestra o aprire un file con modifiche non salvate può ora essere **davvero annullato**. Sostituiscono: `confirmDiscard` (Diaframma, Bardo, Cantinella), `confirmBox` (Diaframma), `confirmAsk` (Bardo). `Dialog` accetta `closeLabel` (nome accessibile della X: passare la parola tradotta).

## Impostazioni e testi uniformi
- Aspetto: **Chiaro · Scuro · Come il sistema** (etichetta "Appearance" / "Aspetto", testo inglese "Like the system"); lingua: **Italiano · English** (`LANGS` in core ha questo ordine); pulsante **Fatto** con spunta in tutte le finestre di impostazioni (anche Cantinella, che non l'aveva).
- **Diaframma**: lingua iniziale = lingua del sistema (italiano se `navigator.language` è italiano, altrimenti inglese); chi ha già un valore salvato lo tiene.
- **Bardo**: nastro dei comandi con scorrimento laterale sotto 1100 px (ombra sul bordo che mostra che c'è altro); elenco scorciatoie tradotto.
- Italiano: allineati "Torna al 100%", "Riduci a icona", "Impossibile aprire {name}.", "copia conservata", "Questo non è un copione di Bardo.". Restano diverse per motivo di contesto (Direction/Regia, Format/Formato, Time/Ora, Next/Successivo, Who wrote it…).

## Altre modifiche
- Launcher: icona Granvelo in **magenta #C2349F** (pagina, `apps.ts`, generatore icone: **rigenerare le immagini con `pnpm --filter launcher icons`** se non già fatto); porta 1424; dati finti 0.4.0.
- Test: `findShow` (3 test in Cantinella), `suite-link` 10, `launcher-core` 15, `theatre-project` 26.

## Resta da fare (non incluso in questo giro)
1. **Menu condiviso** in `packages/ui` al posto di `df-menu` / `bd-menu` / `cn-menu` (stesso aspetto e tastiera).
2. Icone `import` / `export` e loro uso al posto di sostituti.
3. (fatto) Immagini dell'icona del launcher rigenerate con il magenta di Granvelo.
4. Contrasto di alcuni testi tenui (`--text-3` su fondi chiari, rapporto dell'audit), `.df-inline-select` senza contorno al focus, segmenti "Maiuscoletto", raggruppare chip / stati vuoti / righe di impostazioni in componenti condivisi, dimensioni delle icone dei pulsanti.
5. Passare `closeLabel` tradotto a tutte le finestre `Dialog` (oggi solo le conferme).
6. Prova su Windows reale di "Torna al launcher" (registro, primo piano della finestra, Ctrl+Maiusc+L).
