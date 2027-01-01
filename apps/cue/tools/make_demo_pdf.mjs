// Generates the demo script of the browser preview (`/?demo`): a few A4 pages of Sophocles'
// "Antigone" (public domain), in an Italian translation written for this demo. Serif text, act and scene headings,
// character names in capitals on their own line (as the design images), stage directions in italics,
// a page number at the bottom. It also carries two existing PDF annotations (a highlight with a comment and
// a sticky note) so the preview shows that they are visible read-only.
//
// Run with:  pnpm --filter cue demo-pdf                  → public/demo/antigone.pdf
//            node tools/make_demo_pdf.mjs --edition 2 out.pdf  → a revised edition (lines added, changed,
//            removed, text moved to other pages) to try "Sostituisci copione".
//            node tools/make_demo_pdf.mjs --bardo out.bardo    → the same script as a Bardo file
//            (public/demo/antigone.bardo, for `/?demo&bardo`).
// It prints where some lines are (page, height), used by the demo notes in src/model/demo.ts.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, PDFHexString, PDFName, StandardFonts, rgb } from "pdf-lib";

const args = process.argv.slice(2);
const edition = args.includes("--edition") ? Number(args[args.indexOf("--edition") + 1]) : 1;
const outArg = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--edition" && args[i - 1] !== "--bardo");
const bardoOut = args.includes("--bardo") ? args[args.indexOf("--bardo") + 1] : null;
const OUT = outArg ?? join(dirname(fileURLToPath(import.meta.url)), "..", "public", "demo", "antigone.pdf");

