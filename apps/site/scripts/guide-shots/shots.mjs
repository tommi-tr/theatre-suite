// Takes again every picture of the guide of Diaframma, doing the steps of the chapters in the real interface:
//   node scripts/guide-shots/shots.mjs            (from apps/site; all)
//   node scripts/guide-shots/shots.mjs go- lock   (only the ones whose name starts with these words)
// It needs the dependencies of Diaframma (`pnpm install`), so it stays out of the type check of the site.
// The show is *Antigone*, the engine is simulated (`fake-native.ts`): no sound, and the app is not changed.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { APP, TRACKS, cueList, startApp, withChanges } from "./lib.mjs";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("astro/package.json"))("sharp");
const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../public/guide/diaframma");
mkdirSync(OUT, { recursive: true });
const wanted = process.argv.slice(2);
const wants = (names) => !wanted.length || names.some((n) => wanted.some((w) => n.startsWith(w)));

const save = async (name, png, width) => {
  if (!wants([name])) return;
  let image = sharp(png);
  if (width) image = image.resize({ width });
  await image.webp({ quality: 86 }).toFile(join(OUT, `${name}.webp`));
  console.log(name);
};
/** The part of the window that holds these elements, with a little air around. */
async function crop(page, name, parts, pad = 10) {
  const boxes = [];
  for (const part of parts) boxes.push(await (typeof part === "string" ? page.locator(part).first() : part).boundingBox());
  await page.evaluate(() => document.activeElement?.blur());
  const view = page.viewportSize();
  const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const right = Math.min(view.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
  const bottom = Math.min(view.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  await save(name, await page.screenshot({ clip: { x, y, width: right - x, height: bottom - y } }));
}

const app = await startApp();
const todo = [];
const group = (names, steps) => {
  if (wants(names)) todo.push([names[0], steps]);
};
const SMALL = { width: 1024, height: 700 };
const row = (page, n) => page.locator(".df-list > *").nth(n - 1);
const button = (where, name) => where.getByRole("button", { name }).first();
const wait = (page, ms = 350) => page.waitForTimeout(ms);
const jump = (page, sec) => page.evaluate((s) => window.__native.show.voices.forEach((v) => (v.pos = s)), sec);
const answer = (page, names) => page.evaluate((list) => window.__native.answers.push(window.__native.paths(...list)), names);
const FIRST3 = ["Ingresso del coro.mp3", "Vento sulla pianura.wav", "Tamburi di guerra.wav"];
const PREPARED = withChanges({ 1: { exit: "crossfade" }, 2: { loopOn: true }, 3: { exit: "fadeOut" }, 4: { exit: "next" }, 5: { entry: "fadeIn", exit: "crossfade" } });

// 1. The whole window.
group(["finestra"], async () => {
  const p = await app.open({ tracks: PREPARED, width: 1360, height: 800 });
  await p.keyboard.press("Space");
  await wait(p, 300);
  await jump(p, 72);
  await wait(p);
  await save("finestra", await p.screenshot(), 1880);
});

// 2. The first three sounds.
group(["suoni-"], async () => {
  const p = await app.open({ ...SMALL, empty: true });
  await crop(p, "suoni-vuota", [row(p, 1)]);
  await answer(p, FIRST3);
  await p.getByText("Carica file").first().click();
  await wait(p, 700);
  await p.mouse.move(5, 5);
  await crop(p, "suoni-caricati", [row(p, 1), row(p, 2), row(p, 3)], 8);
  await p.keyboard.press("Space");
  await wait(p, 300);
  await jump(p, 12);
  await wait(p);
  await crop(p, "suoni-go", [".df-gobar"], 0);
  await p.keyboard.press("Space");
  await wait(p, 500);
  await crop(p, "suoni-secondo", [row(p, 1), row(p, 2), row(p, 3)], 8);
});

// 3. The cue list in order.
group(["scaletta-"], async () => {
  const p = await app.open({ ...SMALL });
  await p.locator(".df-toolbar button").nth(1).click();
  await wait(p);
  await crop(p, "scaletta-riordina", ["[role=dialog]"], 0);
  await p.getByRole("button", { name: "Annulla" }).click();
  await button(row(p, 2), "Hide").click();
  await wait(p);
  await p.mouse.move(5, 5);
  await crop(p, "scaletta-nascosta", [row(p, 1), row(p, 2), row(p, 3)], 8);
  await p.keyboard.press("Space");
  await p.keyboard.press("5");
  await wait(p);
  await crop(p, "scaletta-numero", [".df-gobox >> nth=1", ".df-go"], 5);
  await p.keyboard.press("Enter");
  await p.locator(".df-viewbtns button").first().click();
  await wait(p);
  await p.mouse.move(5, 5);
  await crop(p, "scaletta-compatta", [row(p, 1), row(p, 7)], 8);
  // Wide, so that the button beside them still says its name.
  const wide = await app.open({ ...SMALL, width: 1360 });
  await crop(wide, "scaletta-vista", [".df-viewbtns", ".df-viewbtns + button"], 8);
});

// 4. In and out.
group(["uscite-"], async () => {
  const p = await app.open({ ...SMALL, width: 1190 });
  await row(p, 1).getByText("Crossfade", { exact: true }).click();
  await wait(p);
  await p.keyboard.press("Space");
  await wait(p, 300);
  await jump(p, 72);
  await wait(p);
  await p.mouse.move(5, 5);
  await crop(p, "uscite-crossfade", [".df-gobox >> nth=0", ".df-trans", ".df-gobox >> nth=1"], 5);
  await p.keyboard.press("Space");
  await wait(p, 1300);
  await crop(p, "uscite-incrocio", [row(p, 1), row(p, 2)], 8);
  const q = await app.open({ ...SMALL, tracks: withChanges({ 1: { entry: "fadeIn", exit: "fadeOut" } }) });
  await q.mouse.move(5, 5);
  await crop(q, "uscite-riga", [row(q, 1)], 8);
});

// 5. Saving.
group(["salvare-"], async () => {
  const p = await app.open({ ...SMALL });
  await p.getByRole("button", { name: "File" }).first().click();
  await wait(p);
  await crop(p, "salvare-menu", [".df-menu", p.getByRole("button", { name: "File" }).first()]);
  await p.keyboard.press("Escape");
  await p.evaluate(() => window.__native.paths("Vento sulla pianura.wav").forEach((x) => window.__native.lost.add(x)));
  await wait(p, 2600);
  await crop(p, "salvare-non-trovato", [p.locator(".ts-banner"), row(p, 2)], 0);
});

// 6. The evening.
group(["sera-"], async () => {
  const p = await app.open({ ...SMALL, width: 1190, tracks: PREPARED, settings: { outputDevice: "Altoparlanti (Scheda audio USB)" } });
  await crop(p, "sera-uscita", [".ts-btn--ghost:has(select)"], 8);
  await p.keyboard.press("Control+,");
  await p.locator("[role=dialog] button", { hasText: "Spettacolo" }).first().click();
  await wait(p);
  await crop(p, "sera-prova-suono", [p.locator("[role=dialog] .df-set-row").nth(0), p.locator("[role=dialog] .df-set-row").nth(2)], 8);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Space");
  await p.keyboard.press("Control+l");
  await wait(p, 500);
  await crop(p, "sera-blocco", [".df-toolbar", ".df-gobar"], 0);
});

// 7. The phone.
group(["telefono-"], async () => {
  const p = await app.open({ ...SMALL });
  await p.getByTitle("Telefono").click();
  await p.locator("[role=dialog] [role=switch]").click();
  await wait(p, 600);
  await crop(p, "telefono-qr", ["[role=dialog]"], 0);
  const context = await app.browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, locale: "it-IT" });
  const phone = await context.newPage();
  const state = {
    locked: true,
    show: { playing: [{ n: 1, name: FIRST3[0], pos: 72, left: 123, main: true, paused: false, fadingOut: false, inLoop: false, exit: "crossfade" }], pausedAll: false, mainDb: 0, standby: { n: 2, name: FIRST3[1], entry: null }, autoStart: false, ready: true, console: [], othersPlaying: false },
    rhMain: 1,
    favorites: [],
    sources: [
      { id: "1", app: "Diaframma", title: FIRST3[0], artist: "", status: "playing", canToggle: true, canNext: false, canPrev: true, volume: 0.8 },
      { id: "2", app: "Spotify", title: "Gymnopédie No. 1", artist: "Erik Satie", status: "paused", canToggle: true, canNext: true, canPrev: true, volume: 0.6 },
    ],
    outputs: [{ id: "u", name: "Altoparlanti (Scheda audio USB)", volume: 0.8, role: "live" }],
  };
  await phone.route("**/*", (r) => (r.request().url().includes("/api/") ? r.fulfill({ json: state }) : r.fulfill({ contentType: "text/html", body: readFileSync(join(APP, "src-tauri/src/remote/phone.html"), "utf8") })));
  await phone.goto("http://phone.test/?k=7KQ4M2PX");
  await wait(phone, 800);
  await save("telefono-spettacolo", await phone.screenshot());
  await phone.locator("#tRh").click();
  await wait(phone);
  await save("telefono-prove", await phone.screenshot());
});

