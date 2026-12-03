import { ISSUES_URL } from "../config";

export interface Faq {
  q: string;
  /** Trusted HTML written here (links only). */
  a: string;
}

export const FAQ: Faq[] = [
  { q: "Costa qualcosa?", a: "No. Le app sono gratuite." },
  { q: "Serve internet?", a: "Solo per scaricare e aggiornare. In sala funziona tutto da solo." },
  {
    q: "Dove restano i miei file?",
    a: "Sul tuo computer, nella cartella dello spettacolo, in formati leggibili. Sono tuoi: il launcher li collega ma non li tiene prigionieri.",
  },
  {
    q: "Windows dice «ha protetto il PC». È normale?",
    a: `Sì, per ora: l'installer non è ancora firmato. <a href="/guide/windows-ha-protetto-il-pc/">Ti mostriamo come procedere</a>.`,
  },
  {
    q: "Come aggiorno le app?",
    a: "Dal launcher: nella pagina Theatre Suite vedi le versioni nuove e le installi con un clic. Il launcher controlla su GitHub quali versioni esistono.",
  },
  {
    q: "Come disinstallo un'app?",
    a: "Come ogni programma di Windows: Impostazioni, App, App installate, poi Disinstalla. I tuoi spettacoli stanno nelle tue cartelle, non dentro il programma.",
  },
  {
    q: "Posso usare una sola app?",
    a: "Sì. Ogni app si apre anche da sola. Il launcher serve per installarle e per ritrovare i tuoi spettacoli.",
  },
  { q: "Funziona su Mac?", a: "Per ora solo su Windows 10 e 11. Il Mac è rimandato." },
  {
    q: "I miei dati vanno su internet?",
    a: `No. Niente esce dal tuo computer senza una tua scelta. I dettagli sono nella <a href="/privacy/">pagina su privacy e condizioni</a>.`,
  },
  {
    q: "Ho trovato un problema. Cosa faccio?",
    a: `Segnalalo su <a href="${ISSUES_URL}">GitHub</a>. La segnalazione è pubblica, quindi non scriverci dati personali.`,
  },
];