// [kind, text]: H = act heading, S = scene heading, D = stage direction (italic), C = character, L = line.
const SCRIPT = [
  ["H", "ATTO PRIMO"],
  ["S", "SCENA PRIMA"],
  ["D", "Tebe, davanti alla reggia. È l'alba. Antigone conduce fuori la sorella Ismene."],
  ["C", "ANTIGONE"],
  ["L", "Ismene, sorella mia, sangue del mio sangue, sai tu di un solo dolore, fra quelli che ci vengono da Edipo, che il cielo non ci abbia ancora mandato?"],
  ["C", "ISMENE"],
  ["L", "A me, Antigone, nessuna notizia è giunta, né lieta né triste, da quando in un sol giorno perdemmo i due fratelli, l'uno per mano dell'altro."],
  ["C", "ANTIGONE"],
  ["L", "Lo sapevo bene. Per questo ti ho chiamata fuori dalle porte, perché mi ascoltassi da sola."],
  ["C", "ISMENE"],
  ["L", "Che cosa c'è? Si vede che un pensiero oscuro ti agita."],
  ["C", "ANTIGONE"],
  ["L", "Creonte ha dato sepoltura a uno solo dei nostri fratelli e l'ha negata all'altro. Eteocle riposa sotto terra, onorato fra i morti."],
  ["L", "Ma il corpo di Polinice, ha fatto proclamare, nessuno lo chiuda in una tomba e nessuno lo pianga: resti senza lacrime, dolce preda per gli uccelli."],
  ["L", "E chi disobbedisce morirà lapidato davanti alla città. Ora tocca a te mostrare se sei nata nobile."],
  ["C", "ISMENE"],
  ["L", "Ma se le cose stanno così, infelice, che cosa posso fare io, sciogliendo o stringendo il nodo?"],
  ["C", "ANTIGONE"],
  ["L", "Guarda se vuoi soffrire e operare con me."],
  ["C", "ISMENE"],
  ["L", "Per quale impresa? Dove vai col pensiero?"],
  ["C", "ANTIGONE"],
  ["L", "Se insieme alla mia mano solleverai quel morto."],
  ["C", "ISMENE"],
  ["L", "Pensi davvero di seppellirlo, quando è vietato a tutta la città?"],
  ["C", "ANTIGONE"],
  ["L", "È mio fratello, ed è anche il tuo, se pure non lo vuoi. Nessuno potrà dire che l'ho tradito."],
  ["C", "ISMENE"],
  ["L", "Sciagurata! Contro il divieto di Creonte?"],
  ["C", "ANTIGONE"],
  ["L", "Egli non ha il diritto di separarmi dai miei."],
  ["C", "ISMENE"],
  ["L", "Pensa, sorella, a come morì nostro padre, odiato e infame; e poi la madre e sposa, che con un laccio si tolse la vita; e infine i due fratelli, uccisi in un giorno."],
  ["L", "Ora che restiamo noi due sole, guarda quale fine peggiore di ogni altra faremo, se contro la legge violiamo il decreto del re."],
  ["L", "Siamo nate donne, non fatte per combattere contro gli uomini. Chi comanda è più forte di noi: bisogna obbedire a questo, e a cose anche più dure."],
  ["C", "ANTIGONE"],
  ["L", "Non te lo chiederò più, e se anche un giorno tu volessi aiutarmi, non ti vorrei. Sii pure come ti pare: io lo seppellirò."],
  ["L", "Bello per me morire facendo questo. Giacerò cara accanto a lui che mi è caro, dopo aver commesso un santo delitto."],
  ["C", "ISMENE"],
  ["L", "Io non li disprezzo, gli dèi. Ma non ho la forza di agire contro la città."],
  ["C", "ANTIGONE"],
  ["L", "Tieniti questi pretesti. Io vado ad alzare un tumulo al fratello amatissimo."],
  ["C", "ISMENE"],
  ["L", "Quanto temo per te, infelice!"],
  ["C", "ANTIGONE"],
  ["L", "Non tremare per me. Raddrizza il tuo destino."],
  ["C", "ISMENE"],
  ["L", "Almeno non rivelare a nessuno il tuo proposito: tienilo nascosto, e io farò lo stesso."],
  ["C", "ANTIGONE"],
  ["L", "No, grida pure! Mi sarai più odiosa se taci."],
  ["C", "ISMENE"],
  ["L", "Hai il cuore caldo per cose che gelano."],
  ["C", "ANTIGONE"],
  ["L", "So di piacere a chi più devo piacere."],
  ["C", "ISMENE"],
  ["L", "Va', se vuoi. Sappi che parti senza senno, ma cara davvero a chi ti ama."],
  ["D", "Antigone si allontana verso la campagna. Ismene rientra nella reggia."],
  ["S", "SCENA SECONDA"],
  ["D", "Entra il coro dei vecchi di Tebe. Il sole sorge dietro le mura."],
  ["C", "CORO"],
  ["L", "Raggio di sole, la luce più bella che mai sia apparsa a Tebe dalle sette porte, ti sei mostrato alla fine, occhio del giorno dorato."],
  ["L", "Hai messo in fuga a briglia sciolta l'uomo dallo scudo bianco, venuto da Argo armato di tutto punto."],
  ["L", "Lo aveva condotto contro la nostra terra Polinice, per una contesa ambigua. Come un'aquila che stride acuta volò sul paese, coperto da un'ala di neve."],
  ["L", "Si fermò sopra le case, spalancando intorno alle sette porte le lance assetate di sangue; ma se ne andò prima di saziarsene."],
  ["L", "Zeus odia i vanti della lingua superba. Con il fulmine abbatté colui che già sulle mura si preparava a gridare vittoria."],
  ["L", "Sette capitani davanti a sette porte, pari contro pari, lasciarono le armi di bronzo a Zeus che volge la battaglia."],
  ["L", "Ora che la Vittoria dal grande nome è giunta sorridente a Tebe, dimentichiamo la guerra e andiamo in tutti i templi con danze che durino la notte."],
  ["C", "CORIFEO"],
  ["L", "Ma ecco il re del paese, Creonte figlio di Meneceo. Quale disegno agita nella mente, se ha convocato con un pubblico bando questa assemblea di vecchi?"],
  ["S", "SCENA TERZA"],
  ["D", "Creonte esce dalla reggia con le guardie."],
  ["C", "CREONTE"],
  ["L", "Cittadini, gli dèi hanno di nuovo raddrizzato le sorti della città, dopo averle scosse con una grande tempesta."],
  ["L", "Vi ho fatti chiamare, voi soli fra tutti, perché so che avete sempre onorato il trono di Laio, e poi di Edipo, e dei suoi figli."],
  ["L", "Non si può conoscere l'animo, il pensiero e il giudizio di un uomo, prima di averlo visto alla prova del comando e delle leggi."],
  ["L", "Chi guida una città e non si attiene alle decisioni migliori, ma tiene la bocca chiusa per qualche paura, mi pare il peggiore degli uomini."],
  ["L", "E chi stima un amico più della propria patria, per me non conta nulla. Con queste leggi io farò grande la città."],
  ["L", "Eteocle, che cadde combattendo per Tebe, sia sepolto con tutti gli onori che si rendono ai morti più valorosi."],
  ["L", "Ma suo fratello Polinice, che tornò dall'esilio per bruciare col fuoco la terra dei padri e i templi degli dèi, resti insepolto."],
  ["L", "Questo è il mio pensiero. Mai da me i malvagi avranno più onore dei giusti."],
  ["C", "CORIFEO"],
  ["L", "Così ti piace fare, Creonte, con chi è nemico e con chi è amico della città. Tu puoi dare ogni legge, per i morti e per noi che viviamo."],
  ["C", "CREONTE"],
  ["L", "Siate dunque i custodi di ciò che è stato detto."],
  ["C", "CORIFEO"],
  ["L", "Affida a uno più giovane questo peso."],
  ["C", "CREONTE"],
  ["L", "Le guardie al cadavere ci sono già. Vi chiedo di non essere indulgenti con chi disobbedisce."],
  ["C", "CORIFEO"],
  ["L", "Nessuno è così folle da desiderare la morte."],
  ["C", "CREONTE"],
  ["L", "Quella sarebbe la paga. Ma spesso la speranza di un guadagno ha rovinato gli uomini."],
  ["S", "SCENA QUARTA"],
  ["D", "Entra una guardia, esitando."],
  ["C", "GUARDIA"],
  ["L", "Signore, non dirò che arrivo senza fiato per la fretta. Molte volte mi sono fermato a pensare, girandomi per tornare indietro."],
  ["C", "CREONTE"],
  ["L", "Che cos'è che ti toglie il coraggio?"],
  ["C", "GUARDIA"],
  ["L", "Prima voglio dirti di me: il fatto non l'ho commesso io, e non ho visto chi sia stato."],
  ["C", "CREONTE"],
  ["L", "Prendi bene la mira e ti ripari da ogni parte. Si vede che porti una notizia strana."],
  ["C", "GUARDIA"],
  ["L", "Le cose terribili fanno esitare. Qualcuno ha appena sepolto il morto: ha sparso sul corpo polvere asciutta, ha compiuto i riti, e se n'è andato."],
  ["C", "CREONTE"],
  ["L", "Che dici? Quale uomo ha osato tanto?"],
  ["C", "GUARDIA"],
  ["L", "Non lo so. Non c'era segno di zappa né di vanga; la terra era dura e secca, senza solchi di ruote: chi l'ha fatto non ha lasciato traccia."],
  ["L", "Quando la prima sentinella del mattino ce lo mostrò, restammo tutti sbigottiti. Ci accusavamo l'un l'altro, e alla fine abbiamo tirato a sorte: è toccato a me."],
  ["C", "CORIFEO"],
  ["L", "Signore, da un pezzo mi domando se in questo fatto non ci sia la mano degli dèi."],
  ["C", "CREONTE"],
  ["L", "Taci, prima di riempirmi d'ira. Vuoi che gli dèi abbiano cura di un uomo venuto a bruciare i loro templi?"],
  ["L", "Troverete chi ha fatto quella sepoltura e me lo porterete davanti agli occhi, oppure la sola morte non vi basterà."],
  ["D", "Creonte rientra nella reggia."],
  ["C", "GUARDIA"],
  ["L", "Che lo trovino, magari! Ma che lo prendano o no, non mi vedrai tornare qui tanto presto."],
  ["D", "(parte)"],
  ["S", "SCENA QUINTA"],
  ["D", "La guardia ritorna conducendo Antigone."],
  ["C", "GUARDIA"],
  ["L", "Eccola, è lei che ha fatto tutto. L'abbiamo sorpresa mentre seppelliva. Dov'è Creonte?"],
  ["C", "CORIFEO"],
  ["L", "Esce di nuovo dalla casa, al momento giusto."],
  ["C", "CREONTE"],
  ["L", "Tu, che chini il capo a terra, confessi o neghi di averlo fatto?"],
  ["C", "ANTIGONE"],
  ["L", "Confesso di averlo fatto, e non lo nego."],
  ["C", "CREONTE"],
  ["L", "Sapevi che un bando lo vietava?"],
  ["C", "ANTIGONE"],
  ["L", "Lo sapevo. Era chiaro a tutti."],
  ["C", "CREONTE"],
  ["L", "E hai osato trasgredire questa legge?"],
  ["C", "ANTIGONE"],
  ["L", "Non fu Zeus a proclamarmi quel divieto. E non credevo che i tuoi bandi avessero tanta forza da superare le leggi non scritte degli dèi."],
  ["L", "Esse non sono di oggi né di ieri: vivono da sempre, e nessuno sa da quando apparvero."],
  ["C", "CREONTE"],
  ["L", "Sappi che gli animi troppo duri cadono più degli altri."],
  ["C", "ANTIGONE"],
  ["L", "Non sono nata per condividere l'odio, ma l'amore."],
];

