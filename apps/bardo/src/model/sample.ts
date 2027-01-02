import type { Mark, Node as PMNode } from "prosemirror-model";
import { DEFAULT_CAST_CONFIG, DEFAULT_CHARACTERS_CONFIG, DEFAULT_TITLE_CONFIG, defaultListConfig, emptyData, newId } from "./defaults";
import { schema } from "./schema";
import { CHARACTER_CAT, type CatItem, type Character, type DocData, type DocLang } from "./types";

/*
 * The example script: the opening of Sophocles' "Antigone".
 * Both translations are Bardo's own.
 * Little markup used below:
 *   {p:Ismene}  character    {o:anfora} prop        {c:velo} costume
 *   {l:luce dell’alba} light  {s:flauto} sound      (…) inside a speech: inline direction
 *   \n line break (verse)
 */

type Line = ["S", string, string] | ["D", string];

interface SampleText {
  meta: DocData["meta"];
  chars: [string, string, string][];
  items: [string, string, string][];
  scene1: { title: string; place: string; desc: string };
  scene2: { title: string; place: string; desc: string };
  lines1: Line[];
  lines2: Line[];
  note: { anchor: string; text: string; author: string };
  roles: [string, string][];
}

const IT: SampleText = {
  meta: { title: "Antigone", subtitle: "Tragedia", basedOn: "", authors: "Sofocle", translation: "Traduzione d’esempio di Bardo" },
  chars: [
    ["antigone", "Antigone", "figlia di Edipo"],
    ["ismene", "Ismene", "sua sorella"],
    ["creonte", "Creonte", "re di Tebe"],
    ["emone", "Emone", "figlio di Creonte"],
    ["tiresia", "Tiresia", "indovino"],
    ["euridice", "Euridice", "moglie di Creonte"],
    ["corifeo", "Corifeo", "capo dei vecchi di Tebe"],
    ["guardia", "Guardia", ""],
    ["messaggero", "Messaggero", ""],
  ],
  items: [
    ["oggetto", "anfora", "Per versare le libagioni."],
    ["costume", "velo", "Scuro, da lutto."],
    ["luce", "luce dell’alba", "Bassa, dal fondo."],
    ["suono", "flauto", "Lontano, dalla campagna."],
    ["suono", "trombe", ""],
  ],
  scene1: { title: "Davanti alla reggia", place: "Tebe. Davanti alla reggia, all’alba.", desc: "Antigone chiede aiuto alla sorella per seppellire Polinice." },
  scene2: { title: "Il bando", place: "La piazza davanti alla reggia.", desc: "Creonte parla agli anziani della città." },
  lines1: [
    ["D", "L’alba. {l:luce dell’alba} sulla porta della reggia. Entra {p:Antigone}, con il capo coperto da un {c:velo}, e conduce fuori {p:Ismene}."],
    ["S", "antigone", "Ismene, sorella mia, sangue del mio sangue,\nsai tu di un solo dolore, fra quelli di Edipo,\nche il cielo non ci abbia ancora mandato?"],
    ["S", "ismene", "A me nessuna notizia è giunta, né lieta né triste,\nda quando perdemmo in un giorno i due fratelli."],
    ["S", "antigone", "Lo sapevo. Per questo ti ho chiamata fuori dalle porte."],
    ["S", "ismene", "Che cosa c’è? Un pensiero oscuro ti agita."],
    ["S", "antigone", "Creonte concede la sepoltura a un fratello e la nega all’altro.\nPolinice resterà senza tomba e senza pianto."],
    ["D", "Lontano, un {s:flauto}."],
    ["S", "ismene", "E che cosa posso fare io (si stringe nel {c:velo}),\nse le cose stanno così?"],
    ["S", "antigone", "Solleverai con me quel morto?"],
    ["S", "ismene", "Vuoi seppellirlo, quando la città lo vieta?"],
    ["S", "antigone", "È mio fratello, ed è anche il tuo."],
    ["S", "ismene", "Pensa a come morì nostro padre, sorella.\nSiamo rimaste sole: non possiamo combattere contro chi comanda."],
    ["S", "antigone", "Fa’ come ti pare. Io lo seppellirò."],
    ["D", "Prende l’{o:anfora} ed esce. {p:Ismene} rientra nella reggia."],
  ],
  lines2: [
    ["D", "Squilli di {s:trombe}. Entrano {p:Creonte}, il {p:Corifeo} e le guardie."],
    ["S", "creonte", "Cittadini, gli dèi hanno raddrizzato le sorti della città,\ndopo averle scosse con una grande tempesta…"],
  ],
  note: { anchor: "tempesta", text: "Tuono prima o dopo la battuta?", author: "Regia" },
  roles: [
    ["Autore", "Sofocle"],
    ["Regia", ""],
    ["Luci", ""],
    ["Audio", ""],
  ],
};

