// Makes apps/<app>/src-tauri/icons/icon.icns from icon.svg, with the proportions of macOS: the tile takes 824 of 1024
// points, with a soft shadow, as the system icons do. Usage: node tools/mac/make_icns.mjs [app…]
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const root = new URL("../../", import.meta.url);
const require = createRequire(new URL("apps/bardo/package.json", root));
const { Resvg } = require("@resvg/resvg-js");

/** [type of the entry, size in pixels] — every entry of an .icns can be a PNG. */
const ENTRIES = [["icp4", 16], ["icp5", 32], ["ic07", 128], ["ic08", 256], ["ic09", 512], ["ic10", 1024], ["ic11", 32], ["ic12", 64], ["ic13", 256], ["ic14", 512]];
/** The tile is 96 wide in the 100 units of our drawings. */
const SCALE = (824 / 1024) * (100 / 96);

function macSvg(svg) {
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const off = (100 - 100 * SCALE) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 100 100">
  <defs><filter id="tile-shadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
  <rect x="${(100 - 80.47) / 2}" y="${(100 - 80.47) / 2 + 1.1}" width="80.47" height="80.47" rx="18.4" fill="#000" opacity=".28" filter="url(#tile-shadow)"/>
  <g transform="translate(${off} ${off}) scale(${SCALE})">${inner}</g></svg>`;
}

function icns(svg) {
  const parts = ENTRIES.map(([type, size]) => {
    const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
    const head = Buffer.alloc(8);
    head.write(type, 0, "latin1");
    head.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([head, png]);
  });
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.write("icns", 0, "latin1");
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

const wanted = process.argv.slice(2);
for (const app of wanted.length ? wanted : readdirSync(new URL("apps/", root))) {
  const dir = new URL(`apps/${app}/src-tauri/icons/`, root);
  if (!existsSync(new URL("icon.svg", dir))) continue;
  const svg = macSvg(readFileSync(new URL("icon.svg", dir), "utf8"));
  writeFileSync(new URL("icon.icns", dir), icns(svg));
  if (process.env.PREVIEW) writeFileSync(`${process.env.PREVIEW}/${app}.png`, new Resvg(svg, { fitTo: { mode: "width", value: 256 } }).render().asPng());
  console.log(`${app}: icon.icns`);
}