/** The revised edition: a direction added at the top (all moves down), a line changed, one removed, a long one added. */
function revise(script) {
  const out = [];
  for (const [k, t] of script) {
    if (k === "S" && t === "SCENA PRIMA") {
      out.push([k, t], ["D", "Notte che finisce. Si sentono trombe lontane. Ismene aspetta sulla soglia, guardando verso il campo di battaglia."]);
      continue;
    }
    if (t === "Lo sapevo. Era chiaro a tutti.") {
      out.push([k, "Lo sapevo bene. Era chiaro a tutti."]);
      continue;
    }
    if (t === "Che cos'è che ti toglie il coraggio?") {
      out.pop(); // the CREONTE before it goes too
      continue;
    }
    out.push([k, t]);
    if (t === "SCENA TERZA")
      out.push(
        ["D", "Creonte si siede sul trono; il Corifeo resta in piedi accanto alla porta, appoggiato al bastone. Pausa lunga. Si sentono voci dalla città, poi silenzio. Creonte si volta di scatto verso il coro."],
        ["D", "Luce che cambia lentamente: dal mattino al mezzogiorno."],
      );
  }
  return out;
}

/** The script as Bardo writes it: speeches with their character, directions between parentheses inside them. */
function toBardo(script) {
  const people = [
    ["antigone", "Antigone", "ANTIGONE", "figlia di Edipo"],
    ["ismene", "Ismene", "ISMENE", "sua sorella"],
    ["coro", "Coro", "CORO", "vecchi di Tebe"],
    ["corifeo", "Corifeo", "CORIFEO", ""],
    ["creonte", "Creonte", "CREONTE", "re di Tebe"],
    ["guardia", "Guardia", "GUARDIA", ""],
  ];
  const typo = (t) => t.replace(/'/g, "’");
  const content = [
    { type: "auto", attrs: { id: "auto-title", kind: "title", config: {} } },
    { type: "auto", attrs: { id: "auto-characters", kind: "characters", config: { show: "short", order: "manual", title: "Personaggi" } } },
  ];
  let who = null;
  let speech = null;
  script.forEach(([k, t], i) => {
    if (k === "H") content.push({ type: "act", attrs: { id: "act-1", title: "", desc: "" } });
    else if (k === "S") content.push({ type: "scene", attrs: { id: `scene-${i}`, title: "", place: "", desc: "" } });
    else if (k === "C") who = people.find((p) => p[2] === t) ?? null;
    if (k === "C" || k === "S" || k === "H") return void (speech = null);
    const inline = k === "D" && t.startsWith("(") && speech;
    if (inline) speech.content.push({ type: "text", text: " " }, { type: "text", text: typo(t), marks: [{ type: "inline_dir" }] });
    else if (k === "D") content.push({ type: "direction", attrs: { id: `dir-${i}` }, content: [{ type: "text", text: typo(t) }] });
    else if (speech) speech.content.push({ type: "text", text: ` ${typo(t)}` });
    else content.push((speech = { type: "speech", attrs: { id: `sp-${i}`, speaker: who?.[0] ?? "", name: who ? who[2][0] + who[2].slice(1).toLowerCase() : "?" }, content: [{ type: "text", text: typo(t) }] }));
  });
  // Lights and sounds marked in the directions, as with Bardo's categories: Cue proposes their GOs.
  const items = [];
  const mark = (starts, before, words, cat, name, after) => {
    const d = content.find((n) => n.type === "direction" && n.content[0].text.startsWith(starts));
    if (!items.some((i) => i.name === name)) items.push({ id: `item-${items.length + 1}`, cat, name, description: "" });
    const item = items.find((i) => i.name === name).id;
    d.content.push({ type: "text", text: ` ${before}` }, { type: "text", text: words, marks: [{ type: "cat", attrs: { cat, item } }] }, { type: "text", text: after });
  };
  mark("Entra il coro", "Sale la ", "luce dell’alba", "luce", "Alba", ".");
  mark("Creonte esce", "Lontano, un ", "tuono", "suono", "Tuono", ".");
  mark("La guardia ritorna", "La scena si fa ", "più calda", "luce", "Luce calda", ".");
  const data = {
    items,
    lang: "it",
    meta: { title: "Antigone", subtitle: "Atto primo (estratto)", basedOn: "", authors: "Sofocle", translation: "Traduzione d’esempio di Cue" },
    characters: people.map(([id, name, cue, short]) => ({ id, name, short, long: "", actor: "", cue: cue[0] + cue.slice(1).toLowerCase() })),
    version: "1.0",
    versionLabel: "copione di scena",
  };
  return JSON.stringify({ format: "bardo", formatVersion: 1, app: "Bardo", savedAt: "2026-11-20T00:00:00.000Z", data, content, versions: [] }, null, 1);
}

if (bardoOut) {
  writeFileSync(bardoOut, toBardo(SCRIPT));
  process.exit(0);
}

const PAGE = { w: 595.28, h: 841.89 };
const M = { left: 78, right: 78, top: 80, bottom: 80 };

const doc = await PDFDocument.create();
doc.setTitle("Antigone — Atto primo (estratto)");
doc.setAuthor("Sofocle");
doc.setSubject("Copione dimostrativo di Cue (pubblico dominio)");
doc.setCreator("Theatre Suite · Cue demo");
doc.setProducer("pdf-lib");
// Fixed dates: the same script every time it is generated.
doc.setCreationDate(new Date(Date.UTC(2026, 10, 20)));
doc.setModificationDate(new Date(Date.UTC(2026, 10, 20)));
const roman = await doc.embedFont(StandardFonts.TimesRoman);
const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);