const EN: SampleText = {
  meta: { title: "Antigone", subtitle: "A tragedy", basedOn: "", authors: "Sophocles", translation: "Bardo’s sample translation" },
  chars: [
    ["antigone", "Antigone", "daughter of Oedipus"],
    ["ismene", "Ismene", "her sister"],
    ["creonte", "Creon", "King of Thebes"],
    ["emone", "Haemon", "son of Creon"],
    ["tiresia", "Tiresias", "a seer"],
    ["euridice", "Eurydice", "wife of Creon"],
    ["corifeo", "Leader", "leader of the elders of Thebes"],
    ["guardia", "Guard", ""],
    ["messaggero", "Messenger", ""],
  ],
  items: [
    ["oggetto", "jar", "To pour the libations."],
    ["costume", "veil", "Dark, for mourning."],
    ["luce", "dawn light", "Low, from the back."],
    ["suono", "flute", "Far off, in the fields."],
    ["suono", "trumpets", ""],
  ],
  scene1: { title: "Before the palace", place: "Thebes. Before the palace, at dawn.", desc: "Antigone asks her sister to help her bury Polynices." },
  scene2: { title: "The edict", place: "The square before the palace.", desc: "Creon speaks to the elders of the city." },
  lines1: [
    ["D", "Dawn. {l:dawn light} on the palace door. Enter {p:Antigone}, her head covered by a {c:veil}, leading {p:Ismene} out."],
    ["S", "antigone", "Ismene, my sister, my own flesh and blood,\ndo you know of one sorrow left from Oedipus\nthat heaven has not yet sent us?"],
    ["S", "ismene", "No news has reached me, glad or bitter,\nsince the day we lost our two brothers."],
    ["S", "antigone", "I knew it. That is why I called you outside the gates."],
    ["S", "ismene", "What is it? Some dark thought is troubling you."],
    ["S", "antigone", "Creon grants one brother a grave and denies it to the other.\nPolynices is to lie unburied and unwept."],
    ["D", "Far off, a {s:flute}."],
    ["S", "ismene", "And what can I do (she draws her {c:veil} close),\nif this is how things stand?"],
    ["S", "antigone", "Will you lift the body with me?"],
    ["S", "ismene", "You mean to bury him, when the city forbids it?"],
    ["S", "antigone", "He is my brother, and yours too."],
    ["S", "ismene", "Think how our father died, sister.\nWe are left alone: we cannot fight those who rule."],
    ["S", "antigone", "Do as you like. I will bury him."],
    ["D", "She takes the {o:jar} and leaves. {p:Ismene} goes back into the palace."],
  ],
  lines2: [
    ["D", "Flourish of {s:trumpets}. Enter {p:Creon}, the {p:Leader} and the guards."],
    ["S", "creonte", "Citizens, the gods have set the city upright again,\nafter shaking it with a great storm…"],
  ],
  note: { anchor: "storm", text: "Thunder before or after the line?", author: "Director" },
  roles: [
    ["Author", "Sophocles"],
    ["Director", ""],
    ["Lighting", ""],
    ["Sound", ""],
  ],
};

const CAT_CODES: Record<string, string> = { p: CHARACTER_CAT, o: "oggetto", c: "costume", l: "luce", s: "suono" };

