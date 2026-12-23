import { envelopeAt, dbGain, fadeCourse, responseDb, sweepCuts, xToFreq, type ToneSet } from "./tone";
import { crossGains, emptyLive, newDeckParams, type DeckCmd, type DeckParams, type FadeEnd, type LiveDecks, type LiveFade, type MixerParams } from "./decks";
import type { EnvPoint } from "../state/types";

/**
 * The live decks without the native engine, for the preview in a browser (`/?demo`) and for the tests of the interface:
 * same commands and same answers, with positions, fades and meters computed here. No sound.
 */

interface SimDeck {
  params: DeckParams;
  cue: number;
  out: number | null;
  loop: [number, number] | null;
  envelope: EnvPoint[];
  privateFrom: number | null;
}

const END: FadeEnd = "stay";

export class DeckSim {
  live: LiveDecks;
  private decks: SimDeck[];
  private mixer: MixerParams = { mainDb: 0, output: null, law: "smooth", prelisten: null, prelistenDb: 0, stopAllSec: 1.5 };
  private ride: { from: number; to: number; t: number; sec: number } | null = null;
  private spectrumDeck: number | null = null;
  private seed = 7;

  constructor(
    count: number,
    /** Length of a file and its peaks (0…1), when they are known. */
    private file: (path: string) => { duration: number; peaks: number[] } | null,
  ) {
    this.live = emptyLive(count);
    this.decks = Array.from({ length: count }, () => ({ params: newDeckParams(), cue: 0, out: null, loop: null, envelope: [], privateFrom: null }));
  }

  private end(i: number): number {
    return Math.min(this.decks[i].out ?? Infinity, this.live.decks[i].duration || Infinity);
  }

  private startDecks(list: number[]) {
    for (const i of list) {
      const l = this.live.decks[i];
      const d = this.decks[i];
      if (!l?.path) continue;
      if (l.private) {
        l.pos = d.privateFrom ?? l.pos;
        l.private = false;
        l.prelisten = false;
      }
      if (l.pos >= this.end(i) - 0.02) l.pos = d.cue;
      l.playing = true;
      l.pausedByAll = false;
    }
  }

  private stopDeck(i: number, to: number | null) {
    const l = this.live.decks[i];
    const d = this.decks[i];
    if (l.private) to = d.privateFrom;
    l.playing = false;
    l.private = false;
    d.privateFrom = null;
    if (to !== null) l.pos = to;
    l.fade = null;
    l.level = 1;
  }