function wrap(text, font, size, width) {
  const out = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

const pages = [];
let page = null;
let y = 0;
const placed = []; // { page, top, bottom, text, x, w }
function newPage() {
  page = doc.addPage([PAGE.w, PAGE.h]);
  pages.push(page);
  y = PAGE.h - M.top;
}
function need(h) {
  if (!page || y - h < M.bottom) newPage();
}
function draw(text, { font = roman, size = 12, x = M.left, centre = false } = {}) {
  const w = font.widthOfTextAtSize(text, size);
  const dx = centre ? (PAGE.w - w) / 2 : x;
  page.drawText(text, { x: dx, y: y - size, size, font, color: rgb(0.08, 0.08, 0.09) });
  placed.push({ page: pages.length, top: y, bottom: y - size * 1.2, text, x: dx, w, size });
  y -= size * 1.32;
}

newPage();
const body = PAGE.w - M.left - M.right;
const script = edition === 2 ? revise(SCRIPT) : SCRIPT;
for (let i = 0; i < script.length; i++) {
  const [kind, text] = script[i];
  if (kind === "H") {
    if (i > 0) newPage();
    y -= 30;
    draw(text, { font: bold, size: 16, centre: true });
    y -= 14;
  } else if (kind === "S") {
    need(70);
    y -= 14;
    draw(text, { font: bold, size: 13, centre: true });
    y -= 4;
  } else if (kind === "D") {
    const lines = wrap(text, italic, 11.5, body - 40);
    need(lines.length * 15 + 4);
    for (const l of lines) draw(l, { font: italic, size: 11.5, x: M.left + 40 });
    y -= 4;
  } else if (kind === "C") {
    // A character name never stays alone at the bottom of a page.
    need(12 * 1.32 * 3 + 6);
    y -= 3;
    draw(text, { font: bold, size: 11.5 });
  } else {
    const lines = wrap(text, roman, 12, body - 24);
    need(lines.length * 15.9);
    for (const l of lines) draw(l, { x: M.left + 24 });
  }
}
pages.forEach((p, i) => {
  const label = `— ${i + 1} —`;
  p.drawText(label, { x: (PAGE.w - roman.widthOfTextAtSize(label, 10)) / 2, y: 44, size: 10, font: roman, color: rgb(0.4, 0.4, 0.42) });
});

// Existing annotations (made by someone before Cue): a highlight with a comment, a sticky note.
function annotate(p, dict) {
  const ref = doc.context.register(doc.context.obj(dict));
  const pageObj = pages[p - 1];
  pageObj.node.addAnnot(ref);
}
const hl = placed.find((l) => l.text.startsWith("Ismene, sorella mia"));
if (hl) {
  const [x1, x2, y1, y2] = [hl.x - 1, hl.x + hl.w + 1, hl.bottom + 1, hl.top + 1];
  annotate(hl.page, {
    Type: "Annot",
    Subtype: "Highlight",
    Rect: [x1, y1, x2, y2],
    QuadPoints: [x1, y2, x2, y2, x1, y1, x2, y1],
    C: [1, 0.86, 0.25],
    CA: 0.55,
    F: 4,
    T: PDFHexString.fromText("Regia"),
    Contents: PDFHexString.fromText("Qui Antigone si avvicina: luce un po' più calda."),
  });
}
const note = placed.find((l) => l.text === "SCENA SECONDA");
if (note) {
  annotate(note.page, {
    Type: "Annot",
    Subtype: "Text",
    Rect: [PAGE.w - M.right + 8, note.bottom, PAGE.w - M.right + 26, note.bottom + 18],
    Name: PDFName.of("Comment"),
    C: [1, 0.86, 0.25],
    F: 4,
    T: PDFHexString.fromText("Regia"),
    Contents: PDFHexString.fromText("Il coro entra da destra, con i bastoni."),
  });
}

mkdirSync(dirname(OUT), { recursive: true });
const bytes = await doc.save({ useObjectStreams: false });
writeFileSync(OUT, bytes);
console.log(`${OUT}: ${pages.length} pages, ${bytes.length} bytes (edition ${edition})`);
// Where some lines are, as fractions of the page (the centre of the line), for the demo notes.
for (const want of ["Che cosa c'è? Si vede che un pensiero oscuro ti agita.", "SCENA SECONDA", "Siate dunque i custodi di ciò che è stato detto.", "Che cos'è che ti toglie il coraggio?", "SCENA QUINTA"]) {
  const l = placed.find((p) => p.text === want);
  if (l) console.log(JSON.stringify({ quote: want, page: l.page, y: +(1 - (l.top - l.size * 0.5) / PAGE.h).toFixed(4) }));
}
