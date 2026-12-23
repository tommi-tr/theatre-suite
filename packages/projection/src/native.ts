/** The commands of `crates/projection` (Tauri plugin "projection"), typed. Errors are strings `code: detail`. */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { LiveOp, LiveStatus } from "./projector";
import type { OutState } from "./state";
import type { MonitorHint } from "./types";

const call = <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => invoke<T>(`plugin:projection|${cmd}`, args);

export interface MonitorInfo extends MonitorHint {
  scale: number;
  primary: boolean;
  /** The one the app is on: never used for an output. */
  current: boolean;
}

export interface OutputInfo {
  id: string;
  windowed: boolean;
  /** `null` = waiting for a screen. */
  monitor: MonitorInfo | null;
}

export interface SlideInfo {
  id: number;
  number: number;
  title: string;
  notes: string;
  hidden: boolean;
  advanceAfter: number | null;
  animated: boolean;
}

export interface Deck {
  aspect: number;
  slides: SlideInfo[];
}

export interface RenderedSlides {
  how: "images" | "pdf";
  files: string[];
  dir: string;
}

/** What an output window tells the app. */
export type OutReport = { type: "media-error"; step: string };

export const native = {
  monitors: () => call<MonitorInfo[]>("monitors"),
  openOutput: (id: string, monitor: MonitorHint | null, windowed: boolean) => call<void>("output_open", { id, monitor, windowed }),
  closeOutput: (id: string) => call<void>("output_close", { id }),
  outputs: () => call<OutputInfo[]>("output_list"),
  sendState: (id: string, state: OutState) => call<void>("output_set", { id, state }),
  /** Address of a video of the show folder. */
  fileUrl: (showFile: string, rel: string) => call<string>("media_file_url", { showFile, rel }),
  /** Address of an image inside the `.tvideo`. */
  partUrl: (showFile: string, part: string) => call<string>("media_part_url", { showFile, part }),
  tempUrl: (path: string) => call<string>("media_temp_url", { path }),
  /** Copies a video into `video/` next to the show; answers its relative path. Progress: event `projection:copy`. */
  copyVideo: (showFile: string, from: string) => call<string>("media_copy", { showFile, from }),
  /** `avc1`, `hvc1`, `apcn`… of an MP4 or MOV; `null` when it cannot be told. */
  videoCodec: (showFile: string, rel: string) => call<string | null>("media_codec", { showFile, rel }),
  sha256: (path: string) => call<string>("file_sha256", { path }),
  resolvePath: (base: string, rel: string) => call<string | null>("path_resolve", { base, rel }),
  relativePath: (base: string, path: string) => call<string | null>("path_relative", { base, path }),
  openShow: (path: string) => call<{ showJson: string; parts: { name: string; size: number }[]; sha256: string }>("show_open", { path }),
  slideTools: () => call<{ powerpoint: boolean; libreoffice: boolean }>("slides_tools"),
  slideInfo: (path: string) => call<Deck>("slides_info", { path }),
  renderSlides: (path: string, width: number) => call<RenderedSlides>("slides_render", { path, width }),
  cleanupSlides: (dir: string) => call<void>("slides_cleanup", { dir }),
  liveStart: (path: string, output: string) => call<LiveStatus>("live_start", { path, slide: 1, output }),
  liveCommand: (op: LiveOp, slide?: number) => call<LiveStatus>("live_command", { op, slide }),
  liveStop: () => call<void>("live_stop"),
  keepAwake: (on: boolean) => call<void>("keep_awake", { on }),

  /** For an output window: it can draw; answers its last state. */
  ready: () => call<OutState | null>("output_ready"),
  report: (report: OutReport) => call<void>("output_report", { report }),

  onOutputs: (fn: (list: OutputInfo[]) => void): Promise<UnlistenFn> => listen<OutputInfo[]>("projection:outputs", (e) => fn(e.payload)),
  onMonitors: (fn: (list: MonitorInfo[]) => void): Promise<UnlistenFn> => listen<MonitorInfo[]>("projection:monitors", (e) => fn(e.payload)),
  onState: (fn: (state: OutState) => void): Promise<UnlistenFn> => listen<OutState>("projection:state", (e) => fn(e.payload)),
  onReport: (fn: (output: string, report: OutReport) => void): Promise<UnlistenFn> => listen<{ output: string; report: OutReport }>("projection:report", (e) => fn(e.payload.output, e.payload.report)),
  onCopy: (fn: (progress: number) => void): Promise<UnlistenFn> => listen<number>("projection:copy", (e) => fn(e.payload)),
};
