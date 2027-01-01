/**
 * The guide of Diaframma (only in Italian for now): one page per chapter, in `src/pages/app/diaframma/istruzioni/`.
 * The menu, the site map, the search and the "before / after" links read this list. Ideas and rules: `docs/diaframma/GUIDA.md`.
 */
export const GUIDE_PATH = "/app/diaframma/istruzioni/";

export interface Chapter {
  slug: string;
  title: string;
  /** What you can do after reading it: shown in the list and to the search engines. */
  text: string;
}

export const CHAPTERS: Chapter[] = [
  { slug: "che-cosa-fa", title: "Che cosa fa Diaframma", text: "Le tre modalità, il telefono e Chrome in una pagina." },
  { slug: "primi-suoni", title: "I primi tre suoni", text: "Carichi tre file, dai il GO e fermi tutto." },
  { slug: "scaletta", title: "Mettere in ordine la scaletta", text: "Aggiungi, sposti e salti le tracce." },
  { slug: "entrate-e-uscite", title: "Far entrare e uscire la musica", text: "Sfumi, incroci e attacchi un suono all'altro." },
  { slug: "salvare", title: "Salvare e cambiare computer", text: "Porti lo spettacolo altrove senza perdere i suoni." },
  { slug: "sera-dello-spettacolo", title: "La sera dello spettacolo", text: "Scegli le casse, provi il suono e blocchi la scaletta." },
  { slug: "telefono", title: "Comandare dal telefono", text: "Dai il GO e regoli i volumi lontano dal computer." },
  { slug: "prove", title: "Usare Diaframma durante le prove", text: "Più file insieme, Spotify e uscite diverse." },
  { slug: "console", title: "Mixare a mano con la Console", text: "Passi da un suono all'altro con le tue mani." },
  { slug: "volume-e-tagli", title: "Volume, tagli e ripetizione", text: "Pareggi i volumi, togli il silenzio, ripeti un suono." },
  { slug: "carattere-del-suono", title: "Cambiare il carattere di un suono", text: "Una voce al telefono, una vecchia radio, la stanza accanto." },
  { slug: "rifinire", title: "Rifinire una traccia", text: "Volume che cambia nel tempo, pan, ripetizione di un pezzo, marcatori." },
  { slug: "versioni", title: "Tornare indietro: le versioni salvate", text: "Conservi le copie della scaletta e ne riprendi una." },
];

/** Outside the path: always at hand, at the bottom of the menu. */
export const EXTRAS: Chapter[] = [
  { slug: "prima-di-andare-in-scena", title: "Prima di andare in scena", text: "La lista di controllo da stampare." },
  { slug: "qualcosa-non-va", title: "Qualcosa non va", text: "Parti da ciò che vedi o senti e trovi il rimedio." },
  { slug: "tasti-e-parole", title: "Tasti e parole", text: "Tutte le scorciatoie e il significato dei termini." },
];

export const chapterPath = (slug: string) => `${GUIDE_PATH}${slug}/`;
