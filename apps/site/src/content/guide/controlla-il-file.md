---
title: Controlla che il file sia quello giusto
description: "Per chi vuole essere sicuro: come confrontare l'impronta SHA-256 di un installer."
section: Per esperti
order: 4
---

Non è un passaggio necessario: se scarichi gli installer da questo sito, funziona tutto anche senza. Serve solo a chi vuole la certezza che il file non sia stato alterato.

1. **Trova l'impronta**

   Nella pagina [Scarica](/scarica/), in fondo, c'è l'impronta SHA-256 di ogni file.

2. **Calcola quella del tuo file**

   Apri PowerShell nella cartella dei download e scrivi, cambiando il nome del file:

   ```
   Get-FileHash .\NomeDelFile.exe -Algorithm SHA256
   ```

3. **Confrontale**

   Il valore nella colonna `Hash` deve essere identico a quello del sito. Se è diverso, non installare il file e scaricalo di nuovo.
