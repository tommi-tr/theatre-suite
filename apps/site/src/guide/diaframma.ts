import { CHROME_PATH } from "../config";
import type { Guide } from "./types";

/** The guide of Diaframma. Ideas and index: `docs/diaframma/GUIDA.md`. */
export default {
  app: "diaframma",
  description: "Impara a usare Diaframma dal primo suono alla sera dello spettacolo.",
  lead: "I primi quattro capitoli sono quelli che servono per andare subito in scena, con gli altri sblocchi tutte le potenzialità di Diaframma.",
  chapters: [
    { slug: "che-cosa-fa", title: "Che cosa fa Diaframma", text: "Le tre modalità, il telefono e Chrome in una pagina." },
    { slug: "primi-suoni", title: "Le prime tracce", text: "Carichi i file, dai il GO e fermi tutto." },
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
  ],
  extras: [
    { slug: "prima-di-andare-in-scena", title: "Prima di andare in scena", text: "La lista di controllo da stampare." },
    { slug: "qualcosa-non-va", title: "Qualcosa non va", text: "Parti da ciò che vedi o senti e trovi il rimedio." },
    { slug: "tasti-e-parole", title: "Tasti e parole", text: "Tutte le scorciatoie e il significato dei termini." },
  ],
  tools: [{ path: CHROME_PATH, title: "Estensione per Chrome", text: "Comandi ogni scheda di Chrome separatamente.", en: "Diaframma extension for Chrome, in English" }],
} satisfies Guide;
