import { DONATE_URL, ISSUES_URL } from "../config";
import { lp, type Lang } from "../i18n";
import { APPS } from "./apps";
import { installerOf, latestFor, macOf } from "./releases";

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

/** The apps whose newest version is only for Windows, as the subject of a sentence ("Cantinella è"). */
function onlyWindows(lang: Lang): string {
  const names = APPS.filter((app) => {
    const release = latestFor(app.tag);
    return installerOf(release) && !macOf(release);
  }).map((app) => app.name);
  if (names.length === 0) return "";
  const list = new Intl.ListFormat(lang, { type: "conjunction" }).format(names);
  return `${list} ${lang === "en" ? (names.length > 1 ? "are" : "is") : names.length > 1 ? "sono" : "è"}`;
}

export function faqGroups(lang: Lang): FaqGroup[] {
  const win = lp(lang, "/guide/windows-ha-protetto-il-pc/");
  const mac = lp(lang, "/guide/primo-avvio-su-mac/");
  const priv = lp(lang, "/privacy/");
  const prove = lp(lang, "/prove/");
  const only = onlyWindows(lang);
  if (lang === "en") {
    return [
      {
        title: "How we think",
        intro: "Theatre Suite comes from amateur theatre. These are the ideas behind every app.",
        items: [
          {
            q: "Are the apps free?",
            a: `Yes, they are free. They come from amateur theatre and for amateur theatre, for people who do theatre out of passion in their free time. If you would like to support the work, you can <a href="${DONATE_URL}">make an offering with PayPal</a>.`,
          },
          {
            q: "Are my files really mine?",
            a: "Yes. They stay on your computer, in the folders you choose, in readable formats. If you stop using the apps one day, your files stay where they are.",
          },
          {
            q: "Is there artificial intelligence?",
            a: "No. In the apps no function writes, remembers or decides in your place. Theatre is made by people: the tools are there so you do not waste time on practical things.",
          },
          {
            q: "Do these apps replace the artist?",
            a: "No, they help them. They do not choose the lights, do not act, do not direct: they keep sounds, scripts, lights and timings in order, so the people making the show can think about the show.",
          },
          {
            q: "Why do the apps not work online?",
            a: `Because during a show the network must not be able to do any harm. The apps work without internet too: no dropped connections, logins or surprise updates while the audience is in. Cue, when you use two computers, makes them talk to each other only over the local network. The one thing that needs the internet is the <a href="${prove}">rehearsal calendar</a>, because the whole company has to answer it.`,
          },
          {
            q: "Does my data go on the internet?",
            a: `Not from the apps: nothing leaves your computer without your choice. The online rehearsals keep only what you write there, and then delete it. Details are on the <a href="${priv}">privacy and terms page</a>.`,
          },
        ],
      },
      {
        title: "Getting started",
        items: [
          { q: "Do I need internet?", a: "Only to download and update. In the theatre everything works on its own." },
          { q: "Can I use just one app?", a: "Yes. Every app also opens on its own. The launcher is for installing and updating them." },
          { q: "Which computers does it work on?", a: `On Windows 10 and 11, and on Mac from macOS 13.${only ? ` For now ${only} only for Windows.` : ""}` },
          {
            q: "Windows says \u201cWindows protected your PC\u201d. Is that normal?",
            a: `Yes. Windows checks whether a program has a \u201csignature\u201d, a kind of paid stamp saying who made it. Ours does not have one yet, and Windows warns as a precaution. If the file comes from this site, you can go ahead: <a href="${win}">here is how</a>.`,
          },
          {
            q: "The Mac says “Theatre Suite” was not opened. Is that normal?",
            a: `Yes, and for the same reason: we do not have the yearly membership Apple asks for. It happens only the first time, and only for Theatre Suite: <a href="${mac}">here is how to open it</a>.`,
          },
        ],
      },
      {
        title: "Every day",
        items: [
          {
            q: "How do I update the apps?",
            a: "From the launcher: on the Theatre Suite page you see the new versions and install them with one click. The launcher checks by itself which versions exist.",
          },
          {
            q: "What are the Beta versions?",
            a: "Versions to try before they come out for everybody: something may not work. They are off at first; if you want them, turn them on in the Settings of the launcher.",
          },
          {
            q: "How do I uninstall an app?",
            a: "From the launcher: the “…” menu on the card of the app, then Uninstall. Only the program goes away: your shows live in your folders and stay there.",
          },
          {
            q: "I found a problem. What do I do?",
            a: `Report it on <a href="${ISSUES_URL}">GitHub</a>. The report is public, so do not write personal data in it.`,
          },
        ],
      },
    ];
  }
  return [
    {
      title: "Come la pensiamo",
      intro: "Theatre Suite nasce dal teatro amatoriale. Queste sono le idee che guidano ogni app.",
      items: [
        {
          q: "Le app sono gratuite?",
          a: `Sì, sono gratuite. Nascono dal teatro amatoriale e per il teatro amatoriale, per chi fa teatro per passione nel proprio tempo libero. Se ti va di sostenere il lavoro, puoi <a href="${DONATE_URL}">fare un'offerta con PayPal</a>.`,
        },
        {
          q: "I miei file sono davvero miei?",
          a: "Sì. Stanno sul tuo computer, nelle cartelle che scegli tu, in formati leggibili. Se un giorno smetti di usare le app, i tuoi file restano dove sono.",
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
          q: "Perché le app non lavorano online?",
          a: `Perché durante uno spettacolo la rete non deve poter far danni. Le app funzionano anche senza internet: niente cadute di linea, accessi o aggiornamenti a sorpresa mentre il pubblico è in sala. Cue, quando usi due computer, li fa comunicare solo sulla rete locale. L'unica cosa che ha bisogno di internet è il <a href="${prove}">calendario delle prove</a>, perché deve rispondere tutta la compagnia.`,
        },
        {
          q: "I miei dati vanno su internet?",
          a: `Dalle app no: niente esce dal tuo computer senza una tua scelta. Le prove online conservano solo quello che ci scrivi, e poi lo cancellano. I dettagli sono nella <a href="${priv}">pagina su privacy e condizioni</a>.`,
        },
      ],
    },
    {
      title: "Per cominciare",
      items: [
        { q: "Serve internet?", a: "Solo per scaricare e aggiornare. In sala funziona tutto da solo." },
        {
          q: "Posso usare una sola app?",
          a: "Sì. Ogni app si apre anche da sola. Il launcher serve per installarle e aggiornarle.",
        },
        { q: "Su quali computer funziona?", a: `Su Windows 10 e 11, e su Mac da macOS 13.${only ? ` Per ora ${only} solo per Windows.` : ""}` },
        {
          q: "Windows dice «ha protetto il PC». È normale?",
          a: `Sì. Windows controlla se un programma ha una «firma», una specie di timbro a pagamento che dice chi l'ha creato. Il nostro non ce l'ha ancora e Windows avvisa per prudenza. Se il file viene da questo sito, puoi andare avanti: <a href="${win}">ti mostriamo come</a>.`,
        },
        {
          q: "Il Mac dice che «Theatre Suite» non è stata aperta. È normale?",
          a: `Sì, e per lo stesso motivo: non abbiamo l'iscrizione annuale che Apple chiede. Succede solo la prima volta, e solo per Theatre Suite: <a href="${mac}">ti mostriamo come aprirla</a>.`,
        },
      ],
    },
    {
      title: "Ogni giorno",
      items: [
        {
          q: "Come aggiorno le app?",
          a: "Dal launcher: nella pagina Theatre Suite vedi le versioni nuove e le installi con un clic. Il launcher controlla da solo quali versioni esistono.",
        },
        {
          q: "Che cosa sono le versioni Beta?",
          a: "Versioni da provare prima che escano per tutti: qualcosa potrebbe non funzionare. All'inizio sono spente; se le vuoi, le accendi nelle Impostazioni del launcher.",
        },
        {
          q: "Come disinstallo un'app?",
          a: "Dal launcher: il menu «…» sulla scheda dell'app, poi Disinstalla. Si toglie solo il programma: i tuoi spettacoli stanno nelle tue cartelle e restano lì.",
        },
        {
          q: "Ho trovato un problema. Cosa faccio?",
          a: `Segnalalo su <a href="${ISSUES_URL}">GitHub</a>. La segnalazione è pubblica, quindi non scriverci dati personali.`,
        },
      ],
    },
  ];
}

/** The questions shown on the home page. */
export function faqHome(lang: Lang): Faq[] {
  const g = faqGroups(lang);
  return [g[0].items[0], g[0].items[1], g[1].items[0], g[1].items[2]];
}
