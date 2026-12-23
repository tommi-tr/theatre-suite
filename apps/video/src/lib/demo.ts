import type { ShowInfo } from "@theatre-suite/core";
import { defaultPlay, newGroup, newShow, newStep, serializeShow, type Show, type Step } from "@theatre-suite/projection";
import { browserFiles, decodeImage, makeThumb, readVideo } from "./media";
import { memFs } from "./memFs";
import { APP_VERSION } from "./version";

/**
 * The demo show of the browser preview (`/?demo`): "La locandiera / Proiezioni.tvideo", a file in memory inside the
 * launcher's show "La locandiera". Goldoni's lines are in the public domain; pictures and videos are drawn for this.
 */
const DEMO_DIR = "C:\\Spettacoli\\La locandiera";
export const DEMO_PATH = `${DEMO_DIR}\\Proiezioni.tvideo`;
export const DEMO_BAND: ShowInfo = { id: "demo", title: "La locandiera", color: "#7a2e4a", dir: DEMO_DIR };

const slide = (title: string, lines: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080"><rect width="1920" height="1080" fill="#F3ECDD"/><rect x="0" y="0" width="36" height="1080" fill="#7A2E4A"/><text x="150" y="230" font-family="Georgia, serif" font-size="104" font-weight="700" fill="#3A1B28">${title}</text><rect x="152" y="280" width="260" height="8" fill="#C79A3A"/>${lines
    .map((l, i) => `<text x="150" y="${430 + i * 116}" font-family="Georgia, serif" font-size="62" fill="#3A3230">${l}</text>`)
    .join("")}</svg>`;

const SLIDES = [
  { title: "La locandiera", lines: ["Commedia in tre atti", "di Carlo Goldoni"], notes: "Mentre entra il pubblico.\nPassare alla prossima quando si abbassano le luci di sala." },
  { title: "I personaggi", lines: ["Mirandolina, locandiera", "Il Cavaliere di Ripafratta", "Il Marchese di Forlipopoli", "Il Conte d’Albafiorita"], notes: "" },
  { title: "Atto primo", lines: ["Firenze, 1753", "La sala della locanda"], notes: "Subito dopo parte il video del tramonto." },
];

const SURTITLES = ["Of all the guests who have come to this inn,\nnot one has failed to fall in love with me.", "They all want to marry me.", "And this Knight, rude as a bear,\ntreats me so curtly?", "I want to use all my art\nto conquer that enemy of women."];

async function demoShow(): Promise<{ show: Show; parts: Record<string, Uint8Array> }> {
  const parts: Record<string, Uint8Array> = {};
  const picture = async (id: string, svg: string) => {
    const bytes = new TextEncoder().encode(svg);
    parts[`images/${id}.svg`] = bytes;
    parts[`thumbs/${id}.jpg`] = await makeThumb(await decodeImage(bytes, "x.svg"), 1920, 1080);
    return { image: { part: `images/${id}.svg`, width: 1920, height: 1080 }, thumb: `thumbs/${id}.jpg` };
  };
  const file = async (name: string) => (await fetch(`${import.meta.env.BASE_URL}demo/${name}.svg`)).text();
  const video = async (id: string, name: string, extra: Partial<Step> = {}): Promise<Step> => {
    const path = `video/${id}.webm`;
    const url = `${import.meta.env.BASE_URL}demo/${id}.webm`;
    browserFiles.set(path, url);
    const f = await readVideo(url);
    if (f.thumb) parts[`thumbs/${id}.jpg`] = f.thumb;
    return newStep("video", name, { id: `demo-${id}`, video: { path, sha256: "", duration: f.duration || 10, width: 640, height: 360 }, ...(f.thumb ? { thumb: `thumbs/${id}.jpg` } : {}), ...extra });
  };
  const slides: Step[] = [];
  for (const [i, s] of SLIDES.entries()) slides.push(newStep("image", s.title, { id: `demo-s${i + 1}`, notes: s.notes, ...(await picture(`slide${i + 1}`, slide(s.title, s.lines))), slide: { id: 256 + i, number: i + 1, title: s.title, notes: s.notes, hidden: false } }));
  const locanda = await picture("locanda", await file("locanda"));
  const ritratto = await picture("ritratto", await file("ritratto"));
  const tempesta = await picture("tempesta", await file("tempesta"));
  const lettera = await picture("lettera", await file("lettera"));
  const base = newShow("La locandiera");
  const show: Show = {
    ...base,
    id: "6c6f63616e64696572612d766964656f",
    entries: [
      newGroup("Presentazione", slides, { id: "demo-ppt", source: { type: "pptx", path: "Presentazione.pptx", sha256: "" } }),
      await video("tramonto", "Tramonto sull’Arno", { play: { ...defaultPlay(), end: "loop" }, notes: "Resta sotto a tutta la scena prima." }),
      newGroup(
        "Sopratitoli · Atto I, scena IX",
        SURTITLES.map((text, i) => newStep("text", text.replace("\n", " "), { id: `demo-t${i + 1}`, text: { text, style: "surtitle" }, transition: { type: "dissolve", duration: 0.3 } })),
        { id: "demo-sur" },
      ),
      newStep("image", "La locanda", { id: "demo-locanda", ...locanda, look: { ...newStep("image", "").look, fit: "fill" }, transition: { type: "wipe", duration: 1.5 } }),
      newStep("image", "La lettera del Conte", { id: "demo-lettera", ...lettera, layer: "overlay", look: { ...newStep("image", "").look, scale: 0.55, x: 0.2, y: 0.05, rotation: -4 } }),
      await video("notte", "Notte", { play: { ...defaultPlay(), end: "black", volume: 0.8, fadeOut: 2 } }),
      newGroup(
        "Intervallo",
        [
          newStep("image", "Ritratto", { id: "demo-i1", ...ritratto }),
          newStep("image", "Tempesta", { id: "demo-i2", ...tempesta }),
          newStep("image", "La locanda", { id: "demo-i3", ...locanda }),
        ],
        { id: "demo-int", auto: 6, loop: true },
      ),
      newStep("timer", "Si riprende tra", { id: "demo-timer", timer: { mode: "down", seconds: 600, style: "title" }, layer: "titles" }),
      newStep("black", "Buio finale", { id: "demo-black", transition: { type: "dissolve", duration: 3 } }),
    ],
    safety: { image: locanda.image, thumb: locanda.thumb, fade: 1 },
  };
  return { show, parts };
}

export async function putDemoFile(): Promise<void> {
  if (memFs.exists(DEMO_PATH)) return;
  const { show, parts } = await demoShow();
  const old = (kind: string, note: string) => JSON.stringify({ ...JSON.parse(serializeShow(show, APP_VERSION)), versionKind: kind, versionNote: note });
  const dir = `${DEMO_DIR}\\Proiezioni.versions`;
  memFs.put(`${dir}\\2026-12-18_221500_auto.tvideo`, old("auto", "Prima del primo salvataggio di questa sessione"), parts, new Date(2026, 11, 18, 22, 15).getTime());
  memFs.put(`${dir}\\2026-12-19_183000.tvideo`, old("named", "Dopo la prova tecnica"), parts, new Date(2026, 11, 19, 18, 30).getTime());
  memFs.put(DEMO_PATH, serializeShow(show, APP_VERSION), parts);
}
