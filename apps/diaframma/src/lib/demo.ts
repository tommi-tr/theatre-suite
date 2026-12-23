/**
 * Demo data shown when the interface runs in a normal browser (outside Diaframma),
 * used only to preview the layout during development: `pnpm dev` then open
 * http://localhost:1420/?demo (add `&mode=console` or `&mode=rehearsal`, and `&decks=4`, `&theme=light`, `&lang=it`)
 */
import { newTrack } from "../state/types";
import { useDoc } from "../state/doc";
import { slotFromTrack, useConsole } from "../state/decks";
import { useSettings } from "../state/settings";
import { useUi, type Mode } from "../state/ui";
import { newDeckParams } from "./decks";
import { PRESETS } from "./tone";

function peaks(seed: number, shape: (p: number) => number): number[] {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const out: number[] = [];
  let prev = 0.3;
  for (let i = 0; i < 1000; i++) {
    const p = i / 999;
    let v = shape(p) * (0.35 + 0.65 * rnd());
    v = 0.62 * v + 0.38 * prev;
    prev = v;
    out.push(Math.max(0.04, Math.min(0.96, v)));
  }
  return out;
}

export function loadDemo() {
  const mk = (id: string, name: string, dur: number, extra: Partial<ReturnType<typeof newTrack>> = {}) => ({
    ...newTrack(id),
    file: { path: `C:\\Show\\${name}`, name, relativePath: name, durationSec: dur },
    ...extra,
  });
  const tracks = [
    mk("t1", "Valzer atto II.mp3", 195, { exit: "crossfade", exitSec: 4 }),
    mk("h1", "Applausi registrati.wav", 42, { hidden: true }),
    mk("t2", "Temporale lontano.wav", 208, {
      loopOn: true,
      entry: "fadeIn",
      pan: 0.2,
      inSec: 4.2,
      outSec: 194,
      volumeDb: -3,
      eq: [2, 0.5, -1.5, 0, 1],
      loop: { inSec: 80, outSec: 169.5 },
      markers: [32.5, 120],
      envelope: [
        { t: 4.2, v: 0 },
        { t: 14, v: 0.85 },
        { t: 120, v: 0.7 },
        { t: 180, v: 0.95 },
      ],
    }),
    { ...newTrack("e1") },
    mk("t4", "Campane finale.flac", 66, { exit: "fadeOut" }),
    mk("t5", "Radio di cucina 1950.mp3", 142, { ...PRESETS.find((p) => p.id === "radio")!.set, volumeDb: -6 }),
    mk("t6", "Pioggia sul tetto.wav", 311, { loopOn: true }),
    mk("t7", "Treno in partenza.wav", 48),
    mk("t8", "Musica dei saluti.mp3", 203),
  ];
  const env = {
    waltz: (p: number) => (0.38 + 0.52 * Math.pow(Math.sin(Math.PI * Math.min(1, p * 1.04)), 0.5)) * (0.8 + 0.2 * Math.sin(p * 46)),
    storm: (p: number) => {
      let s = 0.2 + 0.1 * Math.sin(p * 11);
      [0.17, 0.43, 0.62, 0.86].forEach((c, k) => (s += (0.78 - k * 0.08) * Math.exp(-Math.pow((p - c) / 0.035, 2))));
      return Math.min(1, s);
    },
    bells: (p: number) => {
      const q = (p * 4) % 1;
      return 0.14 + 0.84 * Math.exp(-q * 4.5) * (1 - p * 0.45);
    },
  };
  const info = (dur: number, pk: number[]) => ({ durationSec: dur, sampleRate: 48000, channels: 2, peaks: pk, loudness: pk.map((p) => p * p * 0.3) });
  useDoc.setState({
    tracks,
    filePath: "C:\\Show\\Il giardino dei ciliegi.diaframma",
    dirty: false,
    expanded: { t2: true },
    view: location.search.includes("compact") ? "compact" : "normal",
    infos: {
      "C:\\Show\\Valzer atto II.mp3": info(195, peaks(11, env.waltz)),
      "C:\\Show\\Applausi registrati.wav": info(42, peaks(5, env.bells)),
      "C:\\Show\\Temporale lontano.wav": info(208, peaks(29, env.storm)),
      "C:\\Show\\Campane finale.flac": info(66, peaks(7, env.bells)),
      "C:\\Show\\Radio di cucina 1950.mp3": info(142, peaks(13, env.waltz)),
      "C:\\Show\\Pioggia sul tetto.wav": info(311, peaks(17, env.storm)),
      "C:\\Show\\Treno in partenza.wav": info(48, peaks(19, env.bells)),
      "C:\\Show\\Musica dei saluti.mp3": info(203, peaks(23, env.waltz)),
    },
    live: {
      standbyId: "t2",
      mainId: "t1",
      autoStart: true,
      pausedAll: location.search.includes("paused"),
      voices: [{ trackId: "t1", positionSec: 72, durationSec: 195, paused: location.search.includes("paused"), fading: null, looping: false, inLoop: false, main: true }],
      engine: { ready: true, device: "USB Audio Interface", sampleRate: 48000, error: null },
    },
  });
  demoMode(tracks);
}

/** The mode to look at, with something already going on. */
function demoMode(tracks: ReturnType<typeof newTrack>[]) {
  const q = new URLSearchParams(location.search);
  const mode = q.get("mode") as Mode | null;
  if (mode !== "console" && mode !== "rehearsal") return;
  useUi.getState().setMode(mode);
  const st = useSettings.getState();
  useDoc.setState((d) => ({ live: { ...d.live, mainId: null, autoStart: false, voices: q.has("other") ? d.live.voices : [] } }));
  if (mode === "console") {
    st.update({ console: { ...st.settings.console, decks: q.get("decks") === "4" ? 4 : 2 }, prelistenDevice: "Headphones (WH-1000XM4 Stereo)" });
    const { load, send } = useConsole.getState();
    const put = (deck: number, id: string, at: number, play: boolean) => {
      const tr = tracks.find((x) => x.id === id)!;
      return load(deck, slotFromTrack(tr, tr.file!.durationSec ?? null, deck), { at, play });
    };
    void put(0, "t1", 72, true);
    void put(1, "t2", 88, false);
    if (q.get("decks") === "4") {
      void put(2, "t5", 30, true);
      void put(3, "t6", 0, false);
    }
    send({ op: "cross", value: -0.4 });
  } else {
    const file = (id: string, name: string, patch: object, more: object = {}) => ({ id, path: `C:\\Show\\${name}`, group: true, loop: false, level: 1, params: { ...newDeckParams(), ...patch }, ...more });
    st.update({
      prepared: [
        file("p1", "Valzer atto II.mp3", { output: "Speakers (Realtek Audio)", speed: 0.95 }),
        file("p2", "Pioggia sul tetto.wav", { output: "Speakers (Realtek Audio)" }, { level: 0.55, loop: true }),
        file("p3", "Radio di cucina 1950.mp3", { output: "Headphones (WH-1000XM4 Stereo)", ...PRESETS.find((p) => p.id === "phone")!.set }, { group: false }),
      ],
    });
  }
}
