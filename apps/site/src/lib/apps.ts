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

export interface AppInfo {
  slug: string;
  name: string;
  /** Prefix of the release tags: `<tag>-v<version>`. */
  tag: string;
  /** Role, as written on the home page ("Il suono"). */
  role: string;
  /** Colour of the role text on a light background (accent of the app, light theme). */
  accent: string;
  /** The same on a dark background. */
  accentDark: string;
  /** One line. */
  summary: string;
  /** Short paragraphs for the page of the app. */
  about: string[];
  logo: LogoSpec;
  /** English texts. */
  en: { role: string; summary: string; about: string[] };
}

export const LAUNCHER: AppInfo = {
  slug: "launcher",
  name: "Theatre Suite",
  tag: "launcher",
  role: "Il launcher",
  accent: "#14151a",
  accentDark: "#ecedf0",
  summary: "La casa delle app: da qui le installi, le aggiorni e le apri.",
  about: [],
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
  en: { role: "The launcher", summary: "Home of the apps: install, update and open them from here.", about: [] },
};

export const APPS: AppInfo[] = [
  {
    slug: "diaframma",
    name: "Diaframma",
    tag: "diaframma",
    role: "Il suono",
    accent: "#5442e0",
    accentDark: "#8e80ff",
    summary: "Musiche ed effetti con le dissolvenze giuste.",
    about: [
      "Prepari le tracce dello spettacolo con la forma d'onda, i punti di ingresso e di uscita e i marcatori.",
      "In sala le lanci dalla tastiera o dai pulsanti, con dissolvenze, pausa e preascolto in cuffia. Con la Console le mixi dal vivo su due o quattro deck.",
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
  en: { role: "Sound", summary: "Music and effects with the right fades.", about: ["You prepare the show's tracks with the waveform, in and out points and markers.", "In the theatre you fire them from the keyboard or the buttons, with fades, pause and headphone preview. With the Console you mix them live on two or four decks."] },
  },
  {
    slug: "bardo",
    name: "Bardo",
    tag: "bardo",
    role: "I copioni",
    accent: "#a9501f",
    accentDark: "#e08a55",
    summary: "Scrivi e impagina il copione, con ogni versione.",
    about: [
      "Scrivi il copione con i modelli tipografici del teatro e lo impagini senza uscire dal programma.",
      "Conservi ogni versione e lo esporti in PDF e DOCX.",
    ],
    logo: {
      stroke: 3.4,
      marks: [
        { d: "M18 28H31M18 50H29M18 72H33", color: "#c8642c" },
        { d: "M41 28H82M41 36H66M41 50H82M41 58H74M41 72H78", color: INK },
      ],
    },
  en: { role: "Scripts", summary: "Write and lay out the script, with every version kept.", about: ["You write the script with the typographic templates of the theatre and lay it out without leaving the program.", "Every version is kept, and you can export to PDF and DOCX."] },
  },
  {
    slug: "granvelo",
    name: "Granvelo",
    tag: "granvelo",
    role: "Le luci",
    accent: "#a3218a",
    accentDark: "#f06fcf",
    summary: "Il banco luci sul computer: dal disegno del palco al GO.",
    about: [
      "Disegni il palco, ci metti le luci e dai a ognuna il suo indirizzo DMX. Poi al banco crei le memorie, le metti in sequenza e la sera le mandi in scena con un GO.",
      "Con Blind modifichi una memoria senza che il palco cambi, e il palco dal vivo si può tenere in una finestra a parte. Le luci si collegano con un cavo USB-DMX e si comandano anche dal telefono o con un controller.",
    ],
    logo: {
      stroke: 6.4,
      marks: [
        { d: "M28 18V82M50 18V82M72 18V82", color: INK },
        { d: "M20 62H36M42 34H58M64 50H80", color: "#c2349f" },
      ],
    },
  en: { role: "Lighting", summary: "The lighting desk on your computer: from the drawing of the stage to the GO.", about: ["You draw the stage, put the lights on it and give each one its DMX address. Then at the desk you make the memories, put them in sequence, and on the night you send them on stage with a GO.", "With Blind you edit a memory without the stage changing, and the live stage can stay in a window of its own. The lights are connected with a USB-DMX cable and can also be run from your phone or with a controller."] },
  },
  {
    slug: "video",
    name: "Video",
    tag: "video",
    role: "Le proiezioni",
    accent: "#0a7082",
    accentDark: "#4cd6e6",
    summary: "Diapositive, immagini e video, in ordine e al momento giusto.",
    about: [
      "Metti in fila immagini, video, scritte e le diapositive di PowerPoint, e scegli come passare dall'una all'altra.",
      "In sala il pubblico vede solo la proiezione e tu il pannello con quello che viene dopo. Oppure fai tutto da Cue, senza aprire Video.",
    ],
    logo: {
      stroke: 6,
      marks: [
        { d: "M20 41V59M80 22V78", color: INK },
        { d: "M35 43L64 28M35 57L64 72", color: "#0e8fa3" },
      ],
    },
    en: { role: "Projections", summary: "Slides, pictures and videos, in order and at the right moment.", about: ["You line up pictures, videos, titles and PowerPoint slides, and choose how to go from one to the next.", "In the theatre the audience sees only the projection and you see the panel with what comes next. Or you do everything from Cue, without opening Video."] },
  },
  {
    slug: "cue",
    name: "Cue",
    tag: "cue",
    role: "La regia dal vivo",
    accent: "#4b4840",
    accentDark: "#b9b5aa",
    summary: "Un solo GO per luci, audio e video.",
    about: [
      "Segui il copione, scritto in Bardo o in PDF, e a ogni punto colleghi luci, audio e proiezioni già pronti: poi basta un GO.",
      "La sera apri solo Cue: manda luci e suoni e proietta da sola. Può lavorare su due computer collegati tra loro, uno principale e uno di riserva.",
    ],
    logo: {
      stroke: 6.4,
      marks: [
        { d: "M33 50H50", color: INK },
        { d: "M59 35H73A9 9 0 0 1 82 44V56A9 9 0 0 1 73 65H59A9 9 0 0 1 50 56V44A9 9 0 0 1 59 35Z", color: INK },
      ],
      dot: { cx: 22, cy: 50, r: 10, color: "#77726a" },
    },
  en: { role: "Live show control", summary: "One GO for lights, audio and video.", about: ["You follow the script, written in Bardo or in PDF, and attach to every point the lights, sounds and projections you prepared: then a single GO is enough.", "On the night you open only Cue: it runs lights and sounds and projects on its own. It can work on two computers connected to each other, a main one and a backup."] },
  },
];

export function appText(app: AppInfo, lang: "it" | "en") {
  return lang === "en" ? app.en : { role: app.role, summary: app.summary, about: app.about };
}

/** Colours of an app for the class "app-ink", which picks the one of the current theme. */
export const inkStyle = (app: AppInfo): string => `--ink: ${app.accent}; --ink-dark: ${app.accentDark}`;
