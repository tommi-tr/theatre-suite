import type { Guide } from "./types";

/** The guide of Video. Ideas and index: `docs/video/GUIDA.md`. */
export default {
  app: "video",
  description: "Impara a usare Video dalla prima immagine alla sera dello spettacolo.",
  lead: "I primi sei capitoli sono quelli che servono per andare subito in scena, con gli altri sblocchi tutte le potenzialità di Video.",
  chapters: [
    { slug: "che-cosa-fa", title: "Che cosa fa Video", text: "Tutto ciò che puoi proiettare, in una pagina." },
    { slug: "prime-proiezioni", title: "Le prime proiezioni", text: "Aggiungi immagini e un video, dai il GO e torni indietro." },
    { slug: "proiettore", title: "Collegare il proiettore", text: "Mandi l'immagine in sala e controlli che si veda intera." },
    { slug: "passi", title: "Preparare la sequenza dei passi", text: "Ordine, note, transizioni, passi automatici e immagini per l'intervallo." },
    { slug: "salvare", title: "Salvare, cambiare computer, tornare indietro", text: "Porti lo spettacolo altrove con i suoi video e ne conservi le copie." },
    { slug: "sera-dello-spettacolo", title: "La sera dello spettacolo", text: "Controlli tutto, blocchi i clic e rimedi agli imprevisti." },
    { slug: "powerpoint", title: "Usare un PowerPoint o un PDF", text: "Ogni diapositiva diventa un passo, con o senza animazioni." },
    { slug: "testi", title: "Sopratitoli, titoli e timer", text: "Incolli le battute, scegli il carattere e aggiungi un conto alla rovescia." },
    { slug: "regolare", title: "Regolare immagini e video", text: "Posizione, colori, inizio e fine, volume, un'immagine sopra un'altra." },
    { slug: "scena", title: "Adattare la proiezione alla scena", text: "Angoli, zone nere, proiezione da dietro e più schermi." },
  ],
  extras: [
    { slug: "prima-di-andare-in-scena", title: "Prima di andare in scena", text: "La lista di controllo da stampare." },
    { slug: "qualcosa-non-va", title: "Qualcosa non va", text: "Parti da ciò che vedi o senti e trovi il rimedio." },
    { slug: "tasti-e-parole", title: "Tasti e parole", text: "Tutte le scorciatoie e il significato dei termini." },
  ],
} satisfies Guide;