  send(c: DeckCmd): void {
    const l = "deck" in c && c.deck !== null ? this.live.decks[c.deck] : undefined;
    const d = "deck" in c && c.deck !== null ? this.decks[c.deck] : undefined;
    switch (c.op) {
      case "load": {
        const f = this.file(c.path);
        this.decks[c.deck] = { params: c.params, cue: c.cue ?? 0, out: c.out ?? null, loop: c.loop ?? null, envelope: c.envelope ?? [], privateFrom: null };
        this.live.decks[c.deck] = { ...emptyLive(1).decks[0], path: c.path, pos: c.at ?? c.cue ?? 0, duration: f?.duration ?? 60, loop: c.loop ?? null };
        if (c.play) this.startDecks([c.deck]);
        break;
      }
      case "unload":
        this.live.decks[c.deck] = emptyLive(1).decks[0];
        break;
      case "play":
        this.startDecks(c.decks);
        break;
      case "pause":
        c.decks.forEach((i) => {
          const x = this.live.decks[i];
          if (x.private) this.stopDeck(i, null);
          x.playing = false;
        });
        break;
      case "stop":
        c.decks.forEach((i) => this.stopDeck(i, this.decks[i].cue));
        break;
      case "seek":
        if (l) l.pos = Math.max(0, Math.min(c.sec, this.end(c.deck) - 0.05));
        break;
      case "nudge":
        if (l) l.pos = Math.max(0, Math.min(l.pos + c.by, this.end(c.deck) - 0.05));
        break;
      case "cue":
        if (d) d.cue = c.sec;
        break;
      case "points":
        break;
      case "params":
        if (d) d.params = c.params;
        break;
      case "loop":
        if (l && d) l.loop = d.loop = c.points;
        break;
      case "loopLast":
        if (l && d) l.loop = d.loop = [Math.max(0, l.pos - c.sec), l.pos];
        break;
      case "envelope":
        if (d) d.envelope = c.points;
        break;
      case "prelisten":
        if (!l || !d || !l.path) break;
        if (c.on) {
          l.prelisten = true;
          if (!l.playing) {
            d.privateFrom = l.pos;
            l.private = true;
            l.playing = true;
          }
        } else {
          l.prelisten = false;
          if (l.private) this.stopDeck(c.deck, null);
        }
        break;
      case "fade": {
        if (!l || !l.path) break;
        const begin = c.start && !(l.playing && !l.private);
        if (begin) this.startDecks([c.deck]);
        l.fade = { from: begin ? 0 : l.level, to: c.to, t: 0, sec: c.sec, soft: c.soft, bend: c.bend, then: c.then, start: l.pos };
        if (begin) l.level = 0;
        break;
      }
      case "fadeEdit":
        if (l?.fade) {
          l.fade = { ...l.fade, ...(c.to !== undefined ? { to: c.to } : {}), ...(c.sec !== undefined ? { sec: c.sec } : {}), ...(c.soft !== undefined ? { soft: c.soft } : {}), ...(c.bend !== undefined ? { bend: c.bend } : {}) };
          if (l.fade.to > 0) l.fade.then = END;
        }
        break;
      case "fadeCancel":
        if (l) {
          l.fade = l.level < 1 && l.playing ? { from: l.level, to: 1, t: 0, sec: 0.4, soft: true, bend: 0, then: END, start: l.pos } : null;
          if (!l.fade) l.level = 1;
        }
        break;
      case "mixer":
        this.mixer = c.mixer;
        break;
      case "cross":
        this.ride = null;
        this.live.cross = c.value;
        break;
      case "crossTo": {
        const side = c.to >= 0 ? "b" : "a";
        const air = this.live.decks.some((x, i) => this.decks[i].params.side === side && x.playing && !x.private);
        if (!air) {
          const first = this.live.decks.findIndex((x, i) => this.decks[i].params.side === side && x.path);
          if (first >= 0) this.startDecks([first]);
        }
        this.ride = { from: this.live.cross, to: c.to, t: 0, sec: Math.max(0.02, c.sec) };
        break;
      }
      case "crossHold":
        this.ride = null;
        break;
      case "pauseAll":
        if (this.live.pausedAll) {
          this.live.pausedAll = false;
          this.startDecks(this.live.decks.flatMap((x, i) => (x.pausedByAll ? [i] : [])));
        } else {
          let any = false;
          this.live.decks.forEach((x, i) => {
            if (!x.playing) return;
            if (x.private) return this.stopDeck(i, null);
            x.playing = false;
            x.pausedByAll = true;
            any = true;
          });
          this.live.pausedAll = any;
        }
        break;
      case "stopAll":
        this.live.pausedAll = false;
        this.ride = null;
        this.live.decks.forEach((x, i) => {
          if (!x.playing) {
            if (x.pausedByAll) this.stopDeck(i, this.decks[i].cue);
            x.pausedByAll = false;
          } else if (c.immediate || x.private) this.stopDeck(i, this.decks[i].cue);
          else x.fade = { from: x.level, to: 0, t: 0, sec: this.mixer.stopAllSec, soft: false, bend: 0, then: "stop", start: x.pos };
        });
        break;
      case "spectrum":
        this.spectrumDeck = c.deck;
        break;
    }
  }

  private random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  private stepFade(i: number, f: LiveFade, dt: number) {
    const l = this.live.decks[i];
    f.t += dt;
    if (f.t < f.sec) {
      l.level = f.from + (f.to - f.from) * fadeCourse(f.t / f.sec, f);
      return;
    }
    l.level = f.to;
    l.fade = null;
    if (f.then === "pause") this.stopDeck(i, null);
    else if (f.then === "stop") this.stopDeck(i, this.decks[i].cue);
  }

