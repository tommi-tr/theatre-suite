# 12 — Giro di dicembre: piano di lavoro (23/12/2026)

Piano operativo del lavoro chiesto da Tommaso il 23/12/2026. Serve a riprendere se il lavoro si interrompe.
A lavoro finito il dettaglio passa nelle specifiche delle app e questo file resta come riassunto.

## Richieste e risposte dell'utente
1. **Diaframma, Console**: nuova schermata ispirata alla console di un DJ, con la stessa scaletta di Spettacolo, divisa in due; due o più brani insieme; velocità, equalizzatore con preset o disegnando la curva, crossfade manuali, volumi, preascolto, uscite diverse. Per chi interviene dal vivo, non per i DJ.
2. **Diaframma, Prove**: controllare e finire. Più sorgenti preparate insieme, ognuna con uscita, volume, velocità; equalizzatore modificabile e facile da trovare.
3. **Sito**: pagina per coordinare le prove (ciò che fa Cantinella con date, disponibilità e piano), senza account, un link per ogni sessione. **Indipendente da Cantinella**, che resta com'è.
4. **Launcher**: via la gestione degli spettacoli. Resta solo la pagina delle app (versioni, aggiornamenti, vecchie versioni). Le versioni si leggono e si scaricano **dal sito**, così la repository potrà diventare privata.
5. **Video**: nuova app per tutto ciò che è proiettato, tolta da Cue. PowerPoint integrato con facilità. **La sera si apre solo Cue**, che legge il file di Video e proietta da sé, come fa con Diaframma e Granvelo.
6. **Cue**: controller PlayStation; finire le cose rimandate.
7. **Granvelo**: schema luci ridisegnato nell'estetica della suite.
8. **Apple**: versione macOS di ogni app. Nessun account Apple Developer (firma ad hoc), l'utente ha un Mac per provare.
9. Lavoro in autonomia: PR, unioni, tag e rilasci li fa Claude (un tag alla volta, solo con tutto verde).

## Contratti fra i pezzi
### Elenco delle versioni sul sito
`GET <sito>/api/releases.json`:
```json
{ "format": "theatre.releases", "formatVersion": 1, "generatedAt": "ISO",
  "apps": { "diaframma": [ { "version": "0.4.0", "published": "ISO", "notes": "…", "files": [
    { "platform": "windows", "arch": "x64", "kind": "installer", "name": "Diaframma_0.4.0_x64-setup.exe", "size": 1, "sha256": "hex", "url": "https://<sito>/api/download/diaframma-v0.4.0/Diaframma_0.4.0_x64-setup.exe" },
    { "platform": "macos", "arch": "universal", "kind": "app-archive", "name": "Diaframma_0.4.0_universal.app.tar.gz", "size": 1, "sha256": "hex", "url": "…" },
    { "platform": "macos", "arch": "universal", "kind": "dmg", "name": "Diaframma_0.4.0_universal.dmg", "size": 1, "sha256": "hex", "url": "…" },
    { "platform": "any", "arch": "any", "kind": "extra", "name": "Diaframma-Chrome-extension.zip", "size": 1, "sha256": "hex", "url": "…" } ] } ] } }
```
Le versioni sono dalla più nuova. `GET <sito>/api/download/<tag>/<file>` risponde 302 verso l'indirizzo temporaneo di GitHub (il sito usa un token di sola lettura nella variabile `GITHUB_RELEASES_TOKEN`, facoltativo finché la repository è pubblica). Il launcher prova prima il sito, poi GitHub finché è pubblico; installa solo file con SHA-256.

### Video
Identificativo `it.theatresuite.video`, file `.tvideo` (zip con `show.json` + immagini; i video restano fuori con percorso relativo e SHA-256), porta di sviluppo 1427, accento ciano "fascio". Disegno e regole delle proiezioni in `packages/projection`, usato identico da Video e da Cue; la parte Rust (finestre d'uscita, protocollo dei video, PowerPoint) in `crates/projection`.

## Ordine
| Fase | Lavori | Stato |
|---|---|---|
| 1 | Diaframma · Sito (prove online + versioni) · Launcher · Granvelo schema · Video, in parallelo su rami locali | in corso |
| 2 | Cue: controller, cose rimandate; poi proiezioni lette da Video; Video nel launcher e nel sito | da fare |
| 3 | Revisione, tutto verde, unione in `main` | da fare |
| 4 | macOS: base comune (barra del titolo, tasti, apertura dei file, firma ad hoc, CI) poi app per app, launcher e sito | da fare |
| 5 | Revisione, unione, documenti, tag uno alla volta | da fare |
