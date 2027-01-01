/**
 * Granvelo without its native side, for the pictures that need it: the phone and the versions of a file, which a plain
 * browser does not have. Nothing here goes into the app: `steps.mjs` puts this script in the page.
 */
import QR from "../diaframma/qr.svg?raw";

const file = "C:\\Spettacoli\\Antigone\\Antigone - luci.granvelo";
const at = (day: number, hour: number, minute: number) => new Date(2027, 2, day, hour, minute).getTime();
const versions = [
  { name: "2027-03-12_230500.granvelo", modifiedMs: at(12, 23, 5), kind: "named", note: "Dopo la prova generale" },
  { name: "2027-03-12_204100_auto.granvelo", modifiedMs: at(12, 20, 41), kind: "auto", note: "Prima del primo salvataggio di questa sessione" },
  { name: "2027-03-05_224800.granvelo", modifiedMs: at(5, 22, 48), kind: "named", note: "Prima di rifare il tramonto" },
].map((v) => ({ ...v, path: `${file.replace(/\.granvelo$/, ".versions")}\\${v.name}`, bytes: 48000 }));
const phone = { enabled: true, url: "http://192.168.1.24:47813/?k=7K4P2M", code: "7K4P2M", qrSvg: QR, error: null };

const answers: Record<string, (args: Record<string, unknown>) => unknown> = {
  settings_load: () => ({ language: "it", theme: "dark", phoneEnabled: true }),
  session_start: () => ({ crashed: false, autosave: null, openFile: null }),
  app_info: () => ({ name: "Granvelo", version: "0.10.0", os: "windows" }),
  versions_list: () => versions.map(({ path, name, modifiedMs, bytes }) => ({ path, name, modifiedMs, bytes })),
  file_read_text: ({ path }) => {
    const v = versions.find((x) => x.path === path);
    return JSON.stringify({ versionKind: v?.kind, versionNote: v?.note, fixtures: Array(15).fill(0), memories: Array(9).fill(0), savedWith: { version: "0.10.0" } });
  },
  phone_info: () => phone,
  phone_enable: () => phone,
  launcher_available: () => false,
  sound_devices: () => ({ outputs: [], microphones: [] }),
  sound_heard: () => ({ listening: false, device: null, error: null, level: 0, beats: 0 }),
  "plugin:window|is_maximized": () => false,
};

let next = 1;
Object.assign(window, {
  __TAURI_INTERNALS__: {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback: () => next++,
    unregisterCallback: () => {},
    invoke: async (cmd: string, args: Record<string, unknown> = {}) => answers[cmd]?.(args) ?? null,
  },
  __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
});