  /** Time goes on by `dt` seconds; returns a new state. */
  tick(dt: number): LiveDecks {
    if (this.ride && !this.live.pausedAll) {
      const r = this.ride;
      r.t += dt;
      const u = Math.min(1, r.t / r.sec);
      this.live.cross = r.from + (r.to - r.from) * u;
      if (u >= 1) {
        this.ride = null;
        const gone = r.to >= 1 ? "a" : r.to <= -1 ? "b" : null;
        this.live.decks.forEach((x, i) => {
          if (gone && this.decks[i].params.side === gone && x.playing && !x.private) x.playing = false;
        });
      }
    }
    const [ga, gb] = crossGains(this.mixer.law, this.live.cross);
    let main = 0;
    this.live.decks.forEach((l, i) => {
      const d = this.decks[i];
      l.peak = [l.peak[0] * 0.7, l.peak[1] * 0.7];
      l.peakPre *= 0.7;
      if (!l.path || !l.playing) return;
      const before = l.pos;
      l.pos += dt * d.params.speed;
      if (l.loop && before < l.loop[1] && l.pos >= l.loop[1]) l.pos = l.loop[0] + ((l.pos - l.loop[1]) % Math.max(0.02, l.loop[1] - l.loop[0]));
      else if (l.pos >= this.end(i)) {
        this.stopDeck(i, d.cue);
        return;
      }
      if (l.fade) this.stepFade(i, l.fade, dt);
      const f = this.file(l.path);
      const p = f ? (f.peaks[Math.floor((l.pos / Math.max(0.1, f.duration)) * f.peaks.length)] ?? 0.3) : 0.4;
      const pre = Math.min(1, p * (0.75 + 0.25 * this.random()) * dbGain(d.params.gainDb));
      l.peakPre = Math.max(l.peakPre, pre);
      const side = d.params.side === "a" ? ga : d.params.side === "b" ? gb : 1;
      const g = l.private ? 0 : pre * dbGain(d.params.volumeDb) * side * l.level ** 2 * envelopeAt(d.envelope, l.pos) ** 2;
      l.peak = [Math.max(l.peak[0], g * Math.min(1, 1 - d.params.pan)), Math.max(l.peak[1], g * Math.min(1, 1 + d.params.pan))];
      if (d.params.output === null) main = Math.max(main, g);
    });
    const m = Math.min(1, main * dbGain(this.mixer.mainDb));
    this.live.main = [Math.max(this.live.main[0] * 0.7, m), Math.max(this.live.main[1] * 0.7, m * 0.94)];
    const s = this.spectrumDeck !== null ? this.live.decks[this.spectrumDeck] : null;
    const names = new Set(this.live.decks.flatMap((x, i) => (x.path && this.decks[i].params.output ? [this.decks[i].params.output!] : [])));
    this.live = {
      ...this.live,
      decks: this.live.decks.map((x) => ({ ...x })),
      crossTo: this.ride?.to ?? null,
      crossLeft: this.ride ? this.ride.sec - this.ride.t : 0,
      outputs: this.live.decks.some((x) => x.path)
        ? [
            { name: null, prelisten: false, ready: true, device: this.mixer.output ?? "Speakers (Realtek Audio)", fallback: false, error: null },
            ...[...names].map((n) => ({ name: n, prelisten: false, ready: true, device: n, fallback: false, error: null })),
            ...(this.mixer.prelisten ? [{ name: this.mixer.prelisten, prelisten: true, ready: true, device: this.mixer.prelisten, fallback: false, error: null }] : []),
          ]
        : [],
      spectrum: s?.playing ? this.spectrum(this.decks[this.spectrumDeck!].params, s.peakPre) : null,
    };
    return this.live;
  }

  private spectrum(p: DeckParams, level: number): number[] {
    const cuts = sweepCuts(p.sweep);
    const knobs: ToneSet = { eq: p.eq, eqFreqs: p.eqFreqs, tone: p.tone };
    const filter: ToneSet = { eq: [0, 0, 0, 0, 0], eqFreqs: null, tone: { ...p.tone, ...cuts } };
    return Array.from({ length: 96 }, (_, i) => {
      const x = (i + 0.5) / 96;
      const f = xToFreq(x);
      const music = -26 - 22 * x + 9 * Math.sin(i * 0.9) * (1 - x) + 8 * this.random() + 20 * Math.log10(Math.max(0.05, level));
      const knob = f < 250 ? p.low : f < 2500 ? p.mid : p.high;
      return Math.max(-90, music + responseDb(knobs, f) + responseDb(filter, f) + knob);
    });
  }
}
