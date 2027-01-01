// The pictures of the guide of Granvelo, chapter by chapter: `node scripts/guide-shots/shots.mjs granvelo`.
// The show is the *Antigone* of the demo; the cable is simulated, and the app is not changed.
// While the guide describes a Beta, `node scripts/guide-shots/granvelo/retake.mjs` takes them from its branch.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { wait } from "../lib.mjs";

const NATIVE = fileURLToPath(new URL("fake-native.ts", import.meta.url));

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
const PAGES = ["Palco", "Luci", "DMX", "Banco", "Sequenza", "Show"];
const turn = async (page, name) => {
  await page.keyboard.press(`Control+${PAGES.indexOf(name) + 1}`);
  await wait(page, 1300);
};
const connections = async (page, tab) => {
  await run(page, { ui: "store/ui" }, (m, t) => (m.ui.useUi.getState().setConnectionTab(t), m.ui.useUi.getState().setMode("connections")), tab);
  await wait(page, 700);
};
const select = async (page, numbers) => {
  await run(page, { ui: "store/ui", doc: "store/doc" }, (m, ns) => m.ui.useUi.getState().setSelection(m.doc.useDoc.getState().doc.fixtures.filter((f) => ns.includes(f.number)).map((f) => f.id)), numbers);
  await wait(page, 500);
};
/** A memory on stage, by its number, with no fade. */
const onStage = async (page, number) => {
  await run(page, { desk: "store/desk", doc: "store/doc" }, (m, n) => m.desk.useDesk.getState().loadMemory(m.doc.useDoc.getState().doc.memories.find((x) => x.number === n).id), number);
  await wait(page, 700);
};
/** The screens as they are with a cable: what is sent stays simulated. */
const cable = async (page, link = { state: "connected", device: "DMX USB Pro", kind: "pro" }) => {
  await run(
    page,
    { out: "store/output" },
    (m, l) => {
      const device = { port: "COM4", usb: true, vid: 0x0403, pid: 0x6001, manufacturer: "FTDI", product: "DMX USB Pro", serial: "EN174512", chip: "FT245R", guess: "pro", name: "DMX USB Pro" };
      m.out.useOutput.setState({ status: { link: l, device, detail: null, lastError: null }, devices: [device], browser: false, refreshDevices: async () => [device] });
      const now = m.out.useOutput.getState();
      if (l.state === "connected") m.out.useOutput.setState({ live: { ...now.live, fps: 40 } });
    },
    link,
  );
  await wait(page, 300);
};
const setup = (page, fn, arg) => run(page, { s: "modes/setup/store", ui: "store/ui", doc: "store/doc" }, fn, arg);
const away = (page) => page.mouse.move(3, 790);
const DIALOG = "[role=dialog]";

