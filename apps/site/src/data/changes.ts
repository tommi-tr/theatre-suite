/**
 * One line per release: what changes for the person who uses it. Written by hand, because the
 * GitHub releases have no notes. Add a line here when a new version is published; a release without
 * a line simply shows none. Key: the release tag.
 */
export const CHANGES: Record<string, { it: string; en: string }> = {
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

/** The first release of every app is greeted with a line from the theatre (all by Shakespeare, in the original English). Key: app tag. */
export const FIRST_RELEASE_QUOTES: Record<string, { text: string; by: string }> = {
  launcher: { text: "All the world's a stage.", by: "As You Like It" },
  diaframma: { text: "If music be the food of love, play on.", by: "Twelfth Night" },
  bardo: { text: "The play's the thing!", by: "Hamlet" },
  cantinella: { text: "We few, we happy few, we band of brothers.", by: "Henry V" },
  granvelo: { text: "O, she doth teach the torches to burn bright!", by: "Romeo and Juliet" },
  cue: { text: "The readiness is all.", by: "Hamlet" },
};
