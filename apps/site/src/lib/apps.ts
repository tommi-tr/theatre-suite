/**
 * The apps of the suite, as the site presents them.
 *
 * Marks and colours: 02_design.md ("Icone delle app" and "Accenti delle app") is the source of
 * truth. The site cannot import the React logo component of packages/ui, so the shapes are
 * repeated here. If a mark changes in 02, change it here too.
 */
export const INK = "#1b1c21";

export interface Mark {
  d: string;
  color: string;
}

export interface LogoSpec {
  /** Line width on the 100×100 grid, for large sizes (it grows as the tile gets smaller). */
  stroke: number;
  marks: Mark[];
  /** Filled dot (the "Filo" of Cue). */
  dot?: { cx: number; cy: number; r: number; color: string };
}

export interface Shot {
  /** Number of the picture: public/screens/<slug>-<n>-<lang>.webp */
  n: number;
  it: { title: string; text: string };
  en: { title: string; text: string };
}

export interface AppInfo {
  slug: string;
  name: string;
  /** Prefix of the release tags: `<tag>-v<version>`. */
  tag: string;
  /** Colour of the summary on a light background (accent of the app, light theme). */
  accent: string;
  /** The same on a dark background. */
  accentDark: string;
  /** One sentence. */
  summary: string;
  /** What the page of the app shows, one screen at a time (pictures in public/screens). */
  shots: Shot[];
  logo: LogoSpec;
  /** English summary. */
  en: string;
}

export const LAUNCHER: AppInfo = {
  slug: "launcher",
  name: "Theatre Suite",
  tag: "launcher",
  accent: "#14151a",
  accentDark: "#ecedf0",
  summary: "Da qui installi, aggiorni e apri le app.",
  shots: [],
  logo: {
    stroke: 7.5,
    marks: [
      { d: "M22 28H42", color: "#6b5bef" },
      { d: "M58 28H78", color: "#c8642c" },
      { d: "M40 50H60", color: "#77726a" },
      { d: "M22 72H42", color: "#55627e" },
      { d: "M58 72H78", color: "#c2349f" },
    ],
  },
  en: "Install, update and open the apps from here.",
};