export default function steps({ app, group, save, crop }) {
  const open = (name, more = {}) =>
    app.open({ width: 1280, height: 800, ready: ".gv-topbar", ...more }).then(async (p) => {
      await cable(p);
      if (name) await turn(p, name);
      return p;
    });
  /** Like `open`, with the parts that only the installed app has (`fake-native.ts`). */
  const installed = async (name) => {
    const p = await open(null, { native: NATIVE });
    await run(p, { doc: "store/doc", demo: "model/demo" }, (m) => m.doc.useDoc.getState().load(m.demo.demoDoc(), { filePath: "C:\\Spettacoli\\Antigone\\Antigone - luci.granvelo", dirty: false }));
    await wait(p, 500);
    await cable(p);
    if (name) await turn(p, name);
    return p;
  };
  const part = async (page, name, x, y, width, height) => save(name, await page.screenshot({ clip: { x, y, width, height } }));
  const box = async (page, what) => (await (typeof what === "string" ? page.locator(what).first() : what).boundingBox());
  /** An element, only down to `height`. */
  const top = async (page, name, what, height, pad = 0) => {
    const b = await box(page, what);
    await part(page, name, Math.max(0, b.x - pad), Math.max(0, b.y - pad), Math.min(b.width + pad * 2, 1280), Math.min(height, b.height + pad * 2));
  };
  const button = (page, name) => page.getByRole("button", { name, exact: true }).first();

  // 1. The whole window.
  group(["finestra", "pagine"], async () => {
    const p = await open("Show", { width: 1366, height: 768 });
    await p.keyboard.press("Space");
    await wait(p, 4200);
    await p.mouse.move(3, 760);
    await save("finestra", await p.screenshot(), 1900);
    await turn(p, "Palco");
    const b = await box(p, ".gv-topbar");
    await part(p, "pagine", 0, b.y, 1000, b.height);
  });

  // 2. The first memories.
  group(["prime-"], async () => {
    const s = await app.open({ path: "/?demo&start", ready: ".ts-app" });
    await s.locator(".gv-startcard input").first().fill("Antigone");
    await crop(s, "prime-nuovo", [".gv-startcard"], 0);
    await s.getByText("Crea lo spettacolo").click();
    await wait(s, 900);
    await turn(s, "Luci");
    await s.getByText("Aggiungi la prima luce").click();
    await wait(s);
    await s.locator(DIALOG).getByText("PAR LED RGBW").first().click();
    await s.locator(".gv-su-step input").fill("4");
    await s.keyboard.press("Tab");
    await wait(s);
    await crop(s, "prime-aggiungi", [DIALOG], 0);
    await s.getByRole("button", { name: /^Aggiungi 4 luci/ }).click();
    await wait(s);
    await turn(s, "Banco");
    await cable(s);
    await select(s, [1, 2, 3, 4]);
    await s.getByLabel("Bianco caldo").click();
    await wait(s, 700);
    await s.mouse.move(3, 790);
    const d = await box(s, ".gv-dstage");
    await part(s, "prime-cursori", 0, d.y, 905, 790 - d.y - 20);
    await crop(s, "prime-colore", [".gv-picker"], 0);
    await button(s, "Salva come nuova").click();
    await wait(s);
    await s.locator(".gv-onstage input").nth(1).fill("Alba");
    await crop(s, "prime-salva", [".gv-onstage"], 0);
    await button(s, "Salva memoria").click();
    await s.getByLabel("Blu", { exact: true }).first().click();
    await button(s, "Salva come nuova").click();
    await s.locator(".gv-onstage input").nth(1).fill("Notte");
    await button(s, "Salva memoria").click();
    await wait(s, 500);
    await turn(s, "Show");
    await button(s, "Dall'inizio").click();
    await wait(s, 300);
    await s.keyboard.press("Space");
    await wait(s, 3900);
    await s.mouse.move(3, 790);
    const n = await box(s, ".gv-nastro");
    await part(s, "prime-go", 0, n.y, 905, n.height);
  });

  // 3. The stage and the lights.
  group(["palco-"], async () => {
    const p = await open("Palco");
    await top(p, "palco-misure", ".gv-su-column", 330);
    await setup(p, (m) => m.s.useSetup.getState().setEditingTruss("tr-1"));
    await wait(p);
    await crop(p, "palco-americana", [".gv-su-truss"], 0);
    await turn(p, "Luci");
    await save("palco-luci", await p.screenshot({ clip: { x: 0, y: 90, width: 905, height: 680 } }));
    await select(p, [6]);
    await p.getByRole("tab", { name: "Posizione" }).or(p.getByRole("radio", { name: "Posizione" })).or(p.getByText("Posizione", { exact: true })).first().click();
    await wait(p);
    await top(p, "palco-posizione", ".gv-su-props", 560);
    await setup(p, (m) => m.s.useSetup.getState().setTool("aim"));
    await wait(p, 900);
    await away(p);
    await crop(p, "palco-orienta", [".gv-su-stagearea"], 0);
  });

  // 4. The real lights.
  group(["cavo-"], async () => {
    const p = await open("Luci");
    const b = await box(p, ".gv-conn");
    await part(p, "cavo-simboli", 0, b.y - 10, 300, b.height + 20);
    await connections(p, "dmx");
    await cable(p);
    await away(p);
    await save("cavo-collegato", await p.screenshot({ clip: { x: 0, y: 48, width: 1280, height: 480 } }));
  });
  group(["dmx-"], async () => {
    const p = await open("DMX");
    await select(p, [8]);
    await away(p);
    await top(p, "dmx-indirizzo", ".gv-su-props", 420);
    await p.locator(".gv-ch__foot").scrollIntoViewIfNeeded();
    await wait(p);
    await crop(p, "dmx-canali", [".gv-ch"], 6);
    await button(p, "Numera a clic").click();
    await wait(p);
    await crop(p, "dmx-numera", [".gv-su-tools"], 6);
    await p.locator(".gv-su-ask").getByRole("button", { name: "Inizia" }).or(p.locator(".gv-su-ask__go")).first().click();
    for (const n of [1, 2, 3]) await p.locator(`[data-light=fx-0${n}]`).first().click();
    await wait(p);
    await crop(p, "dmx-numera-barra", [".gv-numbar"], 6);
    await p.keyboard.press("Escape");
    await wait(p);
    await p.getByText("Mappa degli indirizzi").click();
    await wait(p);
    await select(p, [8]);
    await away(p);
    await top(p, "dmx-mappa", ".gv-su-centre", 480);
  });
  group(["controllo"], async () => {
    const p = await open("DMX");
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().openDialog("check"));
    await wait(p);
    await p.getByText("Inizia il controllo").first().click();
    await wait(p, 600);
    await crop(p, "controllo", [DIALOG], 0);
  });

  // 5. The memories.
  group(["memorie-"], async () => {
    const p = await open("Banco");
    await onStage(p, 4);
    await select(p, [1, 2]);
    await away(p);
    const d = await box(p, ".gv-lcard");
    await part(p, "memorie-scheda", 0, d.y - 8, 440, 770 - d.y);
    await run(p, { desk: "store/desk" }, (m) => m.desk.useDesk.getState().setChannel("fx-06", 0, 180));
    await wait(p);
    await crop(p, "memorie-modificata", [".gv-onstage"], 0);
    await p.locator(".gv-lcard__copy, .gv-lcard__name").first().click();
    await wait(p);
    await button(p, "Copia la luce").click().catch(() => {});
    await wait(p);
    await crop(p, "memorie-copia", [".gv-copybar"], 0);
    await p.keyboard.press("Escape");
    await crop(p, "memorie-gruppi", [".gv-masters__groups", ".gv-masters__gm"], 0);
  });
  group(["blind"], async () => {
    const p = await open("Banco");
    await onStage(p, 2);
    await run(p, { desk: "store/desk", doc: "store/doc" }, (m) => m.desk.useDesk.getState().startBlind(m.doc.useDoc.getState().doc.memories.find((x) => x.number === 8).id));
    await wait(p, 900);
    await away(p);
    const d = await box(p, ".gv-dstage");
    await part(p, "blind", 0, 88, 905, d.y + d.height - 88);
  });

  // 6. Order and times.
  group(["sequenza-"], async () => {
    const p = await open("Sequenza");
    await away(p);
    const a = await box(p, p.locator(".gv-seq__row--head"));
    await part(p, "sequenza-tempi", a.x - 8, a.y - 6, a.width + 16, 356);
    const row = p.locator(".gv-seq__row:not(.gv-seq__row--head)").nth(3);
    await row.getByRole("button").last().click();
    await wait(p);
    await away(p);
    await crop(p, "sequenza-saltata", [p.locator(".gv-seq__row:not(.gv-seq__row--head)").nth(2), row, p.locator(".gv-seq__row:not(.gv-seq__row--head)").nth(4)], 0);
  });

  // 7. Saving.
  group(["salvare-"], async () => {
    const p = await installed("Palco");
    await p.getByRole("button", { name: "File" }).first().click();
    await wait(p);
    await crop(p, "salvare-file", [".gv-menu"], 8);
  });

  // 8. The evening.
  group(["sera-"], async () => {
    const p = await open("Show");
    await p.keyboard.press("Space");
    await wait(p, 3600);
    await p.keyboard.press("Space");
    await wait(p, 1900);
    await away(p);
    const n = await box(p, ".gv-nastro");
    await part(p, "sera-nastro", 0, n.y, 1280, n.height);
    await wait(p, 4500);
    const g = await box(p, ".gv-gobar");
    await part(p, "sera-comandi", 0, g.y, 1280, g.height);
    const f = await box(p, ".gv-showfoot");
    await part(p, "sera-fondo", 640, f.y, 640, f.height);
    await p.locator(".gv-nastro__next").nth(2).click();
    await wait(p, 900);
    await away(p);
    await part(p, "sera-salto", 0, n.y, 905, n.height);
    await p.keyboard.press("b");
    await wait(p, 500);
    await crop(p, "sera-buio", [".gv-showband"], 0);
    await p.keyboard.press("b");
    await p.keyboard.press("Control+l");
    await wait(p, 500);
    await part(p, "sera-lock", 640, g.y, 640, g.height);
  });

  // 9. Lights that move.
  group(["muovono-"], async () => {
    const p = await open("Banco");
    await button(p, "Nuova dinamica").click();
    await wait(p, 800);
    await p.locator(".gv-code textarea, .gv-code [contenteditable]").first().fill("light(1-4) = fire()");
    await wait(p, 900);
    await p.locator(".gv-code__name").fill("Il fuoco della pira");
    await wait(p, 500);
    await crop(p, "muovono-finestra", [DIALOG], 0);
  });

  // 10. Moving heads.
  group(["teste-"], async () => {
    const p = await open("Luci");
    await setup(p, (m) => m.s.useSetup.getState().setTool("heads"));
    await wait(p, 600);
    await away(p);
    await crop(p, "teste-elenco", [".gv-heads"], 0);
    await setup(p, (m) => m.s.useSetup.getState().openHead("fx-12"));
    await wait(p, 600);
    await p.getByText("Accendila e comincia").click().catch((e) => console.error(e.message));
    await wait(p, 600);
    await crop(p, "teste-angolo", [DIALOG], 0);
    await setup(p, (m) => m.s.useSetup.getState().openHead(null));
    await turn(p, "Banco");
    await onStage(p, 3);
    await select(p, [12]);
    await p.locator(".gv-picker").getByText("Punti").click();
    await wait(p);
    await crop(p, "teste-punti", [".gv-picker"], 0);
  });

  // 11. The controller.
  group(["controller-"], async () => {
    const p = await open(null);
    await run(p, { s: "store/settings" }, (m) => m.s.useSettings.getState().update({ gamepad: true }));
    await connections(p, "controller");
    await away(p);
    await save("controller-pagina", await p.screenshot({ clip: { x: 0, y: 48, width: 1280, height: 740 } }));
  });

  // 12. The phone: its real page, with what Granvelo would send it.
  group(["telefono-"], async () => {
    const p = await installed("Show");
    await connections(p, "phone");
    await save("telefono-qr", await p.screenshot({ clip: { x: 0, y: 48, width: 1280, height: 420 } }));
    await turn(p, "Show");
    await p.keyboard.press("Space");
    await wait(p, 3600);
    await p.keyboard.press("Space");
    await wait(p, 5600);
    const told = await run(p, { ph: "lib/phone", i: "i18n/index", d: "store/doc", k: "store/desk", s: "store/show", set: "store/settings", out: "store/output" }, async (m) => {
      const { makeT } = await import("/@id/@theatre-suite/core");
      const t = makeT(m.i.DICTS, "it");
      const seen = [];
      const stop = window.__TAURI_INTERNALS__.invoke;
      window.__TAURI_INTERNALS__.invoke = async (cmd, args) => (cmd === "phone_update" && seen.push(args.view), stop(cmd, args));
      m.k.useDesk.getState().setGrandMaster(254);
      await new Promise((r) => setTimeout(r, 1500));
      return { view: seen.at(-1), plot: await m.ph.plotMarkup(m.d.useDoc.getState().doc, t, "it") };
    });
    if (!told.view) throw new Error("the phone was told nothing");
    const html = readFileSync(join(app.dir, "src-tauri/src/remote/phone.html"), "utf8");
    const phone = await p.context().browser().newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, locale: "it-IT" });
    await phone.route("http://phone.test/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      if (path === "/") return r.fulfill({ contentType: "text/html", body: html });
      if (path === "/api/state") return r.fulfill({ contentType: "application/json", body: `{"rev":1,"view":${told.view}}` });
      return r.fulfill({ contentType: "text/html", body: path === "/api/plot" ? told.plot : "{}" });
    });
    await phone.goto("http://phone.test/?k=x");
    await wait(phone, 900);
    await save("telefono-banco", await phone.screenshot());
    await phone.locator("[data-tab=plot]").click();
    await wait(phone, 900);
    await save("telefono-schema", await phone.screenshot());
  });

  // 13. Printing.
  group(["stampa-"], async () => {
    const p = await open("DMX");
    await run(p, { ui: "store/ui" }, (m) => m.ui.useUi.getState().openDialog("print"));
    await wait(p, 900);
    await crop(p, "stampa-schema", [DIALOG], 0);
  });

  // 14. Scenery.
  group(["scena-"], async () => {
    const p = await open("Palco");
    await setup(p, (m) => m.s.useSetup.getState().setSceneryId("sc-table"));
    await wait(p);
    await crop(p, "scena-forme", [".gv-su-shapes"], 8);
    await p.locator(".gv-su-column").evaluate((e) => e.scrollBy(0, 330));
    await wait(p);
    await away(p);
    await save("scena-elemento", await p.screenshot({ clip: { x: 0, y: 95, width: 905, height: 670 } }));
    await setup(p, (m) => (m.s.useSetup.getState().setSceneryId(null), m.s.useSetup.getState().setSceneryMemoryId(m.doc.useDoc.getState().doc.memories[7].id)));
    await wait(p, 500);
    await p.getByText("Scenografia di una memoria").first().scrollIntoViewIfNeeded();
    await p.locator(".gv-su-column").evaluate((e) => e.scrollBy(0, 260));
    await wait(p, 500);
    await save("scena-memoria", await p.screenshot({ clip: { x: 0, y: 95, width: 905, height: 670 } }));
  });

  // 15. Versions.
  group(["versioni"], async () => {
    const p = await installed(null);
    await run(p, { doc: "store/doc", ui: "store/ui" }, (m) => m.ui.useUi.getState().openDialog("versions"));
    await wait(p, 800);
    await crop(p, "versioni", [DIALOG], 0);
  });
}
