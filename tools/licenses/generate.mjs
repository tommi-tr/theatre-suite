// Writes the list of the third-party parts of each app and of the site, with copyright notices and licences:
//   apps/<app>/src-tauri/licenses/third-party.txt   installed with the app, and shown by Settings → Licences
//   apps/site/src/data/licenses/<app|site>.txt      published by the site
// It reads the dependencies really used (Windows and macOS, never the tools that only build), plus manual.mjs.
// Usage: node tools/licenses/generate.mjs [--check]
//   --check changes nothing, and fails if a list is not up to date
// Both fail if a licence is not accepted, or if a part has no licence text. Needs `pnpm install` and cargo.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { choose, covered } from "./spdx.mjs";
import { ACCEPTED, CRATE_TEXTS, FILES, MANUAL, NOT_SHIPPED, NPM_TEXTS, PDFJS_REPLACED, SEPARATE, SITE, WAITING } from "./manual.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const texts = fileURLToPath(new URL("texts/", import.meta.url));
const check = process.argv.includes("--check");
const TARGETS = ["x86_64-pc-windows-msvc", "aarch64-apple-darwin", "x86_64-apple-darwin"];
const PRODUCTS = { launcher: "Theatre Suite", bardo: "Bardo", cue: "Cue", video: "Video", diaframma: "Diaframma", granvelo: "Granvelo", site: "the Theatre Suite website" };