// 8. Rehearsals.
group(["prove-"], async () => {
  const p = await app.open({ width: 1024, height: 980, settings: { outputRoles: { "Altoparlanti (Scheda audio USB)": "live", "Cuffie (Realtek Audio)": "pre" } } });
  await p.getByRole("radio", { name: "Prove" }).or(p.getByRole("button", { name: "Prove" })).or(p.getByRole("tab", { name: "Prove" })).first().click();
  await wait(p, 900);
  await answer(p, FIRST3);
  await p.getByRole("button", { name: /Apri file audio/ }).first().click();
  await wait(p, 900);
  const cards = p.locator(".df-source--file");
  await cards.nth(2).locator("input[type=checkbox]").first().uncheck();
  await cards.nth(2).locator("select").selectOption({ label: "Cuffie (Realtek Audio)" });
  await p.keyboard.press("t");
  await wait(p, 1600);
  await p.mouse.move(5, 5);
  await crop(p, "prove-file", [p.getByText("Suona insieme").or(p.getByText("Pausa insieme")).first(), cards.nth(0), cards.nth(1), cards.nth(2), ".df-outputs"], 10);
  const spotify = p.locator(".df-source:not(.df-source--file)").first();
  await spotify.scrollIntoViewIfNeeded();
  await p.locator(".df-rh").evaluate((el) => (el.scrollTop = 9999)).catch(() => {});
  await wait(p);
  await crop(p, "prove-spotify", [spotify], 8);
});

