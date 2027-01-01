import { LIGHTS_PATH } from "../config";
import type { Guide } from "./types";

/** The guide of Granvelo. Ideas and index: `docs/granvelo/GUIDA.md`. */
export default {
  app: "granvelo",
  description: "Impara a usare Granvelo dalla prima luce alla sera dello spettacolo.",
  lead: "I primi otto capitoli sono quelli che servono per andare in scena, con gli altri sblocchi tutte le potenzialità di Granvelo.",
  chapters: [
    { slug: "che-cosa-fa", title: "Che cosa fa Granvelo", text: "Le sei pagine, dal palco disegnato al GO, e tutto ciò che puoi fare." },
    { slug: "prime-memorie", title: "Le prime memorie", text: "Crei due atmosfere di luce e passi dall'una all'altra con il GO." },
    { slug: "palco-e-luci", title: "Disegnare il palco e mettere le luci", text: "Ricostruisci il tuo teatro con le misure, le americane e le luci." },
    { slug: "collegare-le-luci", title: "Collegare le luci vere", text: "Colleghi il cavo, dai gli indirizzi DMX e provi ogni luce." },
    { slug: "memorie", title: "Creare e correggere le memorie", text: "Cursori, colori, gruppi e modifiche che il pubblico non vede." },
    { slug: "sequenza", title: "Ordine e tempi", text: "Decidi che cosa viene dopo e quanto dura ogni passaggio." },
    { slug: "salvare", title: "Salvare e cambiare computer", text: "Tieni tutto in un file e lo porti in teatro." },
    { slug: "sera-dello-spettacolo", title: "La sera dello spettacolo", text: "Dai i GO, rimedi a un errore, fai buio e blocchi i clic." },
    { slug: "luci-che-si-muovono", title: "Luci che si muovono da sole", text: "Fuoco, fulmini, televisore e luci a tempo di musica." },
    { slug: "teste-mobili", title: "Puntare le teste mobili", text: "Le mandi su un punto del palco e le sposti senza farti vedere." },
    { slug: "controller", title: "Usare un controller da videogioco", text: "Muovi le luci e dai il GO lontano dalla tastiera." },
    { slug: "telefono", title: "Comandare le luci dal telefono", text: "Accendi e controlli le luci stando sul palco." },
    { slug: "stampare", title: "Stampare lo schema luci", text: "Dai agli elettricisti un foglio con posizioni e indirizzi." },
    { slug: "scenografia", title: "Aggiungere la scenografia", text: "Metti in scena pareti e mobili e li cambi da una memoria all'altra." },
    { slug: "versioni", title: "Tornare indietro: le versioni salvate", text: "Conservi le copie dello spettacolo e ne riprendi una." },
  ],
  extras: [
    { slug: "prima-di-andare-in-scena", title: "Prima di andare in scena", text: "La lista di controllo da stampare." },
    { slug: "qualcosa-non-va", title: "Qualcosa non va", text: "Parti da ciò che vedi e trovi il rimedio." },
    { slug: "tasti-e-parole", title: "Tasti e parole", text: "Tutte le scorciatoie e il significato dei termini." },
  ],
  tools: [{ path: LIGHTS_PATH, title: "Il manuale delle memorie dinamiche", text: "Tutti gli effetti, con le luci che si muovono davanti a te.", en: "The manual of dynamic memories" }],
} satisfies Guide;
