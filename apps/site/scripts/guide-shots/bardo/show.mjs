// The script of the pictures: *Antigone*, in words written for this guide (no published translation).
//   {p:Ismene} character  {o:anfora} prop  {c:velo} costume  {l:luce dell’alba} light  {s:flauto} sound  (…) direction in a speech  / new verse
const CAT = { p: "personaggio", o: "oggetto", c: "costume", l: "luce", s: "suono", n: "scenografia" };

const PEOPLE = [
  ["Antigone", "figlia di Edipo", "Giulia Ferri"],
  ["Ismene", "sua sorella", "Marta Conti"],
  ["Creonte", "re di Tebe", "Paolo Serra"],
  ["Emone", "figlio di Creonte", "Luca Riva"],
  ["Corifeo", "capo dei vecchi di Tebe", "Anna Villa"],
  ["Guardia", "", "Luca Riva"],
];
const ITEMS = [
  ["oggetto", "anfora", "Per versare le libagioni."],
  ["oggetto", "pugnale", "Lo porta Emone alla cintura."],
  ["oggetto", "corona", ""],
  ["costume", "velo", "Scuro, da lutto."],
  ["luce", "luce dell’alba", "Bassa, dal fondo."],
  ["luce", "lampi", ""],
  ["suono", "flauto", "Lontano, dalla campagna."],
  ["suono", "trombe", ""],
  ["suono", "tuono", ""],
];

const ACTS = [
  [
    {
      title: "Davanti alla reggia",
      place: "Tebe. Davanti alla reggia, all’alba.",
      desc: "Antigone chiede aiuto alla sorella per seppellire Polinice.",
      lines: [
        "L’alba. {l:luce dell’alba} sulla porta della reggia. Entra {p:Antigone}, con il capo coperto da un {c:velo}, e conduce fuori {p:Ismene}.",
        "Antigone: Ismene, sorella mia, sangue del mio sangue,/sai tu di un solo dolore, fra quelli di Edipo,/che il cielo non ci abbia ancora mandato?",
        "Ismene: A me nessuna notizia è giunta, né lieta né triste,/da quando perdemmo in un giorno i due fratelli.",
        "Antigone: Lo sapevo. Per questo ti ho chiamata fuori dalle porte.",
        "Ismene: Che cosa c’è? Un pensiero oscuro ti agita.",
        "Antigone: Creonte concede la sepoltura a un fratello e la nega all’altro./Polinice resterà senza tomba e senza pianto.",
        "Lontano, un {s:flauto}.",
        "Ismene: E che cosa posso fare io (si stringe nel {c:velo}),/se le cose stanno così?",
        "Antigone: Solleverai con me quel morto?",
        "Ismene: Vuoi seppellirlo, quando la città lo vieta?",
        "Antigone: È mio fratello, ed è anche il tuo.",
        "Ismene: Pensa a come morì nostro padre, sorella./Siamo rimaste sole: non possiamo combattere contro chi comanda.",
        "Antigone: Fa’ come ti pare. Io lo seppellirò.",
        "Prende l’{o:anfora} ed esce. {p:Ismene} rientra nella reggia.",
      ],
    },
    {
      title: "Il bando",
      place: "La piazza davanti alla reggia.",
      desc: "Creonte parla agli anziani della città.",
      lines: [
        "Squilli di {s:trombe}. Entrano {p:Creonte}, con la {o:corona}, e il {p:Corifeo}.",
        "Creonte: Cittadini, gli dèi hanno raddrizzato le sorti della città,/dopo averle scosse con una grande tempesta…",
        "Corifeo: Tu comandi, e noi ascoltiamo.",
        "Creonte: Chi è caduto per la città avrà la tomba e gli onori./Chi le ha portato contro il fuoco resterà dov’è, e nessuno lo pianga.",
        "Corifeo: Così vuoi, e la legge è tua.",
        "Entra la {p:Guardia}, senza fiato.",
        "Guardia: Signore, non dirò che arrivo di corsa./Mi sono fermato tante volte, lungo la strada.",
        "Creonte: Parla, e poi vattene.",
        "Guardia: Il morto. Qualcuno l’ha coperto di polvere, e non c’è più nessuno.",
        "Un {s:tuono} lontano.",
        "Creonte: Trovate chi è stato. O pagherete voi per lui.",
      ],
    },
  ],
  [
    {
      title: "La cattura",
      place: "Davanti alla reggia. Mezzogiorno.",
      desc: "La guardia riporta Antigone.",
      lines: [
        "La {p:Guardia} spinge avanti {p:Antigone}. L’{o:anfora} cade e si rompe.",
        "Guardia: Ecco chi è stata. L’abbiamo presa mentre versava l’acqua sul morto.",
        "Creonte: Tu, che tieni gli occhi a terra: lo neghi?",
        "Antigone: Non lo nego. Sono stata io.",
        "Creonte: Sapevi che un bando lo vietava?",
        "Antigone: Lo sapevo. Era chiaro a tutti./Ma le leggi degli dèi non sono scritte, e non sono di ieri.",
        "Corifeo: È figlia di suo padre. Non sa piegarsi.",
      ],
    },
    {
      title: "Padre e figlio",
      place: "",
      desc: "Emone cerca di salvare Antigone.",
      lines: [
        "{l:lampi} all’orizzonte. Entra {p:Emone}, con un {o:pugnale} alla cintura.",
        "Creonte: Vieni da nemico, figlio, o mi vuoi bene comunque?",
        "Emone: Sono tuo, padre. Ma ascolta che cosa dice la città, al buio.",
        "Creonte: La città mi dirà come devo comandare?",
        "Emone: Non è una città, quella di un uomo solo.",
        "Creonte: Portate via la ragazza (ad {p:Antigone}). Subito.",
        "Emone: Allora morirà, e morendo porterà via qualcun altro.",
        "Un {s:tuono}. {p:Emone} esce. Buio.",
      ],
    },
  ],
];

