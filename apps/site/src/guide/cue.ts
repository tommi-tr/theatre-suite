import type { Guide } from "./types";

/** The guide of Cue. Ideas and index: `docs/cue/GUIDA.md`. */
export default {
  app: "cue",
  description: "Impara a usare Cue dal primo GO alla sera dello spettacolo.",
  lead: "I primi sei capitoli sono quelli che servono per andare subito in scena, con gli altri sblocchi tutte le potenzialità di Cue.",
  chapters: [
    { slug: "che-cosa-fa", title: "Che cosa fa Cue", text: "Dal copione alla sera: a che cosa serve ogni app e dove arriva Cue." },
    { slug: "primo-go", title: "Il primo GO", text: "Carichi il copione, ci metti una luce e la fai partire." },
    { slug: "go-sul-copione", title: "Mettere i GO sul copione", text: "Luci, suoni e video insieme, al punto giusto del testo." },
    { slug: "condurre", title: "Condurre lo spettacolo", text: "Dai i GO, torni indietro, salti e blocchi i clic." },
    { slug: "uscite", title: "Collegare casse, luci e proiettore", text: "Scegli da dove escono suoni, luci e immagini, e li provi." },
    { slug: "salvare", title: "Salvare e cambiare computer", text: "Porti lo spettacolo altrove senza perdere luci, suoni e video." },
    { slug: "due-computer", title: "Condurre in due", text: "Un computer in regia e uno dietro le quinte." },
    { slug: "copione", title: "Leggere e annotare il copione", text: "Note, carta scura, sbirciata e scorrimento automatico." },
    { slug: "copione-cambia", title: "Quando il copione cambia", text: "Sostituisci il testo e ritrovi i GO al loro posto." },
    { slug: "controller", title: "Dare il GO con un controller", text: "Conduci con il controller di una PlayStation." },
    { slug: "fermare", title: "Fermare e rimediare", text: "Pausa, buio, immagine di copertura ed emergenza." },
    { slug: "tempi-e-volumi", title: "Ritoccare tempi e volumi", text: "Correggi una luce o un suono senza riaprire le altre app." },
    { slug: "registro", title: "Il registro della serata", text: "A che ora è partito ogni GO, l'intervallo e il rapporto." },
    { slug: "versioni", title: "Tornare indietro: le versioni salvate", text: "Conservi le copie dello spettacolo e ne riprendi una." },
  ],
  extras: [
    { slug: "prima-di-andare-in-scena", title: "Prima di andare in scena", text: "La lista di controllo da stampare." },
    { slug: "qualcosa-non-va", title: "Qualcosa non va", text: "Parti da ciò che vedi o senti e trovi il rimedio." },
    { slug: "tasti-e-parole", title: "Tasti e parole", text: "Tutte le scorciatoie e il significato dei termini." },
  ],
} satisfies Guide;
