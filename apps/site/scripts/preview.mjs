// Shows the built site on this computer the way Vercel will: the pages from .vercel/output/static,
// the addresses under /api/ from the same function that runs online. (`astro preview` cannot do it
// with the Vercel adapter.) The online rehearsals are kept in a file, .data/preview.json, unless
// DATABASE_URL is set.
//   node scripts/preview.mjs [--port 1426]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../.vercel/output/", import.meta.url));
const at = process.argv.indexOf("--port");
const port = at > 0 ? Number(process.argv[at + 1]) : 1426;
process.env.REHEARSALS_FILE ||= fileURLToPath(new URL("../.data/preview.json", import.meta.url));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
};

const { routes } = JSON.parse(await readFile(join(root, "config.json"), "utf8"));
// Where the entry is depends on the libraries it carries: the configuration for Vercel says it.
const functionDir = join(root, "functions/_render.func");
const { handler } = JSON.parse(await readFile(join(functionDir, ".vc-config.json"), "utf8"));
const render = (await import(pathToFileURL(join(functionDir, handler)).href)).default;

async function file(pathname) {
  const path = normalize(join(root, "static", decodeURIComponent(pathname)));
  if (!path.startsWith(join(root, "static"))) return null;
  for (const p of [path, join(path, "index.html")]) {
    try {
      return { body: await readFile(p), type: TYPES[extname(p)] ?? "application/octet-stream" };
    } catch {
      // Not a file: next guess.
    }
  }
  return null;
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    // vercel.json: `trailingSlash: true`.
    if (!url.pathname.endsWith("/") && !extname(url.pathname)) {
      res.writeHead(308, { Location: `${url.pathname}/${url.search}` }).end();
      return;
    }
    const found = await file(url.pathname);
    if (found) {
      res.writeHead(200, { "Content-Type": found.type }).end(found.body);
      return;
    }
    const route = routes.find((r) => r.dest && new RegExp(r.src).test(url.pathname));
    if (route?.dest === "_render") {
      const body = ["GET", "HEAD"].includes(req.method) ? undefined : req;
      const headers = new Headers(Object.entries(req.headers).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
      headers.set("x-forwarded-for", req.socket.remoteAddress ?? "");
      const answer = await render.fetch(new Request(url, { method: req.method, headers, body, duplex: "half" }));
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      res.end(Buffer.from(await answer.arrayBuffer()));
      return;
    }
    res.writeHead(404, { "Content-Type": TYPES[".html"] }).end((await file("/404.html"))?.body);
  } catch (e) {
    console.error(e);
    res.writeHead(500).end();
  }
}).listen(port, () => console.log(`http://localhost:${port}/`));
