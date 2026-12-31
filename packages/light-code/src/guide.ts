import type { Rig } from "./compile";
import { GROUPS, LIBRARY, VALUES, type Fn, type GroupId, type Lang } from "./library";
import { COLORS } from "./values";

/**
 * The manual of the language, once: the website draws it with lamps that move, `manual()` writes it as Markdown for
 * who (or what) reads text. The functions are not listed here: they come from the library, so nothing can be forgotten.
 */

type Text = Record<Lang, string>;

export type Block =
  | { k: "p"; text: Text }
  /** Lines of code; `see` says what they do. */
  | { k: "code"; code: string; see?: Text }
  | { k: "table"; head: Text[]; rows: (string | Text)[][] };

export interface Section {
  id: string;
  title: Text;
  blocks: Block[];
}

export const MANUAL: Section[] = [
  {
    id: "start",
    title: { en: "In one minute", it: "In un minuto" },
    blocks: [
      { k: "p", text: { en: "A dynamic memory is a memory of Granvelo whose lights move by themselves. It is made of lines like this:", it: "Una memoria dinamica è una memoria di Granvelo in cui le luci si muovono da sole. È fatta di righe come questa:" } },
      { k: "code", code: "light(1-4) = fire()", see: { en: "Lights 1, 2, 3 and 4 become a fire.", it: "Le luci 1, 2, 3 e 4 diventano un fuoco." } },
      { k: "p", text: { en: "On the left of the = **which lights**, on the right **what they do**. This is already enough: choose a function from the list and write it on the right.", it: "A sinistra dell'= **quali luci**, a destra **che cosa fanno**. Basta già così: scegli una funzione dall'elenco e scrivila a destra." } },
      { k: "p", text: { en: "Between the brackets you can change its characteristics, only the ones you want. Those you do not write stay normal.", it: "Tra le parentesi puoi cambiarne le caratteristiche, solo quelle che vuoi. Quelle che non scrivi restano normali." } },
      { k: "code", code: "light(1-4) = lightning(speed=0.9, color=#fffcf5)", see: { en: "A storm, a little slower, with warmer lightning.", it: "Una tempesta un po' più lenta, con i lampi più caldi." } },
      { k: "p", text: { en: "Each line does one thing. Capital letters and spaces do not matter. A mistake never turns off the show: the line with the mistake does nothing, and Granvelo says what is wrong.", it: "Ogni riga fa una cosa. Maiuscole e spazi non contano. Un errore non spegne mai lo spettacolo: la riga sbagliata non fa niente, e Granvelo dice che cosa non va." } },
    ],
  },
  {
    id: "lights",
    title: { en: "Which lights", it: "Quali luci" },
    blocks: [
      {
        k: "table",
        head: [{ en: "You write", it: "Scrivi" }, { en: "It means", it: "Significa" }],
        rows: [
          ["`light(1)`", { en: "light number 1", it: "la luce numero 1" }],
          ["`light(1, 3, 5-8)`", { en: "lights 1, 3 and from 5 to 8", it: "le luci 1, 3 e dalla 5 alla 8" }],
          ['`light("Par left")`', { en: "the light with that name, as in Granvelo", it: "la luce con quel nome, come in Granvelo" }],
          ['`group("Front")`', { en: "all the lights of a group", it: "tutte le luci di un gruppo" }],
          ["`dmx(1-16)`", { en: "DMX channels from 1 to 16, one by one", it: "i canali DMX dall'1 al 16, uno per uno" }],
          ["`all`", { en: "all the lights", it: "tutte le luci" }],
          ['`light(1), group("Back")`', { en: "both", it: "tutti e due" }],
        ],
      },
      { k: "p", text: { en: "`light(…)` and `dmx(…)` are two ways of saying the same lights: if light 1 is on channels 1–4, `light(1) = red` and `dmx(1-4) = red` do the same. With `dmx`, a number goes on **each channel** as it is, so a random number changes the colour too:", it: "`light(…)` e `dmx(…)` sono due modi di indicare le stesse luci: se la luce 1 è sui canali 1–4, `light(1) = red` e `dmx(1-4) = red` fanno la stessa cosa. Con `dmx` un numero va su **ogni canale** così com'è, quindi un numero a caso cambia anche il colore:" } },
      { k: "code", code: "dmx(1-16) = rand(speed=0.7)", see: { en: "Four PARs with four channels each: random brightness and colours.", it: "Quattro PAR da quattro canali: intensità e colori a caso." } },
      { k: "p", text: { en: "The order counts: in effects that run, `light(4-1)` runs the other way. The lines are read from the top: if two speak of the same light, the last one wins.", it: "L'ordine conta: negli effetti che corrono, `light(4-1)` corre al contrario. Le righe si leggono dall'alto: se due parlano della stessa luce, vince l'ultima." } },
      { k: "code", code: "light(1-4) = fire()\nlight(4) = candle()", see: { en: "Fire on the first three, a candle on the fourth.", it: "Fuoco sulle prime tre, una candela sulla quarta." } },
      { k: "p", text: { en: "The code belongs to the whole memory: the lights it names follow the code instead of the levels of their channels; the ones you do not name stay as they are on the faders of the memory.", it: "Il codice vale per tutta la memoria: le luci che nomini seguono il codice al posto dei livelli dei loro canali; quelle che non nomini restano come sono sui cursori della memoria." } },
    ],
  },
  {
    id: "values",
    title: { en: "Colour or brightness", it: "Colore o intensità" },
    blocks: [
      { k: "p", text: { en: "On the right there can be a **colour** or a **number**. A colour takes the whole light: its colour and how bright it is. A number is only the brightness, from 0 (off) to 1 (full): the colour stays the one on the faders of that light, or white if it has none.", it: "A destra può esserci un **colore** o un **numero**. Un colore comanda tutta la luce: il colore e quanto è forte. Un numero è solo l'intensità, da 0 (spenta) a 1 (piena): il colore resta quello dei cursori di quella luce, o bianco se non ne ha." } },
      { k: "code", code: "light(1) = #ff8000\nlight(2) = orange * 40%\nlight(3) = 0.8", see: { en: "Orange at full, orange at 40%, and the brightness of light 3 at 80%.", it: "Arancione al massimo, arancione al 40%, e l'intensità della luce 3 all'80%." } },
      {
        k: "table",
        head: [{ en: "You write", it: "Scrivi" }, { en: "It means", it: "Significa" }],
        rows: [
          ["`#ff8000`", { en: "a colour, as on websites (red, green and blue in hexadecimal)", it: "un colore, come nei siti web (rosso, verde e blu in esadecimale)" }],
          [Object.keys(COLORS).map((c) => `\`${c}\``).join(" "), { en: "colours by name", it: "colori per nome" }],
          ["`0.7` `70%`", { en: "the same number (decimals with the point)", it: "lo stesso numero (i decimali con il punto)" }],
          ["`2s` `500ms` `3min`", { en: "a time", it: "un tempo" }],
          ["`120bpm` `2hz`", { en: "a time too: 120 a minute, or 2 a second, are one every half second", it: "anche questo è un tempo: 120 al minuto, o 2 al secondo, sono uno ogni mezzo secondo" }],
          ["`[red, gold, blue]`", { en: "a list", it: "un elenco" }],
          ["`// …`", { en: "a note for yourself: it does nothing", it: "un appunto per te: non fa niente" }],
        ],
      },
      { k: "p", text: { en: "Some characteristics are written alone, without =: `sync`, `listen`, `reverse`.", it: "Alcune caratteristiche si scrivono da sole, senza =: `sync`, `listen`, `reverse`." } },
      { k: "code", code: "light(1-4) = disco(listen)", see: { en: "Disco lights that follow the music playing on the computer.", it: "Luci da discoteca che seguono la musica che suona sul computer." } },
      { k: "p", text: { en: "In a line you can also command one thing alone, with a dot:", it: "In una riga puoi comandare anche una cosa sola, con il punto:" } },
      {
        k: "table",
        head: [{ en: "You write", it: "Scrivi" }, { en: "It commands", it: "Comanda" }],
        rows: [
          ["`light(1).color`", { en: "only the colour; the brightness stays as it is", it: "solo il colore; l'intensità resta com'è" }],
          ["`light(1).level`", { en: "only the brightness", it: "solo l'intensità" }],
          ["`light(1).pan` `.tilt`", { en: "where a moving head points (0–1)", it: "dove punta una testa mobile (0–1)" }],
          ["`.red` `.green` `.blue` `.white` `.amber` `.uv` `.strobe` `.zoom` `.focus` `.gobo` `.wheel` `.speed` `.smoke` `.fan` `.macro`", { en: "that channel, if the light has it (0–1)", it: "quel canale, se la luce ce l'ha (0–1)" }],
        ],
      },
      { k: "code", code: "light(1-4).color = rainbow()\nlight(1-4).level = wave(3s)", see: { en: "The colours turn while the brightness goes up and down.", it: "I colori girano mentre l'intensità sale e scende." } },
    ],
  },
  {
    id: "together",
    title: { en: "Putting things together", it: "Mettere insieme" },
    blocks: [
      { k: "p", text: { en: "Effects are added, multiplied and mixed as numbers are.", it: "Gli effetti si sommano, si moltiplicano e si mescolano come i numeri." } },
      { k: "code", code: "light(1-4) = #0a1a40 * 0.3 + lightning(every=10s)", see: { en: "A dark blue night, and lightning over it: + puts one light on top of another.", it: "Una notte blu scura, e sopra i fulmini: + mette una luce sopra l'altra." } },
      { k: "code", code: "light(1-4) = fire() * 50%", see: { en: "A fire at half: × makes it weaker.", it: "Un fuoco a metà: × la indebolisce." } },
      { k: "code", code: "light(1-4) = warm * wave(6s, min=30%)", see: { en: "A warm white that breathes.", it: "Un bianco caldo che respira." } },
      { k: "code", code: "light(1-4) = if(t < 10s, candle(), fire())", see: { en: "A candle; after ten seconds, a fire.", it: "Una candela; dopo dieci secondi, un fuoco." } },
      { k: "p", text: { en: "A thing used more than once can be given a name:", it: "A una cosa usata più volte puoi dare un nome:" } },
      { k: "code", code: "night = #102050 * 40%\nlight(1-3) = night\nlight(4) = night + tv(level=60%)", see: { en: "Night, and in a corner a television.", it: "Notte, e in un angolo un televisore." } },
    ],
  },
  {
    id: "live",
    title: { en: "Played live, with your hands", it: "Suonate dal vivo, con le mani" },
    blocks: [
      { k: "p", text: { en: "Some functions listen to your hands: during the show you play the lights with a game controller (PlayStation, Xbox or similar), with the keyboard or with the mouse. They work with any of the three, without writing anything: the controller is the most comfortable, the keyboard is always there.", it: "Alcune funzioni ascoltano le tue mani: durante lo spettacolo suoni le luci con un controller da videogioco (PlayStation, Xbox o simili), con la tastiera o con il mouse. Funzionano con uno qualsiasi dei tre, senza scrivere niente: il controller è il più comodo, la tastiera c'è sempre." } },
      { k: "code", code: "light(1-8) = #0a1a40 * 0.3 + strike()", see: { en: "Night; every press of ○, or of the letter J, is a stroke of lightning.", it: "Notte; ogni pressione di ○, o della lettera J, è un fulmine." } },
      { k: "code", code: "light(1-8) = fire(speed=knob(min=0.3, max=4))", see: { en: "A fire you stir: the right stick, or the arrows ↑ ↓, make it quicker or slower.", it: "Un fuoco che attizzi tu: la levetta destra, o le frecce ↑ ↓, lo rendono più svelto o più lento." } },
      { k: "code", code: "light(1-8) = blue * 20% + follow(color=warm)", see: { en: "The followspot: with the right stick, the arrows or the mouse you keep the light on somebody who walks. Moving heads turn towards them; the fixed lights come on as they pass.", it: "Il seguipersona: con la levetta destra, le frecce o il mouse tieni la luce su chi cammina. Le teste mobili si girano verso di lui; le luci fisse si accendono al suo passaggio." } },
      { k: "code", code: "light(1-8) = next([fire(), water(), lightning()], [r1, n], fade=2s)", see: { en: "Every press of R1, or of the letter N, goes to the next one.", it: "Ogni pressione di R1, o della lettera N, passa al successivo." } },
      { k: "p", text: { en: "To choose what to press, write it: `strike(circle)`, `strike(k)`, or both in square brackets, `strike([circle, k])`.", it: "Per scegliere che cosa premere, scrivilo: `strike(circle)`, `strike(k)`, oppure tutti e due tra parentesi quadre, `strike([circle, k])`." } },
      {
        k: "table",
        head: [{ en: "You write", it: "Scrivi" }, { en: "What it is", it: "Che cos'è" }, { en: "On an Xbox controller", it: "Su un controller Xbox" }],
        rows: [
          ["`cross` `circle` `square` `triangle`", "✕ ○ □ △", "A B X Y"],
          ["`l1` `r1` `l2` `r2`", "L1 R1 L2 R2", "LB RB LT RT"],
          ["`up` `down` `left` `right`", { en: "the arrows of the controller", it: "le frecce del controller" }, { en: "the same", it: "le stesse" }],
          ["`l3` `r3`", { en: "the sticks, pressed", it: "le levette, premute" }, { en: "the same", it: "le stesse" }],
          ["`a` … `z`", { en: "a letter of the keyboard", it: "una lettera della tastiera" }, "–"],
          ["`click`", { en: "a click on the drawing of the stage", it: "un clic sul disegno del palco" }, "–"],
        ],
      },
      {
        k: "table",
        head: [{ en: "Where `stick` is wanted", it: "Dove serve `stick`" }, { en: "What it is", it: "Che cos'è" }],
        rows: [
          ["`left` `right`", { en: "the sticks of the controller", it: "le levette del controller" }],
          ["`arrows`", { en: "the arrows of the keyboard", it: "le frecce della tastiera" }],
          ["`mouse`", { en: "the mouse, dragged on the drawing of the stage with the button down", it: "il mouse, trascinato sul disegno del palco con il pulsante premuto" }],
        ],
      },
      { k: "p", text: { en: "While the memory is on stage, the buttons, letters and sticks its code uses are only for the lights: they do not give their usual command. Only **GO** and **Emergency** never change, on the controller and on the keyboard: usually GO is ✕ and Emergency the letter E, so choose others for the effects. Letters do nothing while you are writing in a field. In Cue there is no drawing of the stage: use the controller or the keyboard.", it: "Finché la memoria è sul palco, i pulsanti, le lettere e le levette usati dal codice servono solo alle luci: non danno il loro solito comando. Solo **GO** ed **Emergenza** non cambiano mai, sul controller e sulla tastiera: di solito il GO è ✕ e l'Emergenza la lettera E, quindi per gli effetti scegline altri. Le lettere non fanno niente mentre scrivi in un campo. In Cue non c'è il disegno del palco: usa il controller o la tastiera." } },
      { k: "p", text: { en: "For the followspot with moving heads, calibrate them first (page Lights): on the real stage they look where they should only after that.", it: "Per il seguipersona con le teste mobili, prima tarale (pagina Luci): solo dopo, sul palco vero, guardano dove devono." } },
    ],
  },
  {
    id: "maths",
    title: { en: "For those who like mathematics", it: "Per chi ama la matematica" },
    blocks: [
      { k: "p", text: { en: "Everything above is enough for a show. But on the right of the = there can be any formula, as in a spreadsheet, worked out again 40 times a second. The most useful value is `t`: the seconds since the memory started.", it: "Quello che c'è qui sopra basta per uno spettacolo. Ma a destra dell'= può esserci qualsiasi formula, come in un foglio di calcolo, ricalcolata 40 volte al secondo. Il valore più utile è `t`: i secondi da quando è partita la memoria." } },
      { k: "code", code: "light(1-4) = 0.5 + 0.5 * sin(t)", see: { en: "The sine goes from −1 to 1; this way it becomes a light from 0 to 1.", it: "Il seno va da −1 a 1; così diventa una luce da 0 a 1." } },
      { k: "code", code: "light(1-4) = 0.5 + 0.5 * sin(2 * t + i)", see: { en: "Twice as fast, and each light a little later than the one before.", it: "Il doppio più veloce, e ogni luce un po' dopo la precedente." } },
      { k: "code", code: "light(1-4) = blue * max(0, sin(t)) + red * max(0, cos(t))", see: { en: "Blue and red taking turns.", it: "Blu e rosso che si danno il cambio." } },
      {
        k: "table",
        head: [{ en: "Value", it: "Valore" }, { en: "What it is", it: "Che cos'è" }],
        rows: Object.entries(VALUES).map(([name, v]) => [`\`${name}\``, v]),
      },
      {
        k: "table",
        head: [{ en: "Signs", it: "Segni" }, { en: "What they do", it: "Che cosa fanno" }],
        rows: [
          ["`+` `-` `*` `/` `^`", { en: "the usual operations; ^ is the power", it: "le solite operazioni; ^ è l'elevamento a potenza" }],
          ["`<` `>` `<=` `>=` `==` `!=`", { en: "comparisons: 1 when true, 0 when not", it: "confronti: 1 se è vero, 0 se non lo è" }],
        ],
      },
      { k: "p", text: { en: "You can write functions of your own, with the characteristics you want:", it: "Puoi scrivere funzioni tue, con le caratteristiche che vuoi:" } },
      { k: "code", code: "pulse(c, every=1s) = c * max(0, 1 - 2 * mod(t, every) / every)\nlight(1,3) = pulse(red)\nlight(2,4) = pulse(blue, every=0.5s)", see: { en: "A flash that fades, red once a second and blue twice.", it: "Un colpo di luce che si spegne: rosso ogni secondo, blu due volte al secondo." } },
    ],
  },
];

