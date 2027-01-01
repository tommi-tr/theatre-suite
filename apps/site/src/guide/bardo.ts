import type { Guide } from "./types";

/** The guide of Bardo. Ideas and index: `docs/bardo/GUIDA.md`. */
export default {
  app: "bardo",
  description: "Impara a usare Bardo dalla prima battuta alle copie per gli attori.",
  lead: "I primi cinque capitoli sono quelli che servono per scrivere un copione e darlo agli attori, con gli altri sblocchi tutte le potenzialità di Bardo.",
  chapters: [
    { slug: "che-cosa-fa", title: "Che cosa fa Bardo", text: "Componi, Formatta e Invia in una pagina." },
    { slug: "prime-battute", title: "Le prime battute", text: "Scrivi il titolo, i nomi, le battute e le didascalie." },
    { slug: "copione-esistente", title: "Partire da un copione che hai già", text: "Importi un file Word o di testo e sistemi il resto." },
    { slug: "copie-per-gli-attori", title: "Dare il copione agli attori", text: "Crei il PDF, stampi ed evidenzi le battute di ognuno." },
    { slug: "salvare", title: "Salvare e ritrovare il lavoro", text: "Conservi il copione e lo porti su un altro computer." },
    { slug: "atti-e-scene", title: "Atti, quadri e scene", text: "Dividi il testo, sposti le scene e scrivi dove si svolgono." },
    { slug: "personaggi", title: "Personaggi e cast", text: "Descrivi i personaggi, cambi un nome ovunque, scrivi chi li interpreta." },
    { slug: "categorie", title: "Segnare oggetti, costumi, luci e suoni", text: "Dici a Bardo che cosa serve in scena e prepari la copia per un reparto." },
    { slug: "elenchi", title: "Elenchi e tabelle che si aggiornano da soli", text: "Indice degli oggetti, sommario, chi c'è in ogni scena." },
    { slug: "aspetto", title: "Cambiare l'aspetto del copione", text: "Scegli un modello, sposti i nomi e cambi il carattere." },
    { slug: "rifinire-la-pagina", title: "Rifinire la pagina", text: "Margini, stampa sui due lati, immagini, testo libero." },
    { slug: "rileggere", title: "Rileggere e correggere", text: "Ortografia, trova e sostituisci, note di lavoro, durata." },
    { slug: "versioni", title: "Le versioni del copione", text: "Conservi una stesura, la riprendi, ristampi le pagine cambiate." },
  ],
  extras: [
    { slug: "prima-di-dare-il-copione", title: "Prima di dare il copione alla compagnia", text: "La lista di controllo da stampare." },
    { slug: "qualcosa-non-va", title: "Qualcosa non va", text: "Parti da ciò che vedi e trovi il rimedio." },
    { slug: "tasti-e-parole", title: "Tasti e parole", text: "Tutte le scorciatoie e il significato dei termini." },
  ],
} satisfies Guide;
