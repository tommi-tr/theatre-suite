// The pictures of the guide of Video, chapter by chapter: `node scripts/guide-shots/shots.mjs video`.
// The show is the *Antigone* of the demo; the projector is simulated, and the app is not changed.
// While the demo of `main` is still another play, `node scripts/guide-shots/video/retake.mjs` takes them from its branch.
import { wait } from "../lib.mjs";

const SMALL = { width: 1180, height: 760 };
const WIDE = { width: 1280, height: 720 };
const DIALOG = "[role=dialog]";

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
/** What a real projector would answer: every screen of the show is open, on a monitor or waiting for it. */
const projector = (page, { connected = true } = {}) =>
  run(page, { stage: "store/stage", doc: "store/doc" }, (m, on) => {
    const { monitors } = m.stage.useStage.getState();
    const outputs = m.doc.useDoc.getState().show.outputs.map((o) => ({ id: o.id, windowed: false, monitor: on ? monitors[1] : null }));
    m.stage.useStage.setState({ outputs });
    m.stage.useStage.getState().projector.setOpen(outputs.map((o) => o.id));
  }, connected);
const show = async (page) => {
  await page.keyboard.press("Control+2");
  await wait(page, 600);
  await page.evaluate(() => document.activeElement?.blur());
};
const quiet = async (page) => {
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(5, 400);
};
const go = async (page, times = 1, ms = 300) => {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press("Space");
    await wait(page, ms);
  }
};
const pick = async (page, name) => {
  await page.locator(".vd-list .vd-row", { hasText: name }).first().click();
  await wait(page, 400);
};
const section = (page, title) => page.locator(".vd-sec", { has: page.locator(".vd-sec__head", { hasText: title }) }).first();
/** Opens a section of the panel on the right, if it is closed. */
const unfold = async (page, title) => {
  const head = section(page, title).locator(".vd-sec__head");
  if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
  await wait(page, 300);
};
const fold = async (page, title) => {
  const head = section(page, title).locator(".vd-sec__head");
  if ((await head.getAttribute("aria-expanded")) === "true") await head.click();
  await wait(page, 200);
};
const row = (page, name) => page.locator(".vd-list .vd-row", { hasText: name }).first();
const screens = async (page) => {
  await page.getByTitle("Proiettori e schermi").first().click();
  await wait(page, 500);
};