export const FUNCTIONS_TITLE: Text = { en: "All the functions", it: "Tutte le funzioni" };

/** `fire(speed=1, level=1, …)`, as it is without writing anything. */
export function signature(f: Fn): string {
  if (f.rest) return `${f.name}(a, b, …)`;
  return `${f.name}(${f.params.map((p) => (p.type === "flag" || p.def === undefined ? p.name : `${p.name}=${p.def}`)).join(", ")})`;
}

const GIVES: Record<Fn["gives"], Text> = {
  color: { en: "a colour", it: "un colore" },
  number: { en: "a number (only the brightness)", it: "un numero (solo l'intensità)" },
  either: { en: "a colour or a number", it: "un colore o un numero" },
};
export const gives = (f: Fn, lang: Lang): string => GIVES[f.gives][lang];

const T = {
  alone: { en: "written alone: ", it: "si scrive da sola: " },
  also: { en: "Also", it: "Anche" },
  gives: { en: "Gives", it: "Dà" },
  title: { en: "Dynamic memories of Granvelo: the language of the lights", it: "Memorie dinamiche di Granvelo: il linguaggio delle luci" },
} satisfies Record<string, Text>;

/** What a function accepts, one line each: "speed", "= 1", "1 is normal…". */
export const paramLines = (f: Fn, lang: Lang) => f.params.map((p) => ({ name: p.name, def: p.type === "flag" ? null : (p.def ?? null), flag: p.type === "flag", text: p[lang] }));

