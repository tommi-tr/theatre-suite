import { DONATE_URL, ISSUES_URL } from "../config";

export interface Faq {
  q: string;
  /** Trusted HTML written here (links only). */
  a: string;
}

export interface FaqGroup {
  title: string;
  /** Short introduction under the title (trusted HTML). */
  intro?: string;
  items: Faq[];
}

export const FAQ_GROUPS: FaqGroup[] = [
  {
    title: "Come la pensiamo",
    intro: "Theatre Suite nasce dal teatro amatoriale. Queste sono le idee che guidano ogni app.",
    items: [
      {
        q: "Le app sono gratuite?",
        a: `Sì, completamente. Non c'è un prezzo, un abbonamento né una versione «pro» con le funzioni migliori: scarichi, installi e usi tutto. Le app nascono dal teatro amatoriale e per il teatro amatoriale, e restano gratuite perché chi fa teatro per passione non debba pagare per i propri strumenti. Se ti sono utili e ti va di sostenere il lavoro, puoi <a href="${DONATE_URL}">fare un'offerta con PayPal</a>: è libera e non cambia nulla nelle app.`,
      },
      {
        q: "I miei file sono davvero miei?",
        a: "Sì. Stanno sul tuo computer, nella cartella dello spettacolo, in formati leggibili. Il launcher li collega ma non li tiene prigionieri: se un giorno smetti di usarlo, i tuoi file restano dove sono.",
      },
      {
        q: "C'è l'intelligenza artificiale?",
        a: "No. Nelle app nessuna funzione scrive, ricorda o decide al posto tuo. Il teatro lo fanno le persone: gli strumenti servono a non perdere tempo con le cose pratiche.",
      },
      {
        q: "Queste app sostituiscono l'artista?",
        a: "No, lo aiutano. Non scelgono le luci, non recitano, non dirigono: tengono in ordine suoni, copioni, luci e tempi, così chi fa lo spettacolo pensa allo spettacolo.",
      },
      {
        q: "Perché non c'è niente online?",
        a: "Perché durante uno spettacolo la rete non deve poter far danni. Le app funzionano anche senza internet: niente cadute di linea, accessi o aggiornamenti a sorpresa mentre il pubblico è in sala. Cue, su due computer, li fa parlare solo sulla rete locale.",
      },
      {
        q: "I miei dati vanno su internet?",
        a: `No. Niente esce dal tuo computer senza una tua scelta. I dettagli sono nella <a href="/privacy/">pagina su privacy e condizioni</a>.`,
      },
    ],
  },
  {
    title: "Per cominciare",
    items: [
      { q: "Serve internet?", a: "Solo per scaricare e aggiornare. In sala funziona tutto da solo." },
      {
        q: "Posso usare una sola app?",
        a: "Sì. Ogni app si apre anche da sola. Il launcher serve per installarle e per ritrovare i tuoi spettacoli.",
      },
      {
        q: "Funziona su Mac e su Linux?",
        a: "Per ora solo su Windows 10 e 11. Mac e Linux sono rimandati, non esclusi.",
      },
      {
        q: "Windows dice «ha protetto il PC». È normale?",
        a: `Sì. Windows controlla se un programma ha una «firma», una specie di timbro a pagamento che dice chi l'ha creato. Il nostro non ce l'ha ancora e Windows avvisa per prudenza. Se lo hai scaricato da qui puoi andare avanti: <a href="/guide/windows-ha-protetto-il-pc/">ti mostriamo come</a>.`,
      },
    ],
  },
  {
    title: "Ogni giorno",
    items: [
      {
        q: "Come aggiorno le app?",
        a: "Dal launcher: nella pagina Theatre Suite vedi le versioni nuove e le installi con un clic. Il launcher controlla su GitHub quali versioni esistono.",
      },
      {
        q: "Come disinstallo un'app?",
        a: "Come ogni programma di Windows: Impostazioni, App, App installate, poi Disinstalla. I tuoi spettacoli stanno nelle tue cartelle, non dentro il programma.",
      },
      {
        q: "Ho trovato un problema. Cosa faccio?",
        a: `Segnalalo su <a href="${ISSUES_URL}">GitHub</a>. La segnalazione è pubblica, quindi non scriverci dati personali.`,
      },
    ],
  },
];

/** The questions shown on the home page. */
export const FAQ_HOME: Faq[] = [FAQ_GROUPS[0].items[0], FAQ_GROUPS[0].items[1], FAQ_GROUPS[1].items[0], FAQ_GROUPS[1].items[2]];
