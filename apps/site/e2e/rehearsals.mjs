// The online rehearsals from beginning to end, on the built site (`pnpm build` first): a director on
// a computer, two actors on their phones, in Italian and in English.
//   node e2e/rehearsals.mjs
// CHROME=/path/to/chrome to choose the browser (otherwise the installed Google Chrome).
// SHOTS=/some/folder to keep pictures of every step.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { strings } from "../src/prove/strings.ts";

const PORT = 1437;
const base = `http://localhost:${PORT}`;
const folder = await mkdtemp(join(tmpdir(), "prove-"));
const store = join(folder, "store.json");
const server = spawn(process.execPath, [fileURLToPath(new URL("../scripts/preview.mjs", import.meta.url)), "--port", String(PORT)], { env: { ...process.env, REHEARSALS_FILE: store }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok, no) => (server.stdout.once("data", ok), server.once("exit", () => no(new Error("The preview did not start.")))));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });

const day = (n) => new Date(Date.UTC(...((d) => [d.getFullYear(), d.getMonth(), d.getDate() + n])(new Date()))).toISOString().slice(0, 10);
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });

/** A small script with a line that must never leave the computer. */
const SECRET = "A line nobody online may read";
function script(lang) {
  const names = ["Mirandolina", "Cavaliere", "Marchese", "Conte", "Fabrizio", "Ortensia", "Dejanira", "Servitore"];
  const scene = (id, title, who) => [{ type: "scene", attrs: { id, title } }, ...who.map((i) => ({ type: "speech", attrs: { speaker: `c${i}` }, content: [{ type: "text", text: `${SECRET}. `.repeat(6 + i * 3) }] }))];
  const it = lang === "it";
  return JSON.stringify({
    format: "bardo",
    formatVersion: 1,
    data: { meta: { title: "La locandiera" }, characters: names.map((name, i) => ({ id: `c${i}`, name })) },
    content: [
      { type: "act", attrs: { title: "" } },
      ...scene("s1", it ? "Il Marchese e il Conte" : "The Marquis and the Count", [2, 3]),
      ...scene("s2", it ? "Il Cavaliere si lamenta" : "The Knight complains", [1, 2, 3]),
      ...scene("s3", it ? "La padrona di casa" : "The mistress of the inn", [0, 1, 2, 3]),
      { type: "act", attrs: { title: "" } },
      ...scene("s4", it ? "Il pranzo" : "The dinner", [0, 1, 7]),
      ...scene("s5", it ? "Le due comiche" : "The two actresses", [3, 5, 6]),
      { type: "act", attrs: { title: "" } },
      ...scene("s6", it ? "Il ferro da stiro" : "The iron", [0, 1, 4]),
      ...scene("s7", it ? "Finale" : "Finale", [0, 1, 2, 3, 4]),
    ],
  });
}

