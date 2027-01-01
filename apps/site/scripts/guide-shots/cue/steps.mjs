// The pictures of the guide of Cue, chapter by chapter: `node scripts/guide-shots/shots.mjs cue`.
// The show is the *Antigone* of the demo; outputs, cables and the second computer are simulated, and the app is not changed.
// While the demo of `main` is still another play, `node scripts/guide-shots/cue/retake.mjs` takes them from its branch.
import { wait } from "../lib.mjs";

const SMALL = { width: 1280, height: 720 };

/** Runs in the page, with the modules of the app: `run(page, { doc: "store/doc" }, (m, arg) => …, arg)`. */
const run = (page, modules, fn, arg) =>
  page.evaluate(
    async ([list, body, value]) => {
      const m = {};
      for (const [name, path] of Object.entries(list)) m[name] = await import(/* @vite-ignore */ `/src/${path}.ts`);
      return new Function("m", "arg", `return (${body})(m, arg)`)(m, value);
    },
    [modules, fn.toString(), arg],
  );
const mode = async (page, name) => {
  await page.getByRole("radio", { name }).or(page.getByRole("tab", { name })).or(page.getByRole("button", { name, exact: true })).first().click();
  await wait(page, 700);
  await page.mouse.move(5, 5);
};
/** The evening from a given point: what was given, and what is in standby. */
const at = (page, last, standby, history) => run(page, { run: "show/run", doc: "store/doc" }, (m, a) => m.run.resetRun(m.doc.useDoc.getState().show.gos, a), { lastGoId: last, standbyId: standby, history: history ?? (last ? [last] : []) });
const quiet = (page) => run(page, { ui: "store/ui" }, (m) => m.ui.useUi.getState().clearToast());
const settings = async (page, tab) => {
  await run(page, { ui: "store/ui" }, (m, t) => m.ui.useUi.getState().openSettings(t), tab);
  await wait(page, 500);
};
const go = (page, id) => page.locator(`button[data-go=${id}]`).first();
const DIALOG = "[role=dialog]";

