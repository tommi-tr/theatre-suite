import { putDemoSourceFile, sha256Hex } from "../lib/sources";
import type { ShowInfo } from "@theatre-suite/core";
import { demoCueFields, DEMO_SPEED_ZONES, putDemoSources } from "../lib/demoShow";
import { memFs } from "../lib/memFs";

/**
 * The demo show of the browser preview (`/?demo`): "Antigone / Serata.tcue", a file in memory inside the
 * launcher's show "Antigone" (colour band in the title bar), with its script (public/demo/antigone.pdf, made
 * by tools/make_demo_pdf.mjs: Sophocles, opening scenes) and a few notes.
 */
export const DEMO_DIR = "C:\\Spettacoli\\Antigone";
export const DEMO_PATH = `${DEMO_DIR}\\Serata.tcue`;
export const DEMO_BAND: ShowInfo = { id: "demo", title: "Antigone", color: "#7a2e4a", dir: DEMO_DIR };

const show = (extra: Record<string, unknown> = {}) =>
  JSON.stringify(
    {
      format: "theatre.cue",
      formatVersion: 1,
      id: "6c6f63616e64696572612d7365726174",
      title: "Antigone",
      savedWith: { app: "Cue", version: "0.9.1" },
      ...extra,
    },
    null,
    2,
  );

const note = (id: string, page: number, y: number, quote: string, before: string, after: string, text: string) => ({ id, anchor: { page, y, x: 0.2, quote, before, after }, text });

/** Notes of the demo, on lines of the demo PDF (positions printed by tools/make_demo_pdf.mjs). */
export const DEMO_NOTES = [
  note("n1", 1, 0.4433, "Che cosa c'è? Si vede che un pensiero oscuro ti agita.", "ANTIGONE", "ANTIGONE Creonte ha dato sepoltura a uno solo dei nostri fratelli", "Pausa breve prima della risposta."),
  note("n2", 2, 0.818, "SCENA SECONDA", "Antigone si allontana verso la campagna. Ismene rientra nella reggia.", "Entra il coro dei vecchi di Tebe.", "Il coro entra da destra: liberare la quinta."),
  note("n3", 4, 0.1237, "Siate dunque i custodi di ciò che è stato detto.", "CREONTE", "CORIFEO Affida a uno più giovane questo peso.", "Aspettare che il coro si alzi."),
  note("n4", 4, 0.4684, "Che cos'è che ti toglie il coraggio?", "CREONTE", "GUARDIA Prima voglio dirti di me:", "Elmo della guardia: attrezzo in quinta sinistra."),
];

/** Puts the demo file (with its script) and two versions of it in memory, once. */
export async function putDemoFile(): Promise<void> {
  // The linked files (Luci.granvelo, Suoni.diaframma, Proiezioni.tvideo) the preview reads, and the GOs that use them.
  putDemoSources();
  if (memFs.exists(DEMO_PATH)) return;
  const many = typeof location !== "undefined" && new URLSearchParams(location.search).has("many");
  const cue = { ...demoCueFields(many), speedZones: many ? [] : structuredClone(DEMO_SPEED_ZONES) };
  if (typeof location !== "undefined" && new URLSearchParams(location.search).has("bardo")) return putBardoDemo(cue);
  let pdf: Uint8Array | null = null;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}demo/antigone.pdf`);
    if (res.ok) pdf = new Uint8Array(await res.arrayBuffer());
  } catch {
    pdf = null;
  }
  const versions = `${DEMO_DIR}\\Serata.versions`;
  memFs.put(`${versions}\\2026-11-18_221500_auto.tcue`, show({ versionKind: "auto", versionNote: "Prima del primo salvataggio di questa sessione" }), {}, new Date(2026, 10, 18, 22, 15).getTime());
  memFs.put(`${versions}\\2026-11-19_183000.tcue`, show({ versionKind: "named", versionNote: "Dopo la prova tecnica" }), {}, new Date(2026, 10, 19, 18, 30).getTime());
  if (!pdf) return memFs.put(DEMO_PATH, show({ ...cue }));
  const script = { kind: "pdf", part: "script.pdf", fileName: "Antigone - Atto primo.pdf", sha256: await sha256Hex(pdf), pageCount: 5 };
  memFs.put(DEMO_PATH, show({ ...cue, script, notes: DEMO_NOTES, layout: { ...cue.layout, scriptWidth: 0.46 } }), { "script.pdf": pdf });
}

/**
 * `?demo&bardo`: the same show with its script from Bardo (public/demo/antigone.bardo, made by the same tool), and the
 * script "saved again in Bardo" since: a line rewritten, one removed, one added. So "Aggiorna il copione" can be tried.
 */
async function putBardoDemo(cue: ReturnType<typeof demoCueFields> & Record<string, unknown>): Promise<void> {
  const text = await (await fetch(`${import.meta.env.BASE_URL}demo/antigone.bardo`)).text();
  const { scriptFromBardo } = await import("../bardo/browser");
  const { pdf, pages, lines } = await scriptFromBardo(text);
  const spoken = lines.filter((l) => l.kind === "speech" || l.kind === "direction");
  const at = (i: number, n: number) => spoken[Math.floor((i * spoken.length) / n)];
  const place = (l: (typeof lines)[number]) => ({ page: l.page, y: l.y + 0.008, quote: l.text.slice(0, 80), before: l.name, after: "" });
  const gos = cue.gos.map((g, i) => ({ ...g, anchor: { ...g.anchor, ...place(at(i, cue.gos.length)) } }));
  const notes = DEMO_NOTES.map((n, i) => ({ ...n, anchor: { ...n.anchor, ...place(at(i * 3 + 1, 12)) } }));
  const path = `${DEMO_DIR}\\Antigone.bardo`;
  const script = {
    kind: "pdf",
    part: "script.pdf",
    fileName: "Antigone.bardo",
    sha256: await sha256Hex(pdf),
    pageCount: pages,
    bardo: { path: "Antigone.bardo", sha256: await sha256Hex(new TextEncoder().encode(text)) },
  };
  const file = JSON.parse(text) as { content: { type: string; attrs: { id: string }; content?: { type: string; text: string }[] }[] };
  const index = (l: (typeof lines)[number]) => file.content.findIndex((c) => c.attrs.id === l.id);
  const [rewritten, removed] = [at(2, cue.gos.length), at(6, cue.gos.length)];
  file.content[index(rewritten)].content = [{ type: "text", text: "E io ti rispondo, sorella, che ai morti si deve più che ai vivi." }];
  file.content.splice(index(removed), 1, { type: "speech", attrs: { id: "sp-new", speaker: "guardia", name: "Guardia" } as { id: string }, content: [{ type: "text", text: "Sono qui, sono qui: una guardia sola per tutte le porte di Tebe!" }] });
  putDemoSourceFile(path, JSON.stringify(file, null, 1));
  memFs.put(DEMO_PATH, show({ ...cue, gos, script, notes, layout: { ...cue.layout, scriptWidth: 0.46 } }), { "script.pdf": pdf });
}