const cell = (s: string) => s.replace(/\|/g, "\\|");

/** The whole manual as Markdown. */
export function manual(lang: Lang): string {
  const out: string[] = [`# ${T.title[lang]}`];
  for (const s of MANUAL) {
    out.push(`## ${s.title[lang]}`);
    for (const b of s.blocks) {
      if (b.k === "p") out.push(b.text[lang]);
      else if (b.k === "code") out.push(`\`\`\`\n${b.see ? `// ${b.see[lang]}\n` : ""}${b.code}\n\`\`\``);
      else out.push([`| ${b.head.map((h) => h[lang]).join(" | ")} |`, `|${b.head.map(() => " --- |").join("")}`, ...b.rows.map((r) => `| ${r.map((c) => cell(typeof c === "string" ? c : c[lang])).join(" | ")} |`)].join("\n"));
    }
  }
  out.push(`## ${FUNCTIONS_TITLE[lang]}`);
  for (const g of Object.keys(GROUPS) as GroupId[]) {
    out.push(`### ${GROUPS[g][lang]}`);
    for (const f of LIBRARY.filter((x) => x.group === g)) {
      const lines = [`**\`${signature(f)}\`** — ${f[lang]} ${T.gives[lang]}: ${gives(f, lang)}.${f.aliases ? ` ${T.also[lang]}: ${f.aliases.map((a) => `\`${a}\``).join(", ")}.` : ""}`];
      for (const p of paramLines(f, lang)) lines.push(`- \`${p.name}\`: ${p.flag ? T.alone[lang] : ""}${p.text}`);
      out.push(lines.join("\n"), `\`\`\`\n${f.examples.join("\n")}\n\`\`\``);
    }
  }
  return `${out.join("\n\n")}\n`;
}

/** The rules an artificial intelligence must keep to, so that what it writes can be pasted as it is. */
export function rulesForAI(lang: Lang): string {
  return lang === "it"
    ? `# Il tuo compito

Scrivi il codice di una memoria dinamica per Granvelo, un programma che comanda le luci di un teatro. La persona ti descrive a parole l'effetto che vuole; tu rispondi con il codice da incollare nel programma.

- Rispondi con **un solo blocco di codice**, completo e pronto da incollare, e al massimo due frasi per spiegarlo. Se la persona vuole una modifica, riscrivi tutto il codice.
- Usa **solo** ciò che è descritto qui sotto: non è Python né JavaScript, non esistono cicli, punti e virgola o altre funzioni.
- Una riga per ogni gruppo di luci: a sinistra dell'= quali luci, a destra che cosa fanno. Parti dalle funzioni pronte (\`fire\`, \`tv\`, \`traffic\`…); scrivi formule solo se non bastano.
- Decimali con il punto. Intensità da 0 a 1. Tempi con l'unità (\`2s\`, \`120bpm\`). Commenti con \`//\`, in italiano, brevi.
- Se la persona vuole comandare l'effetto dal vivo, usa le funzioni dal vivo (\`strike\`, \`knob\`, \`follow\`…) come sono: rispondono a controller, tastiera e mouse. Se ne servono più d'una dello stesso tipo, dai a ognuna un pulsante e una lettera (\`strike([circle, k])\`). Non usare \`cross\`, \`e\`, \`p\`, \`b\` e \`f\`: danno già dei comandi.
- Se non sai quali luci usare, scrivi \`all\` o chiedi i numeri delle luci.
- Lampi e strobo veloci possono far male a chi soffre di epilessia fotosensibile: se li usi, ricordalo.
`
    : `# Your task

Write the code of a dynamic memory for Granvelo, a program that controls the lights of a theatre. The person describes the effect they want; you answer with the code to paste into the program.

- Answer with **a single block of code**, complete and ready to paste, and at most two sentences of explanation. If the person wants a change, write the whole code again.
- Use **only** what is described below: it is not Python or JavaScript, there are no loops, semicolons or other functions.
- One line for each set of lights: on the left of the = which lights, on the right what they do. Start from the ready-made functions (\`fire\`, \`tv\`, \`traffic\`…); write formulas only when they are not enough.
- Decimals with the point. Brightness from 0 to 1. Times with their unit (\`2s\`, \`120bpm\`). Comments with \`//\`, short.
- If the person wants to play the effect live, use the live functions (\`strike\`, \`knob\`, \`follow\`…) as they are: they answer to controller, keyboard and mouse. If more than one of the same kind is needed, give each a button and a letter (\`strike([circle, k])\`). Do not use \`cross\`, \`e\`, \`p\`, \`b\` and \`f\`: they already give commands.
- If you do not know which lights to use, write \`all\` or ask for the numbers of the lights.
- Fast flashes and strobes can harm people with photosensitive epilepsy: if you use them, say so.
`;
}

/** The lights of a show, in words: with the manual, an artificial intelligence knows what it can write. */
export function describeRig(rig: Rig, lang: Lang): string {
  const it = lang === "it";
  const lights = [...rig.lights].filter((l) => !l.unused).sort((p, q) => p.number - q.number);
  const lines = lights.map((l) => {
    const colour = ["red", "green", "blue"].every((c) => l.channels.includes(c));
    const does = [colour ? (it ? "fa i colori" : "makes colours") : it ? "solo intensità" : "brightness only", l.onOff && (it ? "solo accesa o spenta" : "only on or off"), l.channels.includes("pan") && (it ? "si muove (pan e tilt)" : "moves (pan and tilt)")].filter(Boolean).join(", ");
    const where = l.x === undefined ? "" : `, ${it ? "sul palco" : "on stage"} x=${l.x.toFixed(2)} y=${(l.y ?? 0.5).toFixed(2)}`;
    const dmx = l.address === null ? (it ? "senza indirizzo DMX" : "no DMX address") : `dmx(${l.address}-${l.address + l.channels.length - 1})`;
    return `- light(${l.number})${l.name ? ` "${l.name}"` : ""}: ${does}; ${dmx}: ${l.channels.join(", ")}${where}`;
  });
  const names = new Map(lights.map((l) => [l.id, l.number]));
  const groups = rig.groups.map((g) => `- group("${g.name}"): ${g.ids.flatMap((id) => names.get(id) ?? []).join(", ")}`);
  return [`# ${it ? "Le luci di questo spettacolo" : "The lights of this show"}`, lines.join("\n") || (it ? "Non c'è ancora nessuna luce." : "There are no lights yet."), ...(groups.length ? [`## ${it ? "Gruppi" : "Groups"}`, groups.join("\n")] : [])].join("\n\n") + "\n";
}

/** Everything to paste into an artificial intelligence; without a rig, for the website. */
export function forAI(lang: Lang, rig?: Rig): string {
  return [rulesForAI(lang), ...(rig ? [describeRig(rig, lang)] : []), manual(lang)].join("\n");
}