const problems = new Set();
const waiting = new Set();
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] });
const read = (path) => readFileSync(path, "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/[ \t\f]+$/gm, "").replace(/^\n+|\s+$/g, "");

/** The licence files of a package that go with the licences chosen, and any notice beside them. */
function licenceFiles(dir, ids) {
  const all = readdirSync(dir).filter((f) => /^(licen[sc]e|copying|copyright|notice|unlicense)/i.test(f) && !/\.(spdx|html|rs|js)$/i.test(f)).sort();
  const general = all.filter((f) => /^(licen[sc]e|copying)(\.(md|txt))?$/i.test(f));
  const word = { MIT: /mit(?!-?0)/i, "MIT-0": /mit-?0/i, ISC: /isc/i, Zlib: /zlib/i, Unlicense: /unlicense/i, "BSL-1.0": /bsl|boost/i, "CC0-1.0": /cc0/i, "0BSD": /0bsd/i };
  const out = new Set(all.filter((f) => /^(copyright|notice)|third-party|boringssl|other|libm|whatwg/i.test(f)));
  for (const id of ids) {
    const re = word[id] ?? new RegExp(id.split("-")[0], "i");
    const own = all.filter((f) => re.test(f.replace(/^licen[sc]e/i, "")) && !out.has(f));
    for (const f of own.length ? own : general) out.add(f);
  }
  return (out.size ? [...out] : all).sort().map((f) => join(dir, f));
}

/** A GPL work must be a file installed beside the app, and nothing in the code of the app may build it in. */
function separate(name, { app, folder }) {
  const native = `apps/${app}/src-tauri`;
  const resources = JSON.parse(readFileSync(join(root, native, "tauri.conf.json"), "utf8")).bundle.resources ?? {};
  if (!resources[folder]) problems.add(`${name}: ${folder} must be in the resources of ${native}/tauri.conf.json`);
  for (const f of run("git", ["ls-files", `${native}/src`]).split("\n").filter((x) => x.endsWith(".rs")))
    if (/include_(str|bytes|dir)!\([^)]*dictionaries/.test(readFileSync(join(root, f), "utf8"))) problems.add(`${f}: builds ${folder} into the program (${name} must stay a separate file)`);
}

/** One part: what it is, under which licence we use it, where it comes from, its texts. */
function part({ name, version = "", license, url, note, files }) {
  const label = version ? `${name} ${version}` : name;
  const chosen = choose(license, ACCEPTED);
  if (!chosen) {
    if (SEPARATE[name]?.license === license) separate(name, SEPARATE[name]);
    else if (WAITING[name] && WAITING[name] === license) waiting.add(`${name}: ${license}`);
    else problems.add(`${label}: licence not accepted: ${license || "none declared"}`);
  }
  const list = files(chosen ?? []);
  if (!list.length) problems.add(`${label} (${license}): no licence text, add it to tools/licenses/manual.mjs`);
  return { label, license: chosen ? chosen.join(" AND ") : license, url, note, texts: list.map(read) };
}

const metadata = JSON.parse(run("cargo", ["metadata", "--locked", "--format-version", "1"]));
const crates = new Map(metadata.packages.filter((p) => p.source).map((p) => [`${p.name} ${p.version}`, p]));

function rustParts(app) {
  const used = new Set();
  for (const target of TARGETS)
    for (const line of run("cargo", ["tree", "--locked", "-p", app, "--target", target, "-e", "normal", "--prefix", "none", "-f", "{p}"]).split("\n")) {
      const m = /^(\S+) v(\S+)/.exec(line);
      if (m) used.add(`${m[1]} ${m[2]}`);
    }
  return [...used].filter((id) => crates.has(id)).map((id) => {
    const p = crates.get(id);
    const dir = dirname(p.manifest_path);
    return part({
      name: p.name,
      version: p.version,
      license: p.license,
      url: `https://crates.io/crates/${p.name}/${p.version}`,
      files: (ids) => {
        const own = licenceFiles(dir, ids);
        const other = CRATE_TEXTS.find(([re]) => re.test(p.name));
        return own.length || !other ? own : [join(texts, other[1])];
      },
    });
  });
}

/** The npm packages an app depends on, through our own packages too. */
function npmPackages(app) {
  const out = new Map();
  const walk = (deps, top) => {
    for (const [name, d] of Object.entries(deps ?? {})) {
      const ours = name.startsWith("@theatre-suite/");
      if (app === "site" && !ours) {
        if (SITE.notShipped.includes(name)) continue;
        if (top && !SITE.shipped.includes(name)) problems.add(`${name}: new dependency of the site, put it in SITE (tools/licenses/manual.mjs)`);
      }
      if (NOT_SHIPPED.some((re) => re.test(name))) continue;
      if (!ours) out.set(`${name}@${d.version}`, { name, version: d.version, path: d.path });
      walk(d.dependencies);
      walk(d.optionalDependencies);
    }
  };
  for (const p of JSON.parse(run("pnpm", ["--filter", app, "ls", "--prod", "--depth", "Infinity", "--json"]))) {
    walk(p.dependencies, true);
    walk(p.optionalDependencies, true);
  }
  return out;
}

const npmPart = ({ name, version, path }) =>
  part({
    name,
    version,
    license: JSON.parse(readFileSync(join(path, "package.json"), "utf8")).license,
    url: `https://www.npmjs.com/package/${name}/v/${version}`,
    files: (ids) => (NPM_TEXTS[name] ? [join(texts, NPM_TEXTS[name]), ...licenceFiles(path, ids)] : licenceFiles(path, ids)),
  });

function manualParts(app, npm) {
  const where = (file) => {
    if (file.startsWith("repo:")) return join(root, file.slice(5));
    if (!file.startsWith("npm:")) return join(texts, file);
    const p = [...npm.values()].find((x) => file.startsWith(`npm:${x.name}/`));
    return p ? join(p.path, file.slice(`npm:${p.name}/`.length)) : file;
  };
  // PDF.js carries the work of others in its data folders: a new licence there needs an entry.
  const pdfjs = [...npm.values()].find((p) => p.name === "pdfjs-dist");
  if (pdfjs)
    for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"])
      for (const f of readdirSync(join(pdfjs.path, dir)).filter((x) => x.startsWith("LICENSE")))
        if (!PDFJS_REPLACED.includes(`${dir}/${f}`) && !MANUAL.some((m) => m.in.includes(app) && m.files.includes(`npm:pdfjs-dist/${dir}/${f}`))) problems.add(`pdfjs-dist/${dir}/${f}: not in MANUAL (tools/licenses/manual.mjs)`);
  return MANUAL.filter((m) => m.in.includes(app)).map((m) => {
    const files = m.files.map(where);
    for (const f of files) if (!existsSync(f)) problems.add(`${m.name}: ${f} does not exist`);
    return part({ ...m, files: () => files.filter((f) => existsSync(f)) });
  });
}

/** "b2" and "B2" always in the same order, on every computer. */
const order = (a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : a < b ? -1 : a > b ? 1 : 0);

function write(app, parts) {
  parts.sort((a, b) => order(a.label, b.label));
  // The same text is written once, with the names of all the parts it belongs to.
  const groups = new Map();
  for (const p of parts)
    for (const text of p.texts) {
      const key = text.replace(/\s+/g, " ");
      const g = groups.get(key) ?? { text, labels: new Set() };
      g.labels.add(p.label);
      groups.set(key, g);
    }
  const line = "-".repeat(78);
  const site = app === "site";
  const out = [
    `Third-party parts of ${PRODUCTS[app]}`,
    "",
    site
      ? "The pages of this site contain the work of other people, listed here with the\nlicence each one is used under. The full texts follow."
      : `${PRODUCTS[app]} contains the work of other people, listed here with the licence each\none is used under. The full texts follow. Some parts are only in the version\nfor Windows, or only in the one for Mac.`,
    "",
    parts.some((p) => p.license.includes("MPL-2.0"))
      ? "The address leads to the source code of each part. The parts under the Mozilla\nPublic License 2.0 (MPL-2.0) are used unchanged: their source code is there."
      : "The address leads to the source code of each part.",
    "",
    line,
    "",
    ...parts.flatMap((p) => [p.label, `  ${p.license}`, `  ${p.url}`, ...(p.note ? [`  ${p.note}`] : []), ""]),
  ];
  for (const g of groups.values()) out.push(line, "", ...wrap([...g.labels].join(", ")), "", g.text, "");
  const text = out.join("\n").trimEnd() + "\n";
  const places = [`apps/site/src/data/licenses/${app}.txt`];
  if (!site) places.push(`apps/${app}/src-tauri/licenses/third-party.txt`);
  for (const place of places) {
    const path = join(root, place);
    if (existsSync(path) && readFileSync(path, "utf8").replace(/\r\n/g, "\n") === text) continue;
    if (check) problems.add(`${place}: not up to date`);
    else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      console.log(`${place} (${parts.length} parts, ${Math.round(text.length / 1024)} KB)`);
    }
  }
}