// 9. The Console.
group(["console-"], async () => {
  const p = await app.open({ width: 1240, height: 760 });
  await p.getByRole("radio", { name: "Console" }).or(p.getByRole("button", { name: "Console" })).or(p.getByRole("tab", { name: "Console" })).first().click();
  await wait(p, 600);
  const line = (n) => p.locator(".df-crow").nth(n - 1);
  await line(1).getByRole("button", { name: "Carica sul deck A" }).click();
  await line(2).getByRole("button", { name: "Carica sul deck B" }).click();
  await wait(p, 600);
  await p.keyboard.press("a");
  await p.keyboard.press("ArrowLeft");
  await wait(p, 200);
  await p.evaluate(() => window.__native.decks.console.send({ op: "seek", deck: 0, sec: 72 }));
  await p.evaluate(() => window.__native.decks.console.send({ op: "cross", value: -1 }));
  await wait(p, 900);
  await p.mouse.move(5, 5);
  await p.evaluate(() => document.activeElement?.blur());
  await save("console-due-deck", await p.screenshot(), 1880);
  await p.keyboard.press("x");
  await wait(p, 1900);
  await crop(p, "console-crossfader", [".df-crossbox"], 8);
});

// 10. Volume, cuts, loop.
const STORM = 5;
const openRow = async (p, n) => {
  await row(p, n).scrollIntoViewIfNeeded();
  await row(p, n).locator(".df-chev").click();
  await wait(p);
  await row(p, n).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await wait(p);
  await p.mouse.move(5, 5);
};
const openEditor = async (p, n) => {
  await openRow(p, n);
  await button(row(p, n), "Modifica").click();
  await wait(p, 600);
};
group(["volume-"], async () => {
  const p = await app.open({ ...SMALL });
  await openRow(p, STORM);
  await crop(p, "volume-pannello", [row(p, STORM)], 6);
  const q = await app.open({ width: 1024, height: 780, tracks: withChanges({ [STORM]: { inSec: 24, outSec: 150 } }) });
  await openEditor(q, STORM);
  await crop(q, "volume-tagli", ["[role=dialog]"], 0);
});