export default function steps({ app, group, save, crop }) {
  const open = (window = SMALL) => app.open({ ready: ".vd-row", ...window });

  // 1. The whole window.
  group(["finestra"], async () => {
    const p = await open(WIDE);
    await show(p);
    await projector(p);
    await go(p, 4);
    await wait(p, 1500);
    await quiet(p);
    await save("finestra", await p.screenshot(), 1900);
  });
  group(["prepara"], async () => {
    const p = await open(WIDE);
    await pick(p, "La reggia di Tebe");
    await quiet(p);
    await save("prepara", await p.screenshot(), 1900);
  });

  // 2. The first projections: a show with two pictures and a video.
  group(["prime-"], async () => {
    const first = await app.open({ ...SMALL, path: "/?demo&start", ready: ".vd-startcard--main" });
    await first.locator(".vd-startcard--main input").fill("Antigone");
    await quiet(first);
    await crop(first, "prime-nuovo", [first.locator(".vd-startcard--main .vd-startcard__icon"), first.locator(".vd-startcard--main .vd-startcard__foot")], 18);
    const p = await open(SMALL);
    await crop(p, "prime-pulsanti", [".vd-add"], 0);
    await run(p, { doc: "store/doc" }, (m) =>
      m.doc.useDoc.getState().change((s) => {
        const all = s.entries.flatMap((e) => (e.steps ? e.steps : [e]));
        return { ...s, entries: ["La reggia di Tebe", "Tramonto su Tebe", "Ritratto"].map((n) => {
          const x = all.find((e) => e.name === n);
          return { ...x, notes: "", transition: null, ...(x.play && { play: { ...x.play, end: "hold" } }) };
        }) };
      }),
    );
    await wait(p, 500);
    await pick(p, "La reggia di Tebe");
    await quiet(p);
    await crop(p, "prime-elenco", [row(p, "La reggia"), row(p, "Ritratto")], 8);
    await show(p);
    await run(p, { stage: "store/stage" }, (m) => m.stage.useStage.getState().projector.reset());
    await wait(p, 1800);
    await quiet(p);
    await crop(p, "prime-standby", [".vd-next"], 8);
    await go(p, 1, 1600);
    await quiet(p);
    await crop(p, "prime-go", [".vd-show__in"], 0);
  });

  // 3. The projector.
  group(["proiettore-"], async () => {
    const p = await open(SMALL);
    await projector(p);
    await wait(p);
    await crop(p, "proiettore-acceso", [p.getByTitle("Proiettori e schermi")], 8);
    await screens(p);
    await p.getByRole("switch", { name: "Griglia di prova" }).click();
    await wait(p, 400);
    await quiet(p);
    await crop(p, "proiettore-schermi", [DIALOG], 0);
    const q = await open(SMALL);
    await show(q);
    await projector(q, { connected: false });
    await go(q, 4);
    await wait(q, 1200);
    await quiet(q);
    await crop(q, "proiettore-staccato", [q.getByText("Collegalo: l'immagine torna").locator("xpath=ancestor::*[contains(@class,'band')][1]")], 0);
  });

  // 4. The steps in order.
  group(["passi-"], async () => {
    const p = await open(SMALL);
    await row(p, "Tempesta").scrollIntoViewIfNeeded();
    await pick(p, "Intervallo");
    await quiet(p);
    await crop(p, "passi-intervallo", [section(p, "Cosa viene dopo")], 0);
    await pick(p, "La reggia di Tebe");
    await quiet(p);
    await crop(p, "passi-entra", [section(p, "Come entra")], 0);
    await unfold(p, "Cosa viene dopo");
    await p.getByLabel("Quello dopo").selectOption({ label: "Arriva da solo dopo…" });
    await p.getByRole("switch", { name: "Saltalo" }).click().catch(() => {});
    await wait(p, 300);
    await p.getByRole("switch", { name: "Saltalo" }).click().catch(() => {});
    await wait(p, 300);
    await quiet(p);
    await crop(p, "passi-dopo", [section(p, "Cosa viene dopo")], 0);
    const q = await open(SMALL);
    await pick(q, "L’editto di Creonte");
    await q.getByRole("switch", { name: "Saltalo" }).click();
    await wait(q, 300);
    await quiet(q);
    await crop(q, "passi-saltato", [row(q, "La reggia"), row(q, "Notte")], 8);
    await pick(q, "Antigone");
    await quiet(q);
    await crop(q, "passi-note", [".vd-notes"], 8);
    await crop(q, "passi-strumenti", [".vd-listbar"], 0);
  });

  // 5. Saving, and the versions.
  group(["salvare-"], async () => {
    const p = await open(SMALL);
    await p.getByRole("button", { name: "File" }).first().click();
    await wait(p);
    // Only the example of the browser has it.
    await p.locator(".vd-menu__item", { hasText: "Apri lo spettacolo di prova" }).evaluate((el) => el.remove());
    await p.locator(".vd-menu__item", { hasText: "Mostra nella cartella" }).evaluate((el) => (el.disabled = false));
    await crop(p, "salvare-menu", [".vd-menu", p.getByRole("button", { name: "File" }).first()]);
    await p.keyboard.press("Escape");
    await run(p, { doc: "store/doc", mem: "lib/memFs" }, async (m) => {
      const path = m.doc.useDoc.getState().filePath;
      for (const v of await m.mem.memFs.versionsList(path)) await m.mem.memFs.versionDelete(v.path);
      const day = (d, h, min) => Date.UTC(2027, 1, d, h - 1, min);
      const real = Date.now;
      const list = [
        ["2027-02-03_220500.tvideo", "named", "Prima versione completa", day(3, 22, 5)],
        ["2027-02-12_231000.tvideo", "named", "Con le immagini dell’intervallo", day(12, 23, 10)],
        ["2027-02-20_183000_auto.tvideo", "auto", "Prima del primo salvataggio di questa sessione", day(20, 18, 30)],
        ["2027-02-20_224500.tvideo", "named", "Dopo la prova generale", day(20, 22, 45)],
      ];
      for (const [name, kind, note, at] of list) {
        Date.now = () => at;
        await m.mem.memFs.versionSave(path, name, kind, note);
      }
      Date.now = real;
    });
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().openDialog("versions"));
    await wait(p, 600);
    await quiet(p);
    await crop(p, "salvare-versioni", [DIALOG], 0);
  });

  // 6. The evening.
  group(["sera-"], async () => {
    const p = await open(SMALL);
    await run(p, { media: "lib/media", stage: "store/stage" }, (m) => {
      m.media.useMedia.setState({ missing: ["video/notte.webm"] });
      m.stage.useStage.setState((s) => ({ monitors: s.monitors.slice(0, 1) }));
    });
    await p.locator(".ts-keycmd", { hasText: "Controlla tutto" }).click();
    await wait(p, 1500);
    await quiet(p);
    await crop(p, "sera-controlla", [DIALOG], 0);
    const q = await open(SMALL);
    await sera(q);
  });
  const sera = async (p) => {
    await show(p);
    await projector(p);
    await go(p, 4);
    await wait(p, 900);
    await quiet(p);
    await crop(p, "sera-comandi", [p.getByText("Backspace").locator("xpath=ancestor::button[1]"), p.getByText("Nero", { exact: true }).last().locator("xpath=ancestor-or-self::button[1]")], 6);
    await p.keyboard.press("t");
    await wait(p, 1400);
    await crop(p, "sera-tappo", [".vd-now"], 8);
    await p.keyboard.press("t");
    await wait(p, 1200);
    await p.keyboard.press("Control+l");
    await wait(p, 400);
    await crop(p, "sera-blocco", [".vd-lock__pill"], 14);
  };

  // 7. PowerPoint.
  group(["powerpoint-"], async () => {
    const p = await open(SMALL);
    await pick(p, "I personaggi");
    await quiet(p);
    await crop(p, "powerpoint-gruppo", [row(p, "Presentazione"), row(p, "Atto primo")], 8);
    await run(p, { slides: "lib/slides" }, (m) => m.slides.useSlideChanges.setState({ changed: ["demo-ppt"], missing: [] }));
    await wait(p, 300);
    await crop(p, "powerpoint-aggiorna", [row(p, "Presentazione")], 8);
  });

  // 8. Texts and timer.
  group(["testi-"], async () => {
    const p = await open({ width: 1400, height: 1000 });
    await p.locator(".vd-add__btn", { hasText: "Testi" }).click();
    await p.locator(`${DIALOG} textarea`).fill("Ismene, my sister, my own flesh and blood.\nWill you bury him, when the city forbids it?\n-\nHe is my brother, and yours too.\nI was born to share love, not hatred.");
    await wait(p, 300);
    await quiet(p);
    await crop(p, "testi-finestra", [DIALOG], 0);
    await p.keyboard.press("Escape");
    await pick(p, "Will you bury him");
    await quiet(p);
    await crop(p, "testi-scena", [".vd-preview__pic"], 0);
    await p.getByRole("button", { name: "Cambia lo stile" }).click();
    await wait(p, 300);
    await quiet(p);
    await crop(p, "testi-stile", [".vd-style"], 8);
    await p.locator(".vd-add__btn", { hasText: "Altro" }).click();
    await wait(p, 300);
    await crop(p, "testi-altro", [".vd-add__more .vd-menu", ".vd-add"], 0);
    await p.locator(".vd-menu__item", { hasText: "Timer" }).click();
    await wait(p, 500);
    await quiet(p);
    await crop(p, "testi-timer", [section(p, "Timer")], 0);
  });

  // 9. Pictures and videos.
  group(["regolare-"], async () => {
    const p = await open({ ...SMALL, height: 1000 });
    await pick(p, "La reggia di Tebe");
    await quiet(p);
    await unfold(p, "Posizione e taglio");
    await quiet(p);
    await crop(p, "regolare-posizione", [section(p, "Posizione e taglio")], 0);
    await fold(p, "Posizione e taglio");
    await unfold(p, "Colori");
    await crop(p, "regolare-colori", [section(p, "Colori")], 0);
    await pick(p, "Notte");
    await wait(p, 900);
    await quiet(p);
    await crop(p, "regolare-video", [section(p, "Video")], 0);
    await pick(p, "L’editto di Creonte");
    await wait(p, 500);
    await quiet(p);
    await crop(p, "regolare-sopra", [".vd-preview__pic"], 0);
    await unfold(p, "Dove");
    await crop(p, "regolare-livello", [section(p, "Dove")], 0);
  });

  // 10. The picture on the scenery.
  group(["scena-"], async () => {
    const p = await open(SMALL);
    const output = (patch) => run(p, { doc: "store/doc" }, (m, x) => m.doc.useDoc.getState().change((s) => ({ ...s, outputs: s.outputs.map((o, i) => (i ? o : { ...o, ...x })) })), patch);
    await projector(p);
    await output({ corners: [[0.06, 0.1], [0.95, 0.02], [0.97, 0.93], [0.03, 0.86]] });
    await screens(p);
    await quiet(p);
    await crop(p, "scena-angoli", [".vd-screens__mid"], 0);
    await output({ corners: [[0, 0], [1, 0], [1, 1], [0, 1]], masks: [{ id: "m1", name: "", soft: 0, points: [[0, 0.78], [0.3, 0.78], [0.42, 0.62], [0.58, 0.62], [0.58, 1], [0, 1]] }] });
    await p.getByText("Maschere", { exact: true }).click();
    await wait(p, 400);
    await quiet(p);
    await crop(p, "scena-maschere", [".vd-screens__mid"], 0);

    const q = await open(SMALL);
    await screens(q);
    await q.locator(".vd-screens__list button", { hasText: "Schermo" }).last().click();
    await wait(q, 300);
    await q.locator(".vd-screens__list button", { hasText: "Monitor di scena" }).last().click();
    await wait(q, 300);
    await quiet(q);
    await crop(q, "scena-elenco", [".vd-screens__list button >> nth=0", ".vd-screens__list button >> nth=4"], 8);
    await q.keyboard.press("Escape");
    await pick(q, "La reggia di Tebe");
    await unfold(q, "Dove");
    await q.locator(".vd-check", { hasText: "Schermo 1" }).locator("input").click();
    await wait(q, 300);
    await quiet(q);
    await crop(q, "scena-dove", [section(q, "Dove")], 0);
    // What the actors see on their own monitor: the window the app would open there.
    const id = await run(q, { doc: "store/doc" }, (m) => m.doc.useDoc.getState().show.outputs.find((o) => o.shows === "stage").id);
    await show(q);
    await go(q, 4);
    const popup = q.context().waitForEvent("page");
    await run(q, { stage: "store/stage" }, (m, x) => void m.stage.openScreen(x), id);
    const window = await popup;
    await window.setViewportSize({ width: 640, height: 360 });
    await wait(window, 1200);
    await run(q, { stage: "store/stage" }, (m) => m.stage.useStage.getState().projector.standby("demo-t1"));
    await wait(window, 700);
    await save("scena-monitor", await window.screenshot());
  });
}