function wrap(names) {
  const lines = [""];
  for (const word of `For: ${names}`.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > 78) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

for (const app of Object.keys(PRODUCTS)) {
  const npm = npmPackages(app);
  write(app, [...(app === "site" ? [] : rustParts(app)), ...[...npm.values()].map(npmPart), ...manualParts(app, npm)]);
}

// Fonts, sounds, films, dictionaries and programs put in the repository by hand.
const RISKY = /\.(ttf|otf|woff2?|pfb|ogg|mp3|wav|flac|aac|m4a|mp4|webm|mov|dic|aff|dll|exe|dylib|so|wasm|onnx|icc)$/i;
for (const f of run("git", ["ls-files", "apps", "packages", "crates"]).split("\n"))
  if (RISKY.test(f) && !covered(f, Object.keys(FILES))) problems.add(`${f}: say where it comes from in FILES (tools/licenses/manual.mjs)`);

const ci = process.env.GITHUB_ACTIONS === "true";
for (const w of waiting) console.log(`${ci ? "::warning::" : "Waiting for a decision: "}${w} (docs/suite/14_licenze.md)`);
if (problems.size) {
  for (const p of problems) console.error(`${ci ? "::error::" : ""}${p}`);
  if (check) console.error("To write the lists again: node tools/licenses/generate.mjs");
  process.exit(1);
}
if (check) console.log("The lists of the licences are up to date.");