const id = (name) => `ch-${name.toLowerCase()}`;
const itemId = (cat, name) => `it-${cat}-${name.replace(/\W+/g, "-")}`;

function inline(text, inSpeech) {
  const out = [];
  const push = (s, marks) =>
    s.split("/").forEach((part, i) => {
      if (i) out.push({ type: "hard_break" });
      if (part) out.push({ type: "text", text: part, ...(marks.length ? { marks } : {}) });
    });
  let depth = false;
  for (const [piece, code, word] of text.matchAll(/\{(\w):([^}]+)\}|[()]|[^{()]+/g)) {
    if (piece === "(") depth = inSpeech;
    const marks = depth ? [{ type: "inline_dir" }] : [];
    if (code) marks.push({ type: "cat", attrs: { cat: CAT[code], item: code === "p" ? id(word) : itemId(CAT[code], word) } });
    push(word ?? piece, marks);
    if (piece === ")") depth = false;
  }
  return out;
}

const auto = (n, kind, config) => ({ type: "auto", attrs: { id: `auto-${n}`, kind, config } });
const list = (n, config) => auto(n, "list", { what: ["oggetto"], form: "list", order: "alpha", group: "none", columns: "scene", description: false, where: "every", pages: true, present: false, title: "Indice degli oggetti", ...config });

/** The `.bardo` file (text). `lists`: with the index and the table at the end. */
export function script({ version = "1.0", versionLabel = "", lists = false, acts = ACTS, change = (t) => t, notes = [], ...data } = {}) {
  let n = 0;
  const content = [
    auto(1, "title", { showSubtitle: true, showBasedOn: true, showAuthors: true, showTranslation: true, showVersion: true }),
    auto(2, "characters", { title: "Personaggi", show: "short", order: "manual" }),
    auto(3, "cast", { title: "Cast e troupe", showActors: true }),
  ];
  acts.forEach((scenes, a) => {
    content.push({ type: "act", attrs: { id: `act-${a}`, title: "", desc: "" } });
    scenes.forEach((s, k) => {
      content.push({ type: "scene", attrs: { id: `scene-${a}-${k}`, title: s.title, place: s.place, desc: s.desc, silent: [] } });
      for (const raw of s.lines) {
        const line = change(raw);
        const m = /^(\p{Lu}\p{L}+): (.*)$/u.exec(line);
        n++;
        content.push(m ? { type: "speech", attrs: { id: `sp-${n}`, speaker: id(m[1]), name: m[1] }, content: inline(m[2], true) } : { type: "direction", attrs: { id: `dir-${n}` }, content: inline(line, false) });
      }
    });
  });
  if (lists) content.push({ type: "page_break" }, list(4, {}), list(5, { what: ["personaggio"], form: "table", order: "entry", title: "Personaggi per scena" }));
  return JSON.stringify({
    format: "bardo",
    formatVersion: 1,
    app: "Bardo",
    savedAt: "2026-12-20T18:00:00.000Z",
    data: {
      lang: "it",
      meta: { title: "Antigone", subtitle: "Tragedia", basedOn: "", authors: "Sofocle", translation: "" },
      version,
      versionLabel,
      characters: PEOPLE.map(([name, short, actor]) => ({ id: id(name), name, short, long: "", actor })),
      items: ITEMS.map(([cat, name, description]) => ({ id: itemId(cat, name), cat, name, description })),
      cast: [["Regia", "Elena Galli"], ["Luci", "Davide Neri"], ["Audio", "Sara Monti"]].map(([role, people], i) => ({ id: `role-${i}`, role, people })),
      notes,
      ...data,
    },
    content,
    versions: [],
  });
}

/** The same show as somebody would write it in Word or in a text file. */
export const PLAIN = `ANTIGONE
di Sofocle

Personaggi
ANTIGONE, figlia di Edipo
ISMENE, sua sorella
CREONTE, re di Tebe

ATTO PRIMO

Scena prima

(Alba. Antigone conduce fuori Ismene.)

ANTIGONE: Ismene, sorella mia, sangue del mio sangue.
ISMENE: Che cosa c'è? (piano) Un pensiero oscuro ti agita.
ANTIGONE: Solleverai con me quel morto?
ISMENE: Vuoi seppellirlo, quando la città lo vieta?

Scena seconda

(Squilli di tromba. Entra Creonte.)

CREONTE: Cittadini, ascoltate il mio bando.
`;
