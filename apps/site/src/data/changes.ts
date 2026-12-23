/**
 * One line per release: what changes for the person who uses it. Written by hand, because the
 * GitHub releases have no notes. Add a line here when a new version is published; a release without
 * a line simply shows none. Key: the release tag.
 */
export const CHANGES: Record<string, { it: string; en: string }> = {
  "launcher-v0.4.9": { it: "Più sicuro: installa solo versioni verificate e non apre file fuori dalla cartella dello spettacolo; scaricamenti lenti non si interrompono più.", en: "Safer: installs only verified versions and opens no file outside the show folder; slow downloads no longer stop halfway." },
  "cue-v0.6.4": { it: "Abbinamento fra due computer più sicuro e invio dello spettacolo solo al computer abbinato.", en: "Safer pairing between two computers; the show is sent only to the paired computer." },
  "diaframma-v0.3.4": { it: "L'estensione Chrome usa una porta sua (va reinstallata) e funziona anche con Cue aperta; telecomando da telefono più robusto, con codice nuovo a ogni accensione.", en: "The Chrome extension uses its own port (reinstall it) and works with Cue open too; a sturdier phone remote with a new code every time it is turned on." },
  "granvelo-v0.6.4": { it: "Avvio più leggero e telecomando da telefono più robusto, con codice nuovo a ogni accensione.", en: "Lighter start and a sturdier phone remote with a new code every time it is turned on." },
  "bardo-v0.3.3": { it: "Avvio più leggero e librerie aggiornate, senza cambiamenti visibili.", en: "Lighter start and updated libraries, no visible changes." },
  "cantinella-v0.9.1": { it: "Librerie aggiornate, senza cambiamenti visibili.", en: "Updated libraries, no visible changes." },
  "bardo-v0.3.2": { it: "Pagine fronte-retro con intestazioni speculari, ripristino dei predefiniti in Formatta e barra Componi più ordinata.", en: "Two-sided pages with mirrored headers, restore defaults in Format and a tidier Compose ribbon." },
  "launcher-v0.4.8": { it: "Aggiorna tutto con un clic; la scelta di una vecchia versione sta in Tutte le versioni.", en: "Update everything in one click; choosing an old version lives in All versions." },
  "diaframma-v0.3.3": { it: "In Prove l'uscita scelta resta (prima tornava indietro da sola) e ogni sorgente ha il suo elenco Uscita; tolto il Launchpad.", en: "In Rehearsal the chosen output stays (it used to jump back by itself) and every source has its own Output list; the Launchpad is gone." },
  "granvelo-v0.6.3": { it: "Blind sulla memoria in scena, teste mobili che si spostano al buio, memorie saltate, gruppi più facili, tasti in Allestimento.", en: "Blind on the memory on stage, moving heads that move in the dark, skipped memories, easier groups, keys in Setup." },
  "cue-v0.6.3": { it: "Puntino dei GO sul testo, GO spostabili trascinandoli, clic su un GO passato per ripartire da lì.", en: "GO dots on the text, GOs moved by dragging, click a past GO to start again from there." },
  "launcher-v0.4.6": { it: "Allineato alle ultime versioni delle app, senza cambiamenti visibili.", en: "Aligned with the latest app versions, no visible changes." },
  "bardo-v0.3.1": { it: "Copia per più personaggi, colori di evidenziazione e interlinea a mano.", en: "Copy for several characters, highlight colours and manual line spacing." },
  "diaframma-v0.3.2": { it: "Motore audio rinnovato dietro le quinte; si usa come prima.", en: "Audio engine rebuilt behind the scenes; it works as before." },
  "launcher-v0.4.5": { it: "Granvelo e Cue compaiono tra le app che puoi installare.", en: "Granvelo and Cue appear among the apps you can install." },
  "cantinella-v0.9.0": { it: "Versione completa: prove, disponibilità, costi e tournée.", en: "Complete version: rehearsals, availability, costs and touring." },
  "cue-v0.6.1": { it: "Prova di affidabilità nelle Impostazioni e registro della serata.", en: "Reliability test in Settings and a log of the evening." },
  "granvelo-v0.6.1": { it: "Motore DMX condiviso con Cue; si usa come prima.", en: "DMX engine shared with Cue; it works as before." },
  "cue-v0.6.2": { it: "Nelle Impostazioni l'Arduino lascia il posto al controller PlayStation (in sviluppo); F13 resta valido come GO.", en: "In Settings the Arduino gives way to the PlayStation controller (in development); F13 still works as GO." },
  "granvelo-v0.6.2": { it: "Schema luci per americane, pagina per il telefono, banchi più comodi nello Show e nuove lampadine.", en: "Light plot by truss, a phone page, handier faders in Show and new bulb fixtures." },
};

/** The news of the site itself, newest first. One line for every version that people notice. */
export const SITE_CHANGES: Array<{ version: string; day: string; it: string; en: string; href: string }> = [
  {
    version: "0.6",
    day: "2026-12-23",
    it: "Prove online: proponi le date, gli attori rispondono dal telefono e il piano dice quali scene provare.",
    en: "Rehearsals online: suggest dates, the actors answer from their phones and the plan says which scenes to rehearse.",
    href: "/prove/",
  },
];

/** The first release of every app is greeted with a line from the theatre (all by Shakespeare, in the original English). Key: app tag. */
export const FIRST_RELEASE_QUOTES: Record<string, { text: string; by: string }> = {
  launcher: { text: "All the world's a stage.", by: "As You Like It" },
  diaframma: { text: "If music be the food of love, play on.", by: "Twelfth Night" },
  bardo: { text: "The play's the thing!", by: "Hamlet" },
  cantinella: { text: "We few, we happy few, we band of brothers.", by: "Henry V" },
  video: { text: "Piece out our imperfections with your thoughts.", by: "Henry V" },
  granvelo: { text: "O, she doth teach the torches to burn bright!", by: "Romeo and Juliet" },
  cue: { text: "The readiness is all.", by: "Hamlet" },
};