export const APPS: AppInfo[] = [
  {
    slug: "diaframma",
    name: "Diaframma",
    tag: "diaframma",
    accent: "#5442e0",
    accentDark: "#8e80ff",
    summary: "Fai partire musiche ed effetti con le dissolvenze giuste.",
    shots: [
      { n: 1, it: { title: "La sera premi un tasto", text: "Le tracce sono in ordine e partono con la dissolvenza che hai scelto. Sullo schermo vedi cosa suona e cosa viene dopo." }, en: { title: "On the night you press one key", text: "The tracks are in order and start with the fade you chose. The screen shows what is playing and what comes next." } },
      { n: 2, it: { title: "Mixi dal vivo", text: "Con la Console usi due o quattro deck, con equalizzatore e preascolto in cuffia." }, en: { title: "Mix live", text: "With the Console you use two or four decks, with equalizer and headphone preview." } },
      { n: 3, it: { title: "Provi con calma", text: "In Prove regoli volume, velocità e uscita di ogni file e degli altri programmi aperti." }, en: { title: "Rehearse at your own pace", text: "In Rehearsal you set volume, speed and output of every file and of the other programs that are open." } },
    ],
    logo: {
      stroke: 3.4,
      marks: [
        {
          d: "M20 34V38M25 32V40M30 29V43M35 31V41M40 26V46M45 23V49M50 27V45M55 30V42M60 28V44M65 31V41M70 33V39M75 32V40M80 34V38",
          color: "#6b5bef",
        },
        {
          d: "M20 64V68M25 63V69M30 61V71M35 62V70M40 60V72M45 58V74M50 60V72M55 56V76M60 54V78M65 59V73M70 61V71M75 63V69M80 64V68",
          color: INK,
        },
      ],
    },
  en: "Play music and effects with the right fades.",
  },
  {
    slug: "bardo",
    name: "Bardo",
    tag: "bardo",
    accent: "#a9501f",
    accentDark: "#e08a55",
    summary: "Scrivi e impagini il copione, e conservi ogni versione.",
    shots: [
      { n: 1, it: { title: "Scrivi, Bardo impagina", text: "Scrivi le battute e le didascalie. Bardo numera, allinea e tiene aggiornati personaggi e scene." }, en: { title: "You write, Bardo lays out", text: "You write lines and stage directions. Bardo numbers, aligns and keeps characters and scenes up to date." } },
      { n: 2, it: { title: "Cambi l'aspetto in un clic", text: "Scegli un modello del teatro e ritocchi ogni elemento. Poi esporti in PDF o Word." }, en: { title: "Change the look in one click", text: "Pick a theatre template and adjust every element. Then export to PDF or Word." } },
    ],
    logo: {
      stroke: 3.4,
      marks: [
        { d: "M18 28H31M18 50H29M18 72H33", color: "#c8642c" },
        { d: "M41 28H82M41 36H66M41 50H82M41 58H74M41 72H78", color: INK },
      ],
    },
  en: "Write and lay out the script, and keep every version.",
  },
  {
    slug: "granvelo",
    name: "Granvelo",
    tag: "granvelo",
    accent: "#a3218a",
    accentDark: "#f06fcf",
    summary: "Prepari le luci dello spettacolo e le mandi in scena.",
    shots: [
      { n: 3, it: { title: "Vai in scena con un GO", text: "Le memorie sono in sequenza: premi GO e le luci cambiano con i tempi che hai deciso." }, en: { title: "Run the show with GO", text: "The memories are in sequence: press GO and the lights change with the timing you set." } },
      { n: 1, it: { title: "Disegni il tuo palco", text: "Metti scene, americane e luci dove sono davvero e le vedi in tre dimensioni." }, en: { title: "Draw your stage", text: "Put scenery, trusses and lights where they really are and see them in three dimensions." } },
      { n: 2, it: { title: "Crei le memorie al banco", text: "Muovi i cursori, guardi il palco e salvi. Il cavo USB-DMX comanda le luci vere." }, en: { title: "Make the memories at the desk", text: "Move the faders, watch the stage and save. A USB-DMX cable runs the real lights." } },
    ],
    logo: {
      stroke: 6.4,
      marks: [
        { d: "M28 18V82M50 18V82M72 18V82", color: INK },
        { d: "M20 62H36M42 34H58M64 50H80", color: "#c2349f" },
      ],
    },
  en: "Set up the lights of the show and run them.",
  },
  {
    slug: "video",
    name: "Video",
    tag: "video",
    accent: "#0a7082",
    accentDark: "#4cd6e6",
    summary: "Proietti immagini, video e diapositive al momento giusto.",
    shots: [
      { n: 2, it: { title: "Il pubblico vede solo la proiezione", text: "Tu hai davanti il pannello con quello che è in scena e quello che viene dopo." }, en: { title: "The audience sees only the projection", text: "You have the panel with what is on screen and what comes next." } },
      { n: 1, it: { title: "Metti tutto in fila", text: "Trascini immagini, video, PowerPoint e sopratitoli e scegli come passare dall'uno all'altro." }, en: { title: "Line everything up", text: "Drag in pictures, videos, PowerPoint and surtitles and choose how to go from one to the next." } },
    ],
    logo: {
      stroke: 6,
      marks: [
        { d: "M20 41V59M80 22V78", color: INK },
        { d: "M35 43L64 28M35 57L64 72", color: "#0e8fa3" },
      ],
    },
    en: "Project pictures, videos and slides at the right moment.",
  },
  {
    slug: "cue",
    name: "Cue",
    tag: "cue",
    accent: "#4b4840",
    accentDark: "#b9b5aa",
    summary: "Con un solo GO fai partire luci, audio e video.",
    shots: [
      { n: 2, it: { title: "La sera apri solo Cue", text: "Segui il copione e premi GO: partono luci, audio e proiezioni. Potete condurre in due: un computer in regia e uno dietro le quinte." }, en: { title: "On the night you open only Cue", text: "Follow the script and press GO: lights, audio and projections start. Two people can lead the show together: one computer in the booth, one backstage." } },
      { n: 1, it: { title: "Prepari sul copione", text: "Apri il copione e metti ogni GO sulla battuta giusta." }, en: { title: "Prepare on the script", text: "Open the script and put every GO on the right line." } },
    ],
    logo: {
      stroke: 6.4,
      marks: [
        { d: "M33 50H50", color: INK },
        { d: "M59 35H73A9 9 0 0 1 82 44V56A9 9 0 0 1 73 65H59A9 9 0 0 1 50 56V44A9 9 0 0 1 59 35Z", color: INK },
      ],
      dot: { cx: 22, cy: 50, r: 10, color: "#77726a" },
    },
  en: "One GO starts lights, audio and video.",
  },
];

export const summaryOf = (app: AppInfo, lang: "it" | "en"): string => (lang === "en" ? app.en : app.summary);

/** Colours of an app for the class "app-ink", which picks the one of the current theme. */
export const inkStyle = (app: AppInfo): string => `--ink: ${app.accent}; --ink-dark: ${app.accentDark}`;
