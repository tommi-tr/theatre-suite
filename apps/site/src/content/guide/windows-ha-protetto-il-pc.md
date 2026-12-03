---
title: «Windows ha protetto il PC»
description: Perché compare questa schermata, come procedere e come controllare che il file sia quello giusto.
section: Per iniziare
order: 2
next: il-tuo-primo-spettacolo
---

Windows mostra questa schermata per i programmi che non hanno una firma digitale riconosciuta. Gli installer di Theatre Suite non sono ancora firmati, quindi Windows li tratta con cautela. La firma digitale è un servizio a pagamento e non è ancora stata attivata.

## Come procedere

1. **Clicca «Ulteriori informazioni»**

   È un link sotto il messaggio. Subito dopo compare il nome del file e l'editore, che sarà «sconosciuto».

2. **Controlla il nome del file**

   Deve essere quello che hai appena scaricato, per esempio `Theatre.Suite_0.4.5_x64-setup.exe`.

3. **Clicca «Esegui comunque»**

   Il pulsante compare solo dopo il primo passo. L'installazione parte.

## Controlla il file

Scarica gli installer solo da questo sito o dalla pagina dei rilasci su GitHub. Se vuoi essere sicuro, confronta l'impronta SHA-256: nella pagina [Scarica](/scarica/) trovi quella di ogni file.

Per calcolarla sul tuo computer apri PowerShell nella cartella dei download e scrivi, cambiando il nome del file:

```
Get-FileHash .\NomeDelFile.exe -Algorithm SHA256
```

Il valore che compare nella colonna `Hash` deve essere identico a quello scritto sul sito. Se è diverso, non installare il file e scaricalo di nuovo.
