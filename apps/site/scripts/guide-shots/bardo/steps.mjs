// The pictures of the guide of Bardo, chapter by chapter: `node scripts/guide-shots/shots.mjs bardo`.
// The script is *Antigone* (`show.mjs`), the files live in the page (`fake-native.ts`): the app is not changed.
import { fileURLToPath } from "node:url";
import { wait } from "../lib.mjs";
import { PLAIN, script } from "./show.mjs";

const native = fileURLToPath(new URL("./fake-native.ts", import.meta.url));
const DIALOG = "[role=dialog]";
const LISTS = script({ lists: true });

export default function steps({ app, group, save, crop }) {
  const open = (start = {}, window = {}) => app.open({ path: "/", native, start, width: 1280, height: 800, ...window });
  const button = (page, name, exact = true) => page.getByRole("button", { name, exact }).first();
  const line = (page, text) => page.locator(".ProseMirror > .b-speech, .ProseMirror > .b-dir", { hasText: text }).first();
  const scene = (page, text) => page.locator(".ProseMirror > .b-scene", { hasText: text }).first();
  const phase = async (page, name) => {
    await page.locator(".ts-titlebar, header").first().getByText(name, { exact: true }).click();
    await wait(page, 700);
  };
  const away = (page) => page.mouse.move(5, 5);
  /** The middle of a word of the page (and half its width), brought to the middle of the window. */
  const where = (page, word, center = true) =>
    page.evaluate(([w, c]) => {
      const walk = document.createTreeWalker(document.querySelector(".ProseMirror"), NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) {
        const at = n.data.indexOf(w);
        if (at < 0) continue;
        if (c) n.parentElement.scrollIntoView({ block: "center" });
        const range = document.createRange();
        range.setStart(n, at);
        range.setEnd(n, at + w.length);
        const r = range.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2, r.width / 2];
      }
    }, [word, center]);
  const select = async (page, word) => {
    await where(page, word);
    await wait(page);
    const [x, y] = await where(page, word);
    await page.mouse.dblclick(x, y);
    await wait(page);
  };
  const end = async (page, text) => {
    await line(page, text).click();
    await page.keyboard.press("End");
  };
  const answer = (page, name, text) =>
    page.evaluate(([n, t]) => {
      const w = window.__native;
      if (t) w.files.set(w.DIR + n, t);
      w.answers.push(w.DIR + n);
    }, [name, text]);
  const ribbon = (page, label) => page.locator(".bd-rgroup", { has: page.locator(".bd-rgroup__label", { hasText: new RegExp(`^${label}$`) }) }).first();

  // 1. The whole window.
  group(["finestra"], async () => {
    const p = await open({ file: LISTS }, { width: 1480, height: 860 });
    await p.locator(".bd-tree-item", { hasText: "Davanti alla reggia" }).click();
    await wait(p, 600);
    await away(p);
    await save("finestra", await p.screenshot(), 1880);
  });

  // 2. The first speeches.
  group(["battute-"], async () => {
    const p = await open();
    await p.locator(".b-auto--title").click();
    await wait(p);
    await p.locator("#m-title").fill("Antigone");
    await p.locator("#m-sub").fill("Tragedia");
    await p.locator("#m-auth").fill("Sofocle");
    await p.keyboard.press("Tab");
    await wait(p);
    await crop(p, "battute-titolo", [DIALOG], 0);
    await button(p, "Fatto").click();
    await p.locator(".ProseMirror > .b-dir").first().click();
    await p.keyboard.type("Antigone", { delay: 15 });
    await wait(p);
    await shotFocused(p, "battute-nome", [".b-scene", ".ProseMirror > .b-dir", ".bd-popup"]);
    await p.keyboard.press("Tab");
    await p.keyboard.type("Solleverai con me quel morto?", { delay: 5 });
    await p.keyboard.press("Enter");
    await p.keyboard.type("Ismene", { delay: 15 });
    await p.keyboard.press("Tab");
    await p.keyboard.type("Vuoi seppellirlo (piano), quando la città lo vieta?", { delay: 5 });
    await p.keyboard.press("Enter");
    await wait(p);
    await shotFocused(p, "battute-risposta", [".ProseMirror > .b-speech >> nth=0", ".ProseMirror > .b-speech >> nth=1", ".bd-popup"]);
    await p.keyboard.press("Tab");
    await p.keyboard.type("È mio fratello, ed è anche il tuo.", { delay: 5 });
    await p.keyboard.press("Enter");
    await p.keyboard.type("Prende l'anfora ed esce.", { delay: 5 });
    await wait(p);
    await away(p);
    await crop(p, "battute-didascalia", [".ProseMirror > .b-speech >> nth=0", ".ProseMirror > .b-speech >> nth=2", ".ProseMirror > .b-dir"], 14);
  });
  /** Like `crop`, but the cursor stays in the text: the suggestions close when it leaves. */
  async function shotFocused(page, name, parts, pad = 12) {
    const boxes = [];
    for (const part of parts) boxes.push(await (typeof part === "string" ? page.locator(part).first() : part).boundingBox());
    const x = Math.min(...boxes.map((b) => b.x)) - pad;
    const y = Math.min(...boxes.map((b) => b.y)) - pad;
    const width = Math.max(...boxes.map((b) => b.x + b.width)) + pad - x;
    const height = Math.max(...boxes.map((b) => b.y + b.height)) + pad - y;
    await save(name, await page.screenshot({ clip: { x, y, width, height } }));
  }

  // 3. From a script that already exists.
  group(["importa-"], async () => {
    const p = await open();
    await answer(p, "Antigone.docx.txt", PLAIN.replace("ISMENE: Vuoi seppellirlo", "\nVuoi seppellirlo"));
    await button(p, "File").click();
    await p.getByText("Importa da Word o testo…").click();
    await p.getByText("Scegli un file…").click();
    await wait(p);
    await p.evaluate(() => {
      // In the guide the file is a Word one.
      for (const el of document.querySelectorAll("[role=dialog] .bd-section-title")) el.lastChild.data = " Antigone.docx";
    });
    await crop(p, "importa-riepilogo", [DIALOG], 0);
    await p.getByText("Apri in Bardo").click();
    await wait(p, 700);
    const loose = p.locator(".ProseMirror > .b-par", { hasText: "Vuoi seppellirlo" }).first();
    await loose.click();
    await p.locator(".bd-ribbon").getByRole("button", { name: "Battuta", exact: true }).click();
    await wait(p);
    await shotFocused(p, "importa-chi-parla", [line(p, "Solleverai con me"), loose, ".bd-popup"], 8);
  });

  // 4. The copies.
  group(["copie-"], async () => {
    const p = await open({ file: LISTS }, { width: 1360, height: 850 });
    await phase(p, "Invia");
    await p.getByText("Copia per un attore", { exact: true }).click();
    await wait(p, 700);
    await away(p);
    await crop(p, "copie-attore", [".bd-send__col >> nth=0 >> section >> nth=1"], 8);
    await crop(p, "copie-anteprima", [".bd-send-preview > div"], 0);
    await crop(p, "copie-salva", [".bd-send__col--bar > section >> nth=0", ".bd-big-primary"], 8);
  });

  // 5. Saving.
  group(["salvare-"], async () => {
    const p = await open({ file: LISTS, settings: { recentFiles: ["C:\\Spettacoli\\Antigone\\Antigone - copione 1.0.bardo", "C:\\Spettacoli\\Elettra\\Elettra - copione 2.1.bardo"] } });
    await button(p, "File").click();
    await wait(p);
    await crop(p, "salvare-menu", [".bd-menu"], 0);
    const q = await open({ autosave: JSON.stringify({ savedAt: "", filePath: null, dirty: true, file: LISTS }), crashed: true }, { width: 1100 });
    // The message alone: the whole line is too wide to be read on a page.
    const banner = await q.locator(".ts-banner").boundingBox();
    await save("salvare-ripristinato", await q.screenshot({ clip: { ...banner, width: 430 } }));
  });

  // 6. Acts and scenes.
  group(["scene-"], async () => {
    const p = await open({ file: LISTS });
    await p.locator(".bd-tree-item", { hasText: "Il bando" }).click();
    await wait(p, 600);
    await away(p);
    await crop(p, "scene-struttura", [".bd-structure__head", ".bd-structure__list .bd-tree-item >> nth=10"], 4);
    await scene(p, "Il bando").locator(".b-scene-h").click();
    await wait(p);
    await crop(p, "scene-scheda", [DIALOG], 0);
  });

  // 7. Characters.
  group(["personaggi-"], async () => {
    const p = await open({ file: LISTS }, { height: 900 });
    await p.locator(".b-auto--characters").click();
    await wait(p);
    await p.locator(".bd-row__name", { hasText: "Creonte" }).click();
    await wait(p);
    await crop(p, "personaggi-scheda", [DIALOG], 0);
    await p.keyboard.press("Escape");
    await wait(p);
    await p.locator(".b-auto--cast").click();
    await wait(p);
    await crop(p, "personaggi-cast", [DIALOG], 0);
  });

  // 8. Marked words.
  group(["segnare-"], async () => {
    const p = await open({ file: script({ change: (t) => t.replaceAll("{c:velo}", "velo") }) });
    await crop(p, "segnare-categorie", [ribbon(p, "Categorie")], 2);
    // By dragging, as the guide says.
    await where(p, "velo");
    await wait(p);
    const [x, y, half] = await where(p, "velo");
    await p.mouse.move(x - half + 1, y);
    await p.mouse.down();
    await p.mouse.move(x + half, y, { steps: 6 });
    await p.mouse.up();
    await button(p, "Costume").click();
    await wait(p);
    await away(p);
    await crop(p, "segnare-tutte", [".ts-toast"], 0);
    await end(p, "Solleverai con me");
    await p.keyboard.press("Enter");
    await p.keyboard.type("Le mostra di nascosto la vecchia anf", { delay: 15 });
    await wait(p);
    await shotFocused(p, "segnare-suggerimento", [line(p, "Solleverai con me"), line(p, "Le mostra"), ".bd-popup"]);
  });

  // 9. Lists.
  group(["elenchi-"], async () => {
    const p = await open({ file: LISTS });
    await p.locator(".bd-tree-item", { hasText: "Indice degli oggetti" }).click();
    await p.locator(".b-auto--list", { hasText: "pag." }).first().waitFor();
    await wait(p, 700);
    await p.evaluate(() => document.querySelector(".ProseMirror-selectednode")?.classList.remove("ProseMirror-selectednode"));
    await away(p);
    await crop(p, "elenchi-indice", [".ProseMirror > .b-auto--list >> nth=0 >> .b-auto-body"], 4);
    await end(p, "Buio.");
    await button(p, "Tabella").click();
    await wait(p);
    await p.evaluate(() => document.activeElement?.blur());
    await crop(p, "elenchi-presenze", [DIALOG], 0);
  });

  // 10. The look.
  group(["aspetto-"], async () => {
    const p = await open({ file: LISTS });
    const page = async (name) => {
      await phase(p, "Componi");
      await p.locator(".bd-tree-item", { hasText: "Davanti alla reggia" }).click();
      await wait(p, 600);
      await away(p);
      await crop(p, name, [line(p, "Ismene, sorella mia"), line(p, "A me nessuna notizia"), line(p, "Lo sapevo. Per")], 4);
    };
    await page("aspetto-sinistra");
    await phase(p, "Formatta");
    await p.locator(".bd-model-btn").click();
    await wait(p);
    await p.evaluate(() => document.activeElement?.blur());
    await crop(p, "aspetto-modelli", [DIALOG], 0);
    await button(p, "Fatto").click();
    await wait(p);
    await away(p);
    await crop(p, "aspetto-stile", [".bd-inspector", ".bd-format__main .bd-format-tabs", ".bd-format__grid > *"], 0);
    await button(p, "Sopra").click();
    await wait(p);
    await page("aspetto-sopra");
  });

  // 11. The page.
  group(["pagina-"], async () => {
    const p = await open({ file: LISTS });
    await p.locator(".ProseMirror > .b-auto--characters").hover();
    await wait(p);
    await shotFocused(p, "pagina-testo", [".ProseMirror > .b-auto--characters"], 13);
    await ribbon(p, "Eccezioni").getByRole("button").click();
    await select(p, "Solleverai");
    await away(p);
    await crop(p, "pagina-manuale", [".bd-ribbon--manual .bd-rgroup >> nth=1", ".bd-ribbon--manual .bd-rgroup >> nth=3"], 2);
    await phase(p, "Formatta");
    await button(p, "Fronte-retro").click();
    await p.getByRole("tab", { name: "Pagina e margini" }).click();
    await wait(p);
    await away(p);
    await crop(p, "pagina-margini", [".bd-format__grid > *"], 6);
    await p.getByRole("tab", { name: "Intestazione e piè di pagina" }).click();
    await wait(p);
    await crop(p, "pagina-intestazione", [".bd-format__grid > *"], 6);
  });

  // 12. Reading again.
  group(["correggere-"], async () => {
    const p = await open({ file: script({ change: (t) => t.replace("seppellirlo, quando", "seppelirlo, quando") }), spell: { seppelirlo: ["seppellirlo", "seppellirla"] } });
    await wait(p, 1200);
    await select(p, "seppelirlo");
    // Near the top, so that the menu opens under the word and does not hide it.
    await p.mouse.move(640, 450);
    await p.mouse.wheel(0, 200);
    await wait(p, 600);
    const at = (await where(p, "seppelirlo", false)).slice(0, 2);
    await p.mouse.click(...at);
    await p.mouse.click(...at, { button: "right" });
    await wait(p, 600);
    const menu = await p.locator(".bd-menu").boundingBox();
    const row = await line(p, "seppelirlo").boundingBox();
    const left = Math.min(row.x, menu.x) - 10;
    const top = Math.min(row.y, menu.y) - 10;
    await save("correggere-ortografia", await p.screenshot({ clip: { x: left, y: top, width: menu.x + menu.width + 20 - left, height: menu.y + 230 - top } }));
    await p.keyboard.press("Escape");
    await select(p, "tempesta");
    await button(p, "Nota").click();
    await wait(p);
    await p.locator(`${DIALOG} textarea`).fill("Tuono prima o dopo la battuta?");
    await p.locator("#n-auth").fill("Regia");
    await button(p, "Fatto").click();
    await wait(p);
    await p.keyboard.press("ArrowRight");
    await away(p);
    await crop(p, "correggere-nota", [line(p, "Squilli"), line(p, "grande tempesta"), ".bd-note-card"], 12);
    await button(p, "Sostituisci").click();
    await p.locator(".bd-findbar input").first().fill("città");
    await p.locator(".bd-findbar input").nth(1).fill("polis");
    await wait(p);
    await crop(p, "correggere-trova", [".bd-findbar"], 6);
  });

  // 13. Versions.
  group(["versioni-"], async () => {
    const p = await open({ file: script({ version: "0.1", versionLabel: "prima stesura" }) });
    const versions = () => p.locator(".bd-ribbon").getByRole("button", { name: /^Versione/ }).first();
    const label = (text) => p.locator("#v-label").fill(text);
    await versions().click();
    await wait(p);
    await p.getByRole("button", { name: /^Conserva questa versione/ }).click();
    await wait(p);
    await label("dopo la revisione");
    await p.getByRole("button", { name: /^Nuova versione maggiore/ }).click();
    await wait(p);
    await label("per gli attori");
    await p.locator("#v-num").focus();
    await p.evaluate(() => document.querySelectorAll("[class*=toast]").forEach((e) => (e.style.visibility = "hidden")));
    await wait(p);
    await crop(p, "versioni-finestra", [DIALOG], 0);
    await button(p, "Fatto").click();
    await p.locator(".bd-tree-item", { hasText: "Il bando" }).click();
    await phase(p, "Invia");
    await answer(p, "Antigone.pdf");
    await button(p, "Salva PDF").click();
    await wait(p, 1000);
    await phase(p, "Componi");
    await end(p, "Non sa piegarsi");
    await p.keyboard.type(" Mai.", { delay: 15 });
    await phase(p, "Invia");
    await p.getByText(/Solo le pagine cambiate/).click();
    await wait(p);
    await away(p);
    await crop(p, "versioni-cambiate", [p.locator("label, .bd-check", { hasText: "Solo le pagine cambiate" }).first(), p.locator(".bd-help", { hasText: "Confronto con la copia" })], 8);
  });
}