// 11. The character of a sound.
group(["carattere-"], async () => {
  const p = await app.open({ ...SMALL });
  await button(row(p, 1), /^EQ/).click();
  await wait(p);
  await p.getByRole("button", { name: "Stanza accanto" }).click();
  await wait(p);
  await p.mouse.move(5, 690);
  await crop(p, "carattere-pannello", [p.getByText("Trascina i punti:"), p.getByRole("button", { name: "Normale" }), p.getByRole("button", { name: "Vecchia radio" })], 14);
});

// 12. Refining.
group(["rifinire-"], async () => {
  const tracks = withChanges({ [STORM]: { envelope: [{ t: 0, v: 0 }, { t: 12, v: 0.9 }, { t: 70, v: 0.9 }, { t: 84, v: 0.35 }, { t: 150, v: 0.35 }, { t: 165, v: 0.9 }], panEnvelope: [{ t: 20, v: -0.8 }, { t: 180, v: 0.8 }], markers: [35.4, 89.4] } });
  const p = await app.open({ width: 1024, height: 780, tracks });
  await openEditor(p, STORM);
  await p.locator("[role=dialog]").getByRole("button", { name: "Modifica" }).nth(1).click();
  await wait(p);
  await p.mouse.move(5, 5);
  await crop(p, "rifinire-curva", ["[role=dialog]"], 0);
  const q = await app.open({ width: 1024, height: 780, tracks: withChanges({ [STORM]: { loopOn: true, loop: { inSec: 50, outSec: 112 } } }) });
  await openEditor(q, STORM);
  await q.locator("[role=dialog]").getByRole("button", { name: "Modifica" }).nth(2).click();
  await wait(q);
  await q.mouse.move(5, 5);
  await crop(q, "rifinire-loop", ["[role=dialog]"], 0);
});

// 13. Versions.
group(["versioni"], async () => {
  const day = (d, h, m) => Date.UTC(2027, 1, d, h - 1, m);
  const list = (n, kind, note) => cueList(TRACKS.slice(0, n), { versionKind: kind, versionNote: note });
  const versions = [
    ["2027-02-20_224500.diaframma", list(7, "named", "Dopo la prova generale"), day(20, 22, 45)],
    ["2027-02-20_183000_auto.diaframma", list(7, "auto", "Prima del primo salvataggio di questa sessione"), day(20, 18, 30)],
    ["2027-02-12_231000.diaframma", list(6, "named", "Con il temporale più lungo"), day(12, 23, 10)],
    ["2027-02-03_220500.diaframma", list(4, "named", "Prima versione completa"), day(3, 22, 5)],
  ];
  const p = await app.open({ ...SMALL, versions });
  await p.getByRole("button", { name: "File" }).first().click();
  await p.getByText("Versioni…").click();
  await wait(p, 600);
  await crop(p, "versioni", ["[role=dialog]"], 0);
});

// Four groups at a time.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next; (next = todo.shift()); ) {
      try {
        await next[1]();
      } catch (e) {
        console.error(`FAILED ${next[0]}: ${e.message}`);
        process.exitCode = 1;
      }
    }
  }),
);
await app.close();
