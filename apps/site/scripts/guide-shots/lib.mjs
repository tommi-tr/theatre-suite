// What the pictures of every guide need: the app in a browser, the cropping, the saving.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("astro/package.json"))("sharp");
const here = dirname(fileURLToPath(import.meta.url));
const CHROMIUM = process.env.CHROMIUM ?? "/opt/pw-browsers/chromium";

export const wait = (page, ms = 350) => page.waitForTimeout(ms);

/** A port nobody uses: two guides can take their pictures at the same time. */
const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/** Starts the real interface of an app (`apps/<name>`), without changing it. */
export async function startApp(name) {
  const dir = join(here, "../../..", name);
  const url = `http://localhost:${await freePort()}/`;
  const server = spawn(process.execPath, [join(dir, "node_modules/vite/bin/vite.js"), "--port", new URL(url).port, "--strictPort", "--logLevel", "error"], { cwd: dir, stdio: ["ignore", "inherit", "inherit"] });
  for (let i = 0; i < 100 && server.exitCode === null && !(await fetch(url).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100));
  if (server.exitCode !== null) throw new Error(`${name} does not start: run "pnpm install" first.`);
  const browser = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
  return {
    browser,
    /** The folder of the app. */
    dir,
    /**
     * A new window of the app, ready to be used.
     * - `path`: the address; `/?demo` opens the example show of the apps that have one.
     * - `native`: a script that stands in for the Rust side (absolute path), loaded before the app.
     * - `start`: what that script finds in `window.__start`.
     * - `ready`: what must be on the screen before going on.
     */
    async open({ path = "/?demo", native, start, width = 1280, height = 800, scale = 2, ready = ".ts-app" } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: "it-IT", timezoneId: "Europe/Rome", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36" });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      page.on("pageerror", (e) => console.error("page:", e.message));
      if (start) await page.addInitScript((s) => (window.__start = s), start);
      if (native)
        await page.route((u) => u.origin === new URL(url).origin && u.pathname === "/", async (route) => {
          const answer = await route.fetch();
          const html = (await answer.text()).replace(/(<script type="module" src="\/src\/main)/, `<script type="module" src="/@fs${native}"></script>$1`);
          await route.fulfill({ response: answer, body: html });
        });
      await page.goto(new URL(path, url).href);
      await page.locator(ready).first().waitFor();
      await wait(page, 900);
      return page;
    },
    async close() {
      await browser.close();
      server.kill();
    },
  };
}

/** Saves the pictures in `public/guide/<app>/`, only the ones that `wants` accepts. */
export function album(app, wants) {
  const out = join(here, "../../public/guide", app);
  mkdirSync(out, { recursive: true });
  const save = async (name, png, width) => {
    if (!wants([name])) return;
    let image = sharp(png);
    if (width) image = image.resize({ width });
    await image.webp({ quality: 86 }).toFile(join(out, `${name}.webp`));
    console.log(name);
  };
  /** The part of the window that holds these elements, with a little air around. */
  const crop = async (page, name, parts, pad = 10) => {
    const boxes = [];
    for (const part of parts) boxes.push(await (typeof part === "string" ? page.locator(part).first() : part).boundingBox());
    await page.evaluate(() => document.activeElement?.blur());
    const view = page.viewportSize();
    const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
    const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
    const right = Math.min(view.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
    const bottom = Math.min(view.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
    await save(name, await page.screenshot({ clip: { x, y, width: right - x, height: bottom - y } }));
  };
  return { save, crop };
}