/** The example script ("Antigone", opening scenes) in the chosen language. */
export function sampleDoc(lang: DocLang): PMNode {
  const T = lang === "it" ? IT : EN;
  const n = schema.nodes;
  const m = schema.marks;
  const data = emptyData(lang);
  data.meta = { ...T.meta };
  data.version = "1.0";
  const charIds = new Map<string, string>();
  data.characters = T.chars.map(([key, name, short]): Character => {
    const id = `ch-${key}`;
    charIds.set(key, id);
    return { id, name, short, long: "", actor: "" };
  });
  const byName = new Map(data.characters.map((c) => [c.name.toLowerCase(), c.id]));
  data.items = T.items.map(([cat, name, description]): CatItem => ({ id: `it-${cat}-${name.replace(/\s+/g, "-")}`, cat, name, description }));
  const itemByName = new Map(data.items.map((i) => [`${i.cat}:${i.name}`, i.id]));
  data.cast = T.roles.map(([role, people]) => ({ id: newId("role"), role, people }));
  const noteId = newId("note");
  data.notes = [{ id: noteId, text: T.note.text, author: T.note.author, created: new Date().toISOString() }];

  /** Turns the little markup into text nodes with marks. */
  const inline = (src: string, allowInline: boolean): PMNode[] => {
    const out: PMNode[] = [];
    const push = (text: string, marks: Mark[]) => {
      const parts = text.split("\n");
      parts.forEach((p, i) => {
        if (i > 0) out.push(n.hard_break.create());
        if (!p) return;
        // The note anchor gets its mark.
        const at = p.indexOf(T.note.anchor);
        if (at >= 0) {
          if (at > 0) out.push(schema.text(p.slice(0, at), marks));
          out.push(schema.text(T.note.anchor, [...marks, m.note.create({ id: noteId })]));
          const rest = p.slice(at + T.note.anchor.length);
          if (rest) out.push(schema.text(rest, marks));
        } else out.push(schema.text(p, marks));
      });
    };
    const re = /\{(\w):([^}]+)\}|\(([^)]*)\)/g;
    let last = 0;
    let match: RegExpExecArray | null;
    const base = (inParen: boolean): Mark[] => (inParen && allowInline ? [m.inline_dir.create()] : []);
    while ((match = re.exec(src))) {
      if (match.index > last) push(src.slice(last, match.index), []);
      if (match[1]) {
        const cat = CAT_CODES[match[1]];
        const name = match[2];
        const item = cat === CHARACTER_CAT ? byName.get(name.toLowerCase()) ?? "" : itemByName.get(`${cat}:${name}`) ?? "";
        push(name, [m.cat.create({ cat, item })]);
      } else {
        // Inline direction: keep the parentheses, mark the whole thing.
        const innerParts = inline(match[3], false);
        const mark = base(true);
        out.push(schema.text("(", mark));
        for (const p of innerParts) out.push(p.isText ? p.mark([...p.marks, ...mark]) : p);
        out.push(schema.text(")", mark));
      }
      last = re.lastIndex;
    }
    if (last < src.length) push(src.slice(last), []);
    return out;
  };

  const lines = (list: Line[]): PMNode[] =>
    list.map((l) => {
      if (l[0] === "D") return n.direction.create({ id: newId("dir") }, inline(l[1], false));
      const id = charIds.get(l[1]) ?? "";
      const name = data.characters.find((c) => c.id === id)?.name ?? "";
      return n.speech.create({ id: newId("sp"), speaker: id, name }, inline(l[2], true));
    });

  return n.doc.create({ data }, [
    n.auto.create({ id: newId("auto"), kind: "title", config: DEFAULT_TITLE_CONFIG }),
    n.auto.create({ id: newId("auto"), kind: "characters", config: DEFAULT_CHARACTERS_CONFIG(lang) }),
    n.auto.create({ id: newId("auto"), kind: "cast", config: DEFAULT_CAST_CONFIG(lang) }),
    n.act.create({ id: newId("act") }),
    n.scene.create({ id: newId("scene"), ...T.scene1, silent: [] }),
    ...lines(T.lines1),
    n.scene.create({ id: newId("scene"), ...T.scene2, silent: [] }),
    ...lines(T.lines2),
    n.page_break.create(),
    n.auto.create({ id: newId("auto"), kind: "list", config: defaultListConfig(lang, "index") }),
    n.auto.create({ id: newId("auto"), kind: "list", config: defaultListConfig(lang, "presence") }),
  ]);
}
