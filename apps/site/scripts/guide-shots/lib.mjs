// The app in a browser with the example show, ready to be used and photographed.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
export const APP = join(here, "../../../diaframma");
const CHROMIUM = process.env.CHROMIUM ?? "/opt/pw-browsers/chromium";

const FILE = (name, more = {}) => ({ id: name, file: { path: `C:\\Spettacoli\\Antigone\\${name}`, name }, ...more });
/** The cue list of the guide. */
export const TRACKS = [
  FILE("Ingresso del coro.mp3"),
  FILE("Vento sulla pianura.wav"),
  FILE("Tamburi di guerra.wav"),
  FILE("Porta del palazzo.wav"),
  FILE("Temporale su Tebe.wav"),
  FILE("Lamento di Antigone.mp3"),
  FILE("Flauto dei saluti.mp3"),
];
export const cueList = (tracks, extra = {}) => JSON.stringify({ format: "diaframma.cuelist", formatVersion: 3, app: { name: "Diaframma", version: "0.4.0" }, ...extra, tracks });
/** The list with some tracks changed: `{ 2: { loopOn: true } }` changes track 2. */
export const withChanges = (changes, list = TRACKS) => list.map((t, i) => ({ ...t, ...changes[i + 1] }));

export async function startApp() {
  const server = spawn(process.execPath, [join(APP, "node_modules/vite/bin/vite.js"), "--port", "1429", "--logLevel", "error"], { cwd: APP, stdio: ["ignore", "inherit", "inherit"] });
  for (let i = 0; i < 100 && !(await fetch("http://localhost:1429/").catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100));
  const browser = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
  const native = `/@fs${join(here, "fake-native.ts")}`;
  return {
    browser,
    async open({ tracks = TRACKS, settings = {}, versions = [], width = 1280, height = 800, empty = false, scale = 2 } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: "it-IT", timezoneId: "Europe/Rome", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36" });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      page.on("pageerror", (e) => console.error("page:", e.message));
      await page.addInitScript((s) => (window.__start = s), { settings, versions, cueList: empty ? undefined : cueList(tracks) });
      await page.route("http://localhost:1429/", async (route) => {
        const answer = await route.fetch();
        const html = (await answer.text()).replace(/(<script type="module" src="\/src\/main)/, `<script type="module" src="${native}"></script>$1`);
        await route.fulfill({ response: answer, body: html });
      });
      await page.goto("http://localhost:1429/");
      await page.locator(".ts-app").waitFor();
      await page.waitForTimeout(900);
      return page;
    },
    async close() {
      await browser.close();
      server.kill();
    },
  };
}
