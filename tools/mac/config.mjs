// Writes what the macOS version of each app needs, starting from its tauri.conf.json:
//   src-tauri/tauri.macos.conf.json     the same window, with the buttons of macOS over our title bar
//   src-tauri/Info.plist                languages, and why the app asks for a permission (English)
//   src-tauri/macos/it.lproj/…          the same reasons in Italian
// Usage: node tools/mac/config.mjs [--check]   (--check changes nothing and fails if a file is not up to date)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const LOCAL_NETWORK = {
  NSLocalNetworkUsageDescription: [
    "Used only by the page for your phone, when you turn it on, and to talk to the other computers of the show.",
    "Serve solo per la pagina sul telefono, quando la accendi, e per parlare con gli altri computer dello spettacolo.",
  ],
};
const SLIDES = {
  NSAppleEventsUsageDescription: [
    "Used to open your PowerPoint presentations and change slides during the show.",
    "Serve per aprire le tue presentazioni PowerPoint e cambiare diapositiva durante lo spettacolo.",
  ],
};
const CAMERA = {
  NSCameraUsageDescription: ["Used only if you project the picture of a camera.", "Serve solo se proietti l'immagine di una telecamera."],
};

const LISTEN = {
  NSAudioCaptureUsageDescription: [
    "Used only by the lights that follow the music. Nothing is recorded.",
    "Serve solo alle luci che seguono la musica. Non registra nulla.",
  ],
  NSMicrophoneUsageDescription: [
    "Used only by the lights that follow the music, if you choose a microphone. Nothing is recorded.",
    "Serve solo alle luci che seguono la musica, se scegli un microfono. Non registra nulla.",
  ],
};

/** `usage`: the permissions of macOS. `onStage`: used during the show, it never slows down behind another window. */
const APPS = {
  launcher: {},
  bardo: {},
  cantinella: {},
  granvelo: { onStage: true, usage: { ...LOCAL_NETWORK, ...LISTEN } },
  diaframma: {
    onStage: true,
    usage: {
      ...LOCAL_NETWORK,
      NSAudioCaptureUsageDescription: [
        "In Rehearsal, Diaframma changes the volume and the output of the programs you choose. Nothing is recorded.",
        "In Prove, Diaframma cambia il volume e l'uscita dei programmi che scegli. Non registra nulla.",
      ],
      NSAppleEventsUsageDescription: [
        "In Rehearsal, Diaframma shows what Spotify, Music, VLC and QuickTime Player are playing and gives them play, pause, next and previous.",
        "In Prove, Diaframma mostra cosa suonano Spotify, Musica, VLC e QuickTime Player e dà loro i comandi play, pausa, avanti e indietro.",
      ],
    },
  },
  cue: { onStage: true, usage: { ...LOCAL_NETWORK, ...SLIDES, ...CAMERA, ...LISTEN } },
  video: { onStage: true, usage: { ...SLIDES, ...CAMERA } },
};

const root = new URL("../../", import.meta.url);
const check = process.argv.includes("--check");
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
let wrong = 0;

function put(url, text) {
  const old = existsSync(url) ? readFileSync(url, "utf8").replace(/\r\n/g, "\n") : null;
  if (old === text) return;
  const name = fileURLToPath(url).replace(fileURLToPath(root), "");
  if (check) {
    console.error(`Not up to date: ${name}`);
    wrong++;
    return;
  }
  mkdirSync(dirname(fileURLToPath(url)), { recursive: true });
  writeFileSync(url, text);
  console.log(name);
}

for (const app of readdirSync(new URL("apps/", root))) {
  const dir = new URL(`apps/${app}/src-tauri/`, root);
  if (!existsSync(new URL("tauri.conf.json", dir))) continue;
  const spec = APPS[app];
  if (!spec) throw new Error(`${app}: add it to APPS in tools/mac/config.mjs`);
  const base = JSON.parse(readFileSync(new URL("tauri.conf.json", dir), "utf8"));
  const usage = Object.entries(spec.usage ?? {});

  const windows = base.app.windows.map((w) => ({
    ...w,
    decorations: true,
    titleBarStyle: "Overlay",
    hiddenTitle: true,
    trafficLightPosition: { x: 16, y: 22 },
    acceptFirstMouse: true,
    ...(spec.onStage ? { backgroundThrottling: "disabled" } : {}),
  }));
  const macOS = { minimumSystemVersion: "13.0", signingIdentity: "-", hardenedRuntime: false };
  if (usage.length) macOS.files = { "Resources/it.lproj/InfoPlist.strings": "macos/it.lproj/InfoPlist.strings" };
  const config = { $schema: "https://schema.tauri.app/config/2", app: { windows }, bundle: { targets: ["app"], icon: ["icons/icon.icns"], macOS } };
  put(new URL("tauri.macos.conf.json", dir), JSON.stringify(config, null, 2) + "\n");

  const keys = usage.map(([k, [en]]) => `  <key>${k}</key>\n  <string>${xml(en)}</string>\n`).join("");
  put(
    new URL("Info.plist", dir),
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleLocalizations</key>
  <array>
    <string>en</string>
    <string>it</string>
  </array>
  <key>CFBundleAllowMixedLocalizations</key>
  <true/>
${keys}</dict>
</plist>
`,
  );
  if (usage.length) put(new URL("macos/it.lproj/InfoPlist.strings", dir), usage.map(([k, [, it]]) => `"${k}" = "${it.replace(/"/g, '\\"')}";\n`).join(""));
}
if (wrong) {
  console.error("Run: node tools/mac/config.mjs");
  process.exit(1);
}