export default function steps({ app, group, save, crop }) {
  const open = (extra = "", window = SMALL) => app.open({ path: `/?demo${extra}`, ready: ".cue-gob", ...window });
  const part = async (page, name, x, y, width, height) => save(name, await page.screenshot({ clip: { x, y, width, height } }));
  /** The script with its GOs and their columns, without the panels at the sides. */
  const stage = async (page, name, { top = 0, height } = {}) => {
    const b = await page.locator(".cue-stage__work").boundingBox();
    await part(page, name, b.x, b.y + top, b.width, Math.min(height ?? b.height, b.height - top));
  };

  /** The settings without their menu, down to `height`. */
  const pane = async (page, name, height) => {
    const b = await page.locator(".ts-setpane").boundingBox();
    await part(page, name, b.x - 16, b.y - 8, b.width + 30, Math.min(height, b.height + 8));
  };

  // 1. The whole window in Show.
  group(["finestra", "modalita"], async () => {
    const p = await open("", { width: 1366, height: 768 });
    await mode(p, "Show");
    await p.keyboard.press("Space");
    await wait(p, 900);
    await save("finestra", await p.screenshot(), 1900);
    const a = await p.getByText("Prepara", { exact: true }).first().boundingBox();
    const z = await p.getByText("Show", { exact: true }).first().boundingBox();
    await part(p, "modalita", a.x - 46, 2, z.x + z.width - a.x + 66, 40);
  });

  // 2. The first GO.
  group(["primo-nuovo"], async () => {
    const p = await app.open({ path: "/?demo&start", ready: ".cue-startcard", ...SMALL });
    await p.locator(".cue-startcard input").fill("Antigone");
    await crop(p, "primo-nuovo", [p.locator(".cue-startcard").first()], 8);
    await p.getByText("Crea lo spettacolo").click();
    await wait(p, 600);
    await crop(p, "primo-copione", [".cue-script-empty__card"], 10);
  });
  group(["primo-"], async () => {
    const p = await open();
    await run(p, { doc: "store/doc" }, (m) => m.doc.useDoc.getState().change((s) => ({ ...s, gos: [], notes: [], speedZones: [] })));
    await wait(p, 500);
    await p.getByText("File collegati").click();
    await wait(p);
    await crop(p, "primo-file", [".cue-src"], 8);
    const from = await p.getByText("Alba", { exact: true }).first().boundingBox();
    const page1 = await p.locator(".cue-stage__script").boundingBox();
    await p.mouse.move(from.x + 12, from.y + 8);
    await p.mouse.down();
    await p.mouse.move(from.x + 60, from.y + 10, { steps: 4 });
    await p.mouse.move(page1.x + 60, page1.y + 112, { steps: 12 });
    await p.mouse.up();
    await wait(p, 700);
    await p.mouse.move(5, 5);
    const b = await p.locator(".cue-stage").boundingBox();
    await part(p, "primo-trascinata", b.x, b.y, b.width, 330);
    await mode(p, "Show");
    await at(p, null, await run(p, { doc: "store/doc" }, (m) => m.doc.useDoc.getState().show.gos[0].id));
    await wait(p, 600);
    await stage(p, "primo-standby", { height: 260 });
    await p.keyboard.press("Space");
    await wait(p, 900);
    await stage(p, "primo-dato", { height: 260 });
  });

  // 3. GOs on the script.
  group(["go-"], async () => {
    const p = await open();
    await go(p, "go02").click();
    await wait(p);
    await crop(p, "go-pannello", [".cue-gop"], 0);
    await go(p, "go06").scrollIntoViewIfNeeded().catch(() => {});
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().selectGo("go06"));
    await wait(p);
    await crop(p, "go-ferma", [".cue-gop__actions", p.locator(".cue-gop").getByText("Ferma un suono…")], 8);
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().selectGo("go08"));
    await run(p, { view: "script/view" }, (m) => m.view.scriptLive.goPage?.(1));
    await mode(p, "Show");
    await at(p, "go07", "go08", ["go06", "go07"]);
    await run(p, { f: "script/follow" }, (m) => m.f.followStandby(true));
    await wait(p, 900);
    await stage(p, "go-uniti", { top: 20, height: 330 });
  });

  // 4. Leading the show.
  group(["show-"], async () => {
    const p = await open();
    await mode(p, "Show");
    await p.keyboard.press("Space");
    await wait(p, 900);
    await stage(p, "show-prima", { height: 430 });
    await go(p, "go09").click();
    await wait(p, 700);
    await p.mouse.move(5, 5);
    await stage(p, "show-salto", { height: 430 });
    await p.keyboard.press("Control+l");
    await wait(p, 500);
    await crop(p, "show-blocco", [".cue-lockcard"], 10);
  });

  // 5. Outputs.
  group(["uscite-"], async () => {
    const p = await open();
    await mode(p, "Controlli");
    await crop(p, "uscite-schede", [".cue-ctl__grid"], 8);
    await p.getByText("Prova il suono").click();
    await wait(p);
    await p.getByRole("button", { name: "Sinistra" }).click();
    await wait(p, 200);
    await crop(p, "uscite-suono", [DIALOG], 0);
    await p.keyboard.press("Escape");
    await wait(p, 300);
    await p.getByText("Prova in silenzio").click();
    await wait(p, 300);
    await crop(p, "uscite-prova", [p.locator(".cue-ctl__outputs .cue-ctl__box")], 8);
    await quiet(p);
    await settings(p, "outputs");
    await pane(p, "uscite-impostazioni", 420);
    await settings(p, "screens");
    await wait(p, 600);
    await pane(p, "uscite-schermi", 300);
  });

  // 6. Saving and another computer.
  group(["salvare-"], async () => {
    const p = await open();
    await p.locator(".ts-titlebar, .ts-app").first().getByRole("button", { name: "File", exact: true }).click();
    await wait(p);
    // The example show is only in the preview, not in the app.
    await p.getByText("Apri lo spettacolo di prova").evaluate((e) => (e.closest("button").style.display = "none"));
    await crop(p, "salvare-menu", [".cue-menu"], 8);
    await p.keyboard.press("Escape");
    await run(p, { doc: "store/doc" }, (m) => m.doc.useDoc.getState().change((s) => ({ ...s, sources: s.sources.map((x) => (x.app === "diaframma" ? { ...x, path: "Audio/Suoni.diaframma" } : x)) })));
    await wait(p, 800);
    await crop(p, "salvare-mancante", [".cue-src"], 8);
  });

  // 7. Two computers.
  group(["due-codice"], async () => {
    const p = await open("&link=pairing");
    await settings(p, "link");
    await pane(p, "due-codice", 370);
  });
  group(["due-abbina"], async () => {
    const p = await open("&link=secondary,pairing");
    await settings(p, "link");
    await p.getByLabel("Codice del primario").fill("482 913");
    await pane(p, "due-abbina", 340);
  });
  group(["due-collegati", "due-prenotato"], async () => {
    const p = await open("&link=stable", { width: 1280, height: 600 });
    await mode(p, "Show");
    await p.getByText("Attori pronti").click();
    await wait(p, 500);
    await p.mouse.move(5, 5);
    await crop(p, "due-collegati", [".cue-link"], 0);
    await p.keyboard.down("c");
    await wait(p, 600);
    const b = await p.locator(".cue-show").boundingBox();
    await part(p, "due-prenotato", b.x, b.y, b.width - 200, 260);
    await p.keyboard.up("c");
  });
  group(["due-scollegato"], async () => {
    const p = await open("&link=lost");
    await mode(p, "Show");
    await crop(p, "due-scollegato", [p.locator(".cue-link__who"), p.locator(".cue-link__detail")], 12);
  });

  // 8. Reading the script.
  group(["copione-"], async () => {
    const p = await open();
    const b = await p.locator(".cue-stage__main").boundingBox();
    let script = await p.locator(".cue-stage__script").boundingBox();
    await part(p, "copione-note", b.x, b.y, script.x + script.width - b.x, 330);
    await mode(p, "Show");
    script = await p.locator(".cue-stage__script").boundingBox();
    await p.keyboard.down("Control");
    await p.mouse.move(script.x + 100, 400);
    await p.mouse.wheel(0, 300);
    await wait(p, 600);
    const now = await p.locator(".cue-stage__main").boundingBox();
    await part(p, "copione-sbirciata", now.x, now.y, now.width, 430);
    await p.keyboard.up("Control");
    await wait(p, 900);
    await p.getByText("Scorrimento automatico").click();
    await wait(p, 300);
    await p.mouse.move(script.x + 100, 400);
    await p.mouse.wheel(0, 120);
    await wait(p, 500);
    await crop(p, "copione-scorrimento", [".cue-autopill"], 10);
    await p.getByText("Segui", { exact: true }).click().catch(() => {});
    await run(p, { s: "store/settings" }, (m) => m.s.useSettings.getState().update({ paper: "dark" }));
    await wait(p, 900);
    await stage(p, "copione-scura", { height: 330 });
  });

  // 9. The script changes.
  group(["cambia-"], async () => {
    const p = await open("&bardo");
    await wait(p, 800);
    await p.setViewportSize({ width: 1000, height: 720 });
    await wait(p);
    await crop(p, "cambia-avviso", [p.locator("main").locator("xpath=preceding-sibling::*[1]")], 0);
    await p.setViewportSize(SMALL);
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().openDialog("proposals"));
    await wait(p, 900);
    await crop(p, "cambia-proposte", [DIALOG], 0);
    await p.getByRole("button", { name: "Annulla", exact: true }).click();
    await p.getByText("Aggiorna il copione").first().click();
    await wait(p, 2500);
    await crop(p, "cambia-aggiorna", [DIALOG], 0);
  });

  // 10. The controller.
  group(["controller"], async () => {
    const p = await open("", { width: 1280, height: 800 });
    await settings(p, "controller");
    await pane(p, "controller", 480);
  });

  // 11. Stopping and putting right.
  group(["fermare-"], async () => {
    const p = await open();
    await mode(p, "Show");
    await p.keyboard.press("Space");
    await wait(p, 600);
    await crop(p, "fermare-barra", [".cue-showbar__cmds"], 8);
    await p.setViewportSize({ width: 860, height: 720 });
    await p.keyboard.press("b");
    await wait(p, 400);
    await crop(p, "fermare-blackout", [".cue-showband"], 0);
    await p.keyboard.press("b");
    await p.keyboard.press("e");
    await p.keyboard.press("e");
    await wait(p, 500);
    await crop(p, "fermare-emergenza", [".cue-showband"], 0);
  });

  // 12. Times and volumes.
  group(["ritocchi-"], async () => {
    const p = await open();
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().selectGo("go10"));
    await wait(p);
    await crop(p, "ritocchi-tempi", [p.locator(".cue-gop .cue-act").first()], 8);
    await mode(p, "Controlli");
    await p.getByText("Fine spettacolo").click();
    await wait(p);
    await crop(p, "ritocchi-fine", [DIALOG], 0);
    await p.getByText("Scrivi nei file di Diaframma e Granvelo…").click();
    await wait(p, 600);
    await crop(p, "ritocchi-scrivi", [DIALOG], 0);
  });

  // 13. The log of the evening.
  group(["registro"], async () => {
    const p = await open();
    await run(p, { ev: "store/evening" }, (m) => {
      const t0 = new Date(2027, 0, 9, 20, 58, 0).getTime();
      const e = (min, sec, kind, text, by) => ({ at: t0 + (min * 60 + sec) * 1000, kind, text, by });
      const log = [e(0, 0, "check", "Prova a secco: tutto a posto"), e(5, 12, "start", "Inizio spettacolo"), e(5, 12, "go", "GO 1"), e(8, 40, "go", "GO 2"), e(14, 3, "go", "GO 3"), e(15, 38, "go", "GO 3.1"), e(31, 20, "interval", "Intervallo")];
      m.ev.useEvening.setState({ log, intervalSince: t0 + 1880000, exportedLen: 0 });
    });
    await mode(p, "Controlli");
    await crop(p, "registro", [p.locator(".cue-ctl__box--grow")], 8);
  });

  // 14. Versions.
  group(["versioni"], async () => {
    const p = await open();
    await run(p, { f: "lib/files", d: "model/demo" }, async (m) => {
      const day = (d, h, min) => new Date(2027, 0, d, h, min).getTime();
      const real = Date.now;
      const list = [["auto", "Prima del primo salvataggio di questa sessione", day(5, 20, 40)], ["named", "Dopo la prova tecnica", day(7, 23, 10)], ["named", "Dopo la prova generale", day(8, 23, 35)]];
      for (const [kind, note, when] of list) {
        Date.now = () => when;
        await m.f.writeVersion(m.d.DEMO_PATH, kind, note);
        await new Promise((r) => setTimeout(r, 1100));
      }
      Date.now = real;
    });
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().openDialog("versions"));
    await wait(p, 600);
    await crop(p, "versioni", [DIALOG], 0);
  });
}