/** The page needs a moment to draw: waits until there are `n`. */
async function count(locator, n) {
  for (let i = 0; i < 60 && (await locator.count()) !== n; i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(await locator.count(), n);
}

const problems = [];
function watch(page, who) {
  page.on("pageerror", (e) => problems.push(`${who}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/status of 4\d\d/.test(m.text()) && problems.push(`${who}: ${m.text()}`));
  page.on("request", (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) problems.push(`${who}: asked ${r.url()}`);
    if (/\/[oap][A-Za-z0-9]{34}/.test(r.url())) problems.push(`${who}: a key in the address of a request`);
  });
}

async function scenario(lang) {
  const t = strings(lang);
  const root = lang === "en" ? "/en" : "";
  const shot = async (page, name, full = false) => shots && page.screenshot({ path: join(shots, `${lang}-${name}.png`), fullPage: full });
  const wide = async (page, where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where}: the page scrolls sideways`);
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: lang === "it" ? "it-IT" : "en-GB", timezoneId: "Europe/Rome" };
  const saved = (page) => page.locator(".pv-save--saved").waitFor();

  // --- The director opens a session.
  const desk = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: phone.locale, timezoneId: "Europe/Rome", permissions: ["clipboard-read", "clipboard-write"] });
  const o = await desk.newPage();
  watch(o, `${lang} director`);
  await o.goto(`${base}${root}/prove/`);
  await o.getByLabel(t.cTitle).fill("La locandiera");
  await o.getByLabel(t.cYou).fill("Livia");
  await o.getByLabel(t.cNote).fill(lang === "it" ? "Portate il copione. Il debutto è a fine mese." : "Bring your script. We open at the end of the month.");
  await shot(o, "home-desktop", true);
  await o.getByRole("button", { name: t.cGo }).click();
  await o.waitForURL(/organizza\/#o/);
  // Nothing can be used until the link is somewhere safe; reloading does not skip it.
  await o.getByRole("heading", { name: t.keepTitle }).waitFor();
  await count(o.getByRole("tab"), 0);
  assert.ok(await o.getByRole("button", { name: t.keepDone }).isDisabled());
  o.once("dialog", (d) => d.accept());
  await o.reload();
  await o.getByRole("heading", { name: t.keepTitle }).waitFor();
  await shot(o, "organiser-new");
  const [kfile] = await Promise.all([o.waitForEvent("download"), o.getByRole("button", { name: t.keepFile }).click()]);
  assert.ok((await readFile(await kfile.path(), "utf8")).includes(o.url()));
  await o.getByRole("button", { name: t.copyLink }).click();
  await o.getByText(t.keepAfterCopy).waitFor();
  assert.equal(await o.evaluate(() => navigator.clipboard.readText()), o.url());
  await o.getByRole("button", { name: t.keepDone }).click();
  await o.getByRole("heading", { name: "La locandiera" }).waitFor();
  await count(o.getByText(t.keepTitle), 0);

  // --- Dates: a series, then a single one.
  const tap = async (d) => {
    const cell = o.locator(`[data-day="${d}"]`);
    const first = await o.locator("[data-day]").first().getAttribute("data-day");
    if (!(await cell.count())) await o.getByRole("button", { name: d < first ? t.dPrev : t.dNext }).click();
    await cell.click();
  };
  const evenings = Array.from({ length: 21 }, (_, i) => day(i + 3)).filter((d) => [2, 4].includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
  for (const d of evenings) await tap(d);
  await o.getByLabel(t.dPlace).fill(lang === "it" ? "Sala prove" : "Rehearsal room");
  await o.getByRole("button", { name: t.dAddMany(6) }).click();
  // The name of a weekday takes all of them, and a second tap leaves them.
  const tuesdays = o.locator(".pv-cal th button").nth(1);
  await o.getByRole("button", { name: t.dNext }).click();
  await tuesdays.click();
  assert.ok((await o.locator('.pv-cal [aria-pressed="true"]').count()) >= 4);
  await tuesdays.click();
  await count(o.locator('.pv-cal [aria-pressed="true"]'), 0);
  await o.getByRole("button", { name: t.dPrev }).click();
  await tap(day(26));
  await o.getByLabel(t.dStart, { exact: true }).fill("15:00");
  await o.getByLabel(t.dEnd, { exact: true }).fill("19:00");
  await o.getByLabel(t.dNote).fill(lang === "it" ? "Prova generale" : "Dress rehearsal");
  await o.getByRole("button", { name: t.dAddMany(1) }).click();
  await count(o.locator(".pv-date"), 7);
  await saved(o);
  await shot(o, "dates-desktop", true);

  // --- Scenes from the script: only the names may leave the computer.
  await o.getByRole("tab", { name: t.tabScenes }).click();
  await shot(o, "scenes-empty");
  await o.locator('input[type="file"]').setInputFiles({ name: "La locandiera.bardo", mimeType: "application/json", buffer: Buffer.from(script(lang)) });
  await o.getByRole("button", { name: /Mirandolina$/ }).first().waitFor();
  await saved(o);
  const kept = await readFile(store, "utf8");
  assert.ok(kept.includes("Mirandolina"), "the names of the characters are kept");
  assert.ok(!kept.includes(SECRET), "the text of the play is never sent");
  // The keyboard moves in the table and changes a cell.
  const cell = o.locator('[data-cell="0,0"]');
  await cell.focus();
  await o.keyboard.press("ArrowDown");
  await o.keyboard.press("ArrowRight");
  assert.equal(await o.evaluate(() => document.activeElement.dataset.cell), "1,1");

  // --- The invitation.
  await o.getByRole("button", { name: t.invite }).click();
  await shot(o, "invite-desktop");
  await o.getByRole("button", { name: t.copyText }).click();
  const message = await o.evaluate(() => navigator.clipboard.readText());
  const link = message.match(/http\S+#a\w{34}/)?.[0];
  assert.ok(link, "the message holds the link for the actors");
  assert.ok(!/#o\w{34}/.test(message), "the message never holds the director's link");
  await o.keyboard.press("Escape");

  // --- Two actors answer at the same moment, each from their phone.
  const actor = async (name, roles, answers, note) => {
    const context = await browser.newContext(phone);
    const page = await context.newPage();
    watch(page, `${lang} ${name}`);
    await page.goto(link);
    await page.getByText(t.tRoles).first().waitFor();
    if (name === "Anna") await shot(page, "actor-first-phone", true);
    for (const r of roles) await page.locator(".pv-pick label", { hasText: r }).click();
    const asks = page.locator(".pv-ask");
    for (const [i, a] of answers.entries()) await asks.nth(i).locator(`.pv-reply .is-${a}`).click();
    if (note) {
      await asks.nth(1).getByRole("button", { name: new RegExp(`^${t.tAddNote}`) }).click();
      await asks.nth(1).locator(".pv-ask__note").fill(note);
      await asks.nth(1).locator(".pv-ask__note").press("Enter");
    }
    await page.getByText(t.tAllDone).waitFor();
    await saved(page);
    await wide(page, name);
    // Nobody was asked for a name: the character is the name, until one prefers another.
    await page.locator(".pv-about b", { hasText: roles[0] }).waitFor();
    await page.getByRole("button", { name: t.tRename }).click();
    await page.locator("dialog").getByLabel(t.tNick).fill(name);
    await page.locator("dialog").getByRole("button", { name: t.save }).click();
    await page.locator(".pv-about b", { hasText: name }).waitFor();
    return page;
  };
  const [anna, bruno] = await Promise.all([
    actor("Anna", ["Mirandolina"], ["yes", "maybe", "yes", "no", "yes", "yes", "yes"], lang === "it" ? "Arrivo alle 21:30" : "I get there at 9:30"),
    actor("Bruno", ["Cavaliere"], ["yes", "yes", "no", "yes", "yes", "maybe", "yes"], ""),
  ]);
  await shot(anna, "actor-answers-phone", true);
  // One actor does not see the others.
  await count(bruno.getByText("Anna"), 0);

  // Dates first, then a character somebody already has: a nickname is needed, on the same page.
  const nina = await (await browser.newContext(phone)).newPage();
  watch(nina, `${lang} Nina`);
  await nina.goto(link);
  await nina.locator(".pv-ask").nth(0).locator(".pv-reply .is-yes").click();
  await nina.getByText(t.tNeedWho).waitFor();
  await nina.locator(".pv-pick label", { hasText: "Mirandolina" }).click();
  await nina.getByText(t.tNickTaken).waitFor();
  await shot(nina, "actor-nick-phone", true);
  await nina.getByLabel(t.tNick).fill("anna");
  await nina.getByRole("button", { name: t.tContinue }).click();
  await nina.getByText(t.tNickUsed).waitFor();
  await nina.getByLabel(t.tNick).fill("Nina");
  await nina.getByRole("button", { name: t.tContinue }).click();
  await nina.locator(".pv-about b", { hasText: "Nina" }).waitFor();
  await saved(nina);
  await wide(nina, "Nina");

  // The page opened again on the same phone knows who it is.
  await anna.goto("about:blank");
  await anna.goto(link);
  await anna.getByText(t.tAllDone).waitFor();
  await count(anna.locator(".pv-nick"), 0);
  await anna.locator(".pv-about b", { hasText: "Anna" }).waitFor();

  // The rest of the company answers through the same door the pages use.
  const call = async (method, token, body, what = "people") => {
    const r = await fetch(`${base}/api/prove/${what}/`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const door = link.split("#")[1];
  const first = (await call("GET", door, undefined, "session")).body.view;
  const role = (name) => first.characters.find((c) => c.name === name).id;
  const company = [
    ["Carlo", ["Marchese"], "ynyyymy"],
    ["Dina", ["Conte"], "yyymyyy"],
    ["Ettore", ["Fabrizio", "Servitore"], "nyyyymy"],
    ["Franca", ["Ortensia"], "yynyy"],
    ["Gino", ["Dejanira"], ""],
  ];
  for (const [name, roles, marks] of company) {
    const token = (await call("POST", door, { name })).body.token;
    const answers = Object.fromEntries([...marks].map((m, i) => [first.dates[i].id, { state: { y: "yes", m: "maybe", n: "no" }[m], note: "" }]));
    assert.equal((await call("PATCH", token, { roles: roles.map(role), answers })).status, 200);
  }

  // --- The director edits a cell while the answers arrive: nothing is lost.
  await cell.click();
  await saved(o);
  await o.getByRole("tab", { name: t.tabScenes }).focus();
  await o.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await o.locator(".pv-chip", { hasText: "Anna" }).waitFor({ timeout: 40_000 });
  await cell.click();
  await cell.click();
  await saved(o);
  await shot(o, "scenes-desktop", true);
  await o.getByRole("tab", { name: t.tabAnswers }).click();
  await count(o.locator(".pv-grid__p"), 8);
  await count(o.locator(".pv-cell__note"), 1);
  await o.locator(".pv-more").first().click();
  await shot(o, "answers-desktop", true);
  await o.getByRole("button", { name: t.aReminder }).click();
  const reminder = await o.locator("dialog pre").textContent();
  assert.ok(reminder.includes("Gino") && reminder.includes("Franca") && !reminder.includes("Anna"));
  await o.keyboard.press("Escape");

  // --- The plan.
  await o.getByRole("tab", { name: t.tabPlan }).click();
  await o.getByRole("button", { name: t.pPropose }).click();
  await o.locator(".pv-placed li").nth(4).waitFor();
  // By hand: with the menu, then dragging, then off again.
  const last = o.locator(".pv-pdate").last();
  const before = await last.locator(".pv-placed li").count();
  await last.locator("select").selectOption({ index: 1 });
  await count(last.locator(".pv-placed li"), before + 1);
  const names = await last.locator(".pv-placed b").allTextContents();
  const free = o.locator(".pv-pool li").filter({ hasNotText: new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")) }).first();
  await free.hover();
  await o.mouse.down();
  await o.mouse.move(600, 300, { steps: 5 });
  await last.hover();
  await last.hover();
  await o.mouse.up();
  await count(last.locator(".pv-placed li"), before + 2);
  await last.getByRole("button", { name: new RegExp(`^${t.pTakeOff}`) }).last().click();
  await count(last.locator(".pv-placed li"), before + 1);
  const second = o.locator(".pv-pdate").nth(1);
  await second.getByRole("button", { name: t.pCancelDate }).click();
  await o.locator(".pv-pdate").first().getByRole("button", { name: t.pConfirm }).click();
  await o.getByText(t.pDraft).waitFor();
  await shot(o, "plan-desktop", true);

  // Until it is published the actors see nothing of it.
  await saved(o);
  assert.ok((await call("GET", door, undefined, "session")).body.view.dates.every((d) => d.status === "open" && !d.scenes.length));
  await o.getByRole("button", { name: t.pPublish }).click();
  await shot(o, "publish-desktop");
  await o.locator("dialog").getByRole("button", { name: t.pPublish }).click();
  await o.getByRole("heading", { name: t.pPublishedNow }).waitFor();
  const plan = await o.locator("dialog pre").textContent();
  assert.ok(plan.includes("La locandiera") && plan.includes(link));
  await shot(o, "published-desktop");
  await o.getByRole("button", { name: t.done }).click();
  const [ics] = await Promise.all([o.waitForEvent("download"), o.getByRole("button", { name: t.pIcs }).click()]);
  assert.match(await readFile(await ics.path(), "utf8"), /^BEGIN:VCALENDAR[\s\S]+BEGIN:VEVENT[\s\S]+END:VCALENDAR/);
  if (shots) {
    await o.emulateMedia({ media: "print" });
    await shot(o, "print");
    await o.emulateMedia({ media: null });
  }

  // --- Anna finds her rehearsals and changes her mind.
  await anna.reload();
  await anna.getByRole("heading", { name: t.tMine }).waitFor();
  assert.ok((await anna.getByText(t.tCalled).count()) >= 1);
  await count(anna.locator(".pv-mines .is-cancelled"), 1);
  await shot(anna, "actor-plan-phone", true);
  await shot(anna, "actor-plan-phone-top");
  const [mine] = await Promise.all([anna.waitForEvent("download"), anna.getByRole("button", { name: t.tAllCalendar }).click()]);
  assert.match(await readFile(await mine.path(), "utf8"), /BEGIN:VEVENT/);
  await anna.locator(".pv-ask").first().locator(".pv-reply .is-no").click();
  await saved(anna);
  await o.getByRole("tab", { name: t.tabAnswers }).click();
  await o.reload();
  await o.getByRole("tab", { name: t.tabAnswers }).click();
  await o.locator(".pv-cell--no").first().waitFor();

  // --- The phone of the director, and a wide check of every part.
  const small = await browser.newContext(phone);
  const m = await small.newPage();
  watch(m, `${lang} director's phone`);
  await m.goto(`${base}${root}/prove/`);
  await wide(m, "presentation");
  await shot(m, "home-phone", true);
  await m.goto(o.url());
  for (const [tab, name] of [[t.tabDates, "dates"], [t.tabScenes, "scenes"], [t.tabAnswers, "answers"], [t.tabPlan, "plan"]]) {
    await m.getByRole("tab", { name: tab }).click();
    await wide(m, `${name} on the phone`);
    await shot(m, `${name}-phone`, true);
  }

  // --- Bruno deletes his answers; then the director deletes everything.
  await bruno.getByRole("button", { name: t.tDelete }).click();
  await bruno.getByRole("button", { name: t.tDeleteYes }).click();
  await bruno.getByText(t.tDeleted).waitFor();
  assert.ok(!(await readFile(store, "utf8")).includes("Bruno"), "nothing of Bruno is left");
  await o.getByRole("button", { name: t.settings }).click();
  await shot(o, "settings-desktop");
  await o.getByRole("button", { name: t.sDelete }).click();
  await o.getByRole("button", { name: t.sDeleteYes }).click();
  await o.getByText(t.sDeleted).waitFor();
  assert.ok(!(await readFile(store, "utf8")).includes("Anna"), "nothing of the session is left");
  await anna.reload();
  await anna.getByText(t.goneTitle).waitFor();
  await shot(anna, "gone-phone");

  // --- The example: ten people, and not a single request to the server.
  const asked = [];
  const x = await (await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: phone.locale })).newPage();
  watch(x, `${lang} example`);
  x.on("request", (r) => r.url().includes("/api/") && asked.push(r.url()));
  await x.goto(`${base}${root}/prove/esempio/`);
  await count(x.locator(".pv-grid__p"), 10);
  await shot(x, "example-answers", true);
  await x.locator(".pv-more").first().click();
  await x.locator(".pv-dayscenes").waitFor();
  await x.getByRole("tab", { name: t.tabPlan }).click();
  await x.getByRole("button", { name: t.pPropose }).click();
  await x.locator(".pv-placed li").nth(4).waitFor();
  await shot(x, "example-plan", true);
  await x.getByText(t.xActor, { exact: true }).click();
  await x.locator(".pv-pick label", { hasText: t.tNoRole }).click();
  await x.getByLabel(t.tNick).fill("Zoe");
  await x.locator(".pv-ask").first().locator(".pv-reply .is-yes").click();
  await x.locator(".pv-about b", { hasText: "Zoe" }).waitFor();
  await shot(x, "example-actor", true);
  await x.getByText(t.xOrganiser, { exact: true }).click();
  await count(x.locator(".pv-grid__p"), 11);
  assert.deepEqual(asked, []);
  const xp = await (await browser.newContext(phone)).newPage();
  await xp.goto(`${base}${root}/prove/esempio/`);
  await xp.locator(".pv-grid").waitFor();
  await wide(xp, "example on the phone");
  await shot(xp, "example-answers-phone", true);
  await xp.getByRole("tab", { name: t.tabDates }).click();
  await shot(xp, "example-dates-phone", true);
  await xp.getByText(t.xActor, { exact: true }).click();
  await xp.locator(".pv-ask").first().waitFor();
  await wide(xp, "example actor on the phone");
  await shot(xp, "example-actor-phone", true);
  for (const c of browser.contexts()) await c.close();
  console.log(`${lang}: ok`);
}

let failed = false;
try {
  await scenario("it");
  await scenario("en");
  assert.deepEqual(problems, []);
} catch (e) {
  failed = true;
  console.error(e);
  if (problems.length) console.error(problems);
  if (shots) for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: join(shots, `failed-${i}.png`) }).catch(() => {});
} finally {
  await browser.close();
  server.kill();
  await rm(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
