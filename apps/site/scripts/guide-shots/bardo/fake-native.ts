/**
 * Bardo without its native side, for the pictures of the guide: the real interface, with files that live in the page.
 * Nothing here goes into the app: `steps.mjs` puts this script in the page while it takes the pictures.
 * `window.__start`: `settings`, `file` (the script to open), `autosave`, `crashed`, `spell` (mistakes and their corrections).
 */
const DIR = "C:\\Spettacoli\\Antigone\\";

interface Start {
  settings?: object;
  file?: string;
  fileName?: string;
  autosave?: string;
  crashed?: boolean;
  spell?: Record<string, string[]>;
}
type Args = Record<string, unknown>;

const start: Start = (window as unknown as { __start?: Start }).__start ?? {};
const files = new Map<string, string | Uint8Array>();
/** What the next windows of Windows (open, save) will answer, in order. */
const answers: unknown[] = [];
const calls: [string, unknown][] = [];
const opened = start.file ? DIR + (start.fileName ?? "Antigone - copione 1.0.bardo") : null;
if (opened) files.set(opened, start.file!);

const COMMANDS: Record<string, (a: Args) => unknown> = {
  app_info: () => ({ name: "Bardo", version: "0.4.0", os: "windows" }),
  settings_load: () => ({ language: "it", theme: "light", guideSeen: true, ...start.settings }),
  session_start: () => ({ crashed: !!start.crashed, autosave: start.autosave ?? null, openFile: opened }),
  file_read_text: (a) => files.get(a.path as string),
  file_write_text: (a) => void files.set(a.path as string, a.text as string),
  file_read_bytes: (a) => {
    const f = files.get(a.path as string);
    return (typeof f === "string" ? new TextEncoder().encode(f) : f)?.buffer;
  },
  path_exists: (a) => files.has(a.path as string),
  launcher_available: () => false,
  pdf_direct_supported: () => true,
  system_fonts: () => ["Arial", "Calibri", "Cambria", "Garamond", "Georgia", "Times New Roman", "Verdana"],
  spell_check: (a) => (a.words as string[]).filter((w) => start.spell?.[w]),
  spell_suggest: (a) => start.spell?.[a.word as string] ?? [],
  "plugin:dialog|open": () => answers.shift() ?? null,
  "plugin:dialog|save": () => answers.shift() ?? null,
  "plugin:window|is_maximized": () => false,
};

const callbacks = new Map<number, (p: unknown) => void>();
let nextId = 1;
Object.assign(window, {
  __TAURI_INTERNALS__: {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback: (cb: (p: unknown) => void) => (callbacks.set(nextId, cb), nextId++),
    unregisterCallback: (id: number) => callbacks.delete(id),
    invoke: async (cmd: string, args: Args = {}) => {
      calls.push([cmd, args]);
      return COMMANDS[cmd]?.(args) ?? null;
    },
  },
  __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
  __native: { DIR, files, answers, calls },
});
