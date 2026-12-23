import { basename, uid } from "@theatre-suite/core";
import { api, type ExtTabs, type PhoneRehearsal, type RhOutput, type RhSnapshot, type RhSource } from "./api";
import { useSettings, type Favorite } from "../state/settings";
import { liveOf, preparedId, preparedList, sourceId, togglePrepared, seekPrepared, pausePrepared } from "../state/prepared";

export const tabIdOf = (id: string) => (id.startsWith("tab:") ? Number(id.slice(4)) : null);

/**
 * The sources of Rehearsal mode as the computer shows them: what Windows reports, with the
 * Chrome tabs (when the extension is connected) in place of the Chrome entry, and
 * the files prepared in Diaframma first. The phone gets this same list, so both always agree.
 */
export function mergeSources(snap: RhSnapshot | null, ext: ExtTabs | null, connected: RhOutput[], tabLabel: string): RhSource[] {
  const chromeSource = (snap?.sources ?? []).find((x) => x.exe === "chrome.exe") ?? null;
  let list = [...(snap?.sources ?? [])];
  if (ext?.connected) {
    list = list.filter((x) => x.exe !== "chrome.exe");
    for (const tab of ext.tabs) {
      const m = tab.media;
      list.push({
        id: `tab:${tab.tabId}`,
        app: tabLabel,
        exe: "chrome.exe",
        kind: "browser",
        title: m?.title || tab.title,
        artist: m?.site || "",
        thumb: null,
        status: m ? (m.paused ? "paused" : "playing") : tab.audible ? "playing" : "stopped",
        canToggle: !!m,
        canNext: !!m,
        canPrev: !!m,
        canSpeed: !!m,
        speed: m?.playbackRate ?? null,
        volume: m ? m.volume : null,
        peak: 0,
        pids: chromeSource?.pids ?? [],
        outputId: chromeSource?.outputId ?? null,
        positionSec: m?.currentTime ?? null,
        durationSec: m?.duration ?? null,
      });
    }
  }
  const own = preparedList().map((p): RhSource => {
    const d = liveOf(p.id);
    const out = p.params.output;
    return {
      id: sourceId(p.id),
      app: "Diaframma",
      exe: "diaframma.exe",
      kind: "internal",
      title: basename(p.path),
      artist: "",
      thumb: null,
      status: d?.playing ? "playing" : d && d.pos > 0.05 ? "paused" : "stopped",
      canToggle: true,
      canNext: false,
      canPrev: true,
      canSpeed: true,
      speed: p.params.speed,
      volume: p.level,
      peak: d ? Math.max(...d.peak) : 0,
      pids: [],
      outputId: out ? connected.find((o) => o.name === out)?.id ?? null : null,
      positionSec: d?.pos ?? 0,
      durationSec: d?.duration || null,
    };
  });
  return [...own, ...list];
}

/** Play / pause / next / previous on any source (a prepared file, a Chrome tab or a program). */
export function mediaAction(id: string, action: "toggle" | "next" | "prev" | "pause"): Promise<void> {
  const file = preparedId(id);
  if (file) {
    if (action === "toggle") togglePrepared(file);
    else if (action === "pause") pausePrepared([file]);
    else if (action === "prev") seekPrepared(file, 0);
    return Promise.resolve();
  }
  const tab = tabIdOf(id);
  if (tab !== null) return api.extCommand(tab, action);
  return api.rhMedia(id, action);
}

/** Pauses every source that plays. */
export function pauseAllSources(ext: ExtTabs | null) {
  api.rhPauseAll().catch(() => {});
  pausePrepared(preparedList().map((p) => p.id));
  ext?.tabs.forEach((tab) => tab.media && !tab.media.paused && api.extCommand(tab.tabId, "pause").catch(() => {}));
}

/** The ★ of a source. */
export function makeFavorite(s: RhSource): Favorite {
  const file = preparedId(s.id);
  return {
    id: uid(),
    title: s.title || s.app,
    artist: s.artist || (s.kind === "browser" ? s.app : ""),
    source: s.app,
    at: new Date().toISOString(),
    positionSec: s.positionSec,
    link: file ? preparedList().find((p) => p.id === file)?.path ?? null : null,
  };
}

export function addFavorite(s: RhSource) {
  const st = useSettings.getState();
  st.update({ favorites: [makeFavorite(s), ...st.settings.favorites].slice(0, 500) });
}

/** What the phone shows in Rehearsal mode. */
export function phoneView(sources: RhSource[], outputs: RhOutput[], levels: Record<string, number>, roles: Record<string, "live" | "pre">): PhoneRehearsal {
  return {
    sources: sources.map((s) => ({
      id: s.id,
      app: s.app,
      title: s.title,
      artist: s.artist,
      status: s.status,
      canToggle: s.canToggle,
      canNext: s.canNext,
      canPrev: s.canPrev,
      volume: s.volume === null ? null : levels[s.id] ?? s.volume,
    })),
    outputs: outputs
      .filter((o) => o.connected !== false)
      .map((o) => ({ id: o.id, name: o.name, description: o.description, kind: o.kind, volume: o.volume, isDefault: o.isDefault, role: roles[o.name] ?? null })),
  };
}
