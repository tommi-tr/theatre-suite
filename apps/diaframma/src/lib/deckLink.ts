import { invoke } from "@tauri-apps/api/core";
import { isTauri, onEvent } from "./api";
import { DeckSim } from "./deckSim";
import type { DeckCmd, LiveDecks } from "./decks";
import { useDoc } from "../state/doc";

/** The two groups of live decks of the engine: the Console and the prepared sources of Rehearsal mode. */
export interface DeckLink {
  send: (cmd: DeckCmd) => Promise<void>;
  /** For what moves many times per second (faders, knobs): only the last value of each `key` is sent, about 60 times per second. */
  sendSoon: (key: string, cmd: () => DeckCmd) => void;
  onLive: (fn: (live: LiveDecks) => void) => void;
}

export function deckLink(name: "console" | "player", decks: number): DeckLink {
  let send: DeckLink["send"];
  let onLive: DeckLink["onLive"];
  if (isTauri) {
    send = (cmd) => invoke<void>(`${name}_cmd`, { cmd });
    onLive = (fn) => {
      void onEvent<LiveDecks>(`${name}-state`, fn);
      invoke<LiveDecks>(`${name}_state`).then(fn, () => {});
    };
  } else {
    const sim = new DeckSim(decks, (path) => {
      const i = useDoc.getState().infos[path];
      return i && typeof i === "object" ? { duration: i.durationSec, peaks: i.peaks } : null;
    });
    send = async (cmd) => sim.send(cmd);
    onLive = (fn) => {
      let last = Date.now();
      window.setInterval(() => {
        const now = Date.now();
        fn(sim.tick(Math.min(1, (now - last) / 1000)));
        last = now;
      }, 33);
    };
  }
  const waiting = new Map<string, () => DeckCmd>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    for (const c of waiting.values()) send(c()).catch((e) => console.error(e));
    waiting.clear();
  };
  return {
    send: (cmd) => {
      // What was waiting goes first: the order of the gestures is the order of the sound.
      if (timer) {
        clearTimeout(timer);
        flush();
      }
      return send(cmd);
    },
    sendSoon: (key, cmd) => {
      waiting.set(key, cmd);
      timer ??= setTimeout(flush, 16);
    },
    onLive,
  };
}
