/**
 * "Check everything": what could go wrong in the evening, in plain words. `gather` looks at the files, `issuesOf`
 * (pure) says what to tell.
 */
import { basename, type TFunc } from "@theatre-suite/core";
import { flatten, isGroup, native, neededFiles, type MonitorInfo, type Show, type VideoRef } from "@theatre-suite/projection";
import { isTauri } from "./api";
import { absolute, fileUrl, readVideo, syncMedia, useMedia } from "./media";
import { useDoc } from "../store/doc";
import { useStage } from "../store/stage";
import { patchSteps } from "../model/edit";

export interface FileFacts {
  path: string;
  kind: "video" | "live";
  steps: string[];
  there: boolean;
  /** Fingerprint now; `null` = not known. */
  sha256: string | null;
  /** This computer plays it. */
  plays: boolean;
  codec: string | null;
}

export interface Facts {
  files: FileFacts[];
  monitors: MonitorInfo[];
  powerpoint: boolean;
  /** Groups whose presentation changed. */
  changedSlides: string[];
}

export type IssueKind = "missing" | "changed" | "unplayable" | "risky" | "powerpoint" | "monitor" | "empty" | "slides" | "nosteps" | "camera";
export interface Issue {
  kind: IssueKind;
  level: "stop" | "warn" | "info";
  title: string;
  text: string;
  /** Steps it is about: the first is shown when it is pressed. */
  steps: string[];
  /** File, or group. */
  target?: string;
}

const HEVC = ["hvc1", "hev1", "dvh1", "dvhe"];
const EDITING = ["apch", "apcn", "apcs", "apco", "ap4h", "ap4x", "jpeg", "mjpa", "mjpb", "AVdn", "AVdh", "CFHD"];

/** Why a video does not play, and what to do. */
export function codecText(t: TFunc, codec: string | null, path: string): string {
  const fix = t("Convert it to MP4 with H.264 video (HandBrake does it for free, preset “Fast 1080p30”) and use Replace…");
  if (codec && HEVC.includes(codec)) return `${t("It is an HEVC (H.265) video, as phones make: many computers do not play it.")} ${fix}`;
  if (codec && EDITING.includes(codec)) return `${t("It is a video for editing (ProRes, DNxHD…), not for playing.")} ${fix}`;
  if (codec === "mp4v" || codec === "s263" || codec === "SVQ3") return `${t("It is an old kind of video.")} ${fix}`;
  if (/\.mkv$/i.test(path)) return `${t("MKV files often do not play.")} ${fix}`;
  return fix;
}

export function issuesOf(t: TFunc, show: Show, f: Facts): Issue[] {
  const out: Issue[] = [];
  const names = (ids: string[]) => {
    const flat = flatten(show);
    return ids.map((id) => `${flat.findIndex((x) => x.step.id === id) + 1}`).join(", ");
  };
  for (const x of f.files) {
    const name = basename(x.path);
    const where = x.steps.length === 1 ? t("Step {n}.", { n: names(x.steps) }) : t("Steps {n}.", { n: names(x.steps) });
    if (!x.there) {
      out.push({ kind: "missing", level: "stop", title: t("Missing: {name}", { name }), text: `${where} ${t("The show expects it in {path}.", { path: x.path })}`, steps: x.steps, target: x.path });
      continue;
    }
    if (x.kind === "live") {
      if (!f.powerpoint) out.push({ kind: "powerpoint", level: "stop", title: t("PowerPoint is not on this computer"), text: `${where} ${t("Live PowerPoint needs it. Without it, add the file as slides.")}`, steps: x.steps });
      continue;
    }
    const known = flatten(show).find((s) => s.step.id === x.steps[0])?.step.video as VideoRef | undefined;
    if (!x.plays) out.push({ kind: "unplayable", level: "stop", title: t("{name} does not play on this computer", { name }), text: `${where} ${codecText(t, x.codec, x.path)}`, steps: x.steps, target: x.path });
    else if (x.codec && HEVC.includes(x.codec)) out.push({ kind: "risky", level: "warn", title: t("{name} plays here, but perhaps not elsewhere", { name }), text: `${where} ${codecText(t, x.codec, x.path)}`, steps: x.steps, target: x.path });
    if (known?.sha256 && x.sha256 && known.sha256 !== x.sha256) out.push({ kind: "changed", level: "warn", title: t("{name} changed since it was added", { name }), text: `${where} ${t("Try it, then choose “Use this version”.")}`, steps: x.steps, target: x.path });
  }
  for (const id of f.changedSlides) {
    const g = show.entries.find((e) => e.id === id);
    if (g && isGroup(g)) out.push({ kind: "slides", level: "warn", title: t("The presentation {name} changed", { name: g.name }), text: t("The slides in the show are the ones of before: update them if the new ones are right."), steps: [g.steps[0]?.id ?? g.id], target: id });
  }
  const flat = flatten(show);
  if (!flat.length) out.push({ kind: "nosteps", level: "info", title: t("The show is empty"), text: t("Add images, videos or slides in Prepare."), steps: [] });
  for (const { step } of flat) {
    if ((step.kind === "image" && !step.image) || (step.kind === "video" && !step.video) || (step.kind === "live" && !step.live?.path)) out.push({ kind: "empty", level: "warn", title: t("Step {n} has nothing to show", { n: names([step.id]) }), text: t("Choose its file, or delete it."), steps: [step.id] });
  }
  const free = f.monitors.filter((m) => !m.current);
  const programs = show.outputs.length;
  if (free.length < programs)
    out.push({
      kind: "monitor",
      level: "warn",
      title: free.length ? t("The show uses {n} screens, {m} connected", { n: programs, m: free.length }) : t("No projector connected"),
      text: t("Connect it and choose “Extend” in the display settings of the computer. The screens open by themselves as soon as they are there."),
      steps: [],
    });
  const rank = { stop: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

export async function gather(progress: (done: number, total: number) => void): Promise<Facts> {
  const { show, filePath } = useDoc.getState();
  if (isTauri) await syncMedia(true);
  const files: FileFacts[] = [];
  const wanted = show ? neededFiles(show) : [];
  for (const [i, w] of wanted.entries()) {
    progress(i, wanted.length);
    const there = !useMedia.getState().missing.includes(w.path);
    const url = fileUrl(w.path);
    const video = there && w.kind === "video" && url;
    files.push({
      ...w,
      there,
      sha256: isTauri && video ? await native.sha256(await absolute(filePath, w.path)).catch(() => null) : null,
      plays: video ? (await readVideo(url)).plays : true,
      codec: isTauri && filePath && video ? await native.videoCodec(filePath, w.path).catch(() => null) : null,
    });
  }
  // What was just tried counts more than what a screen said before.
  useMedia.setState({ broken: files.filter((f) => f.there && !f.plays).map((f) => f.path) });
  const { useSlideChanges } = await import("./slides");
  return {
    files,
    monitors: isTauri ? await native.monitors() : useStage.getState().monitors,
    powerpoint: isTauri ? (await native.slideTools()).powerpoint : false,
    changedSlides: useSlideChanges.getState().changed,
  };
}

/** The changed video is the right one: its new fingerprint and length are kept. */
export async function acceptVideo(path: string): Promise<void> {
  const { filePath, show, change } = useDoc.getState();
  const url = fileUrl(path);
  if (!show || !url) return;
  const sha256 = await native.sha256(await absolute(filePath, path));
  const v = await readVideo(url);
  const ids = flatten(show).filter((f) => f.step.video?.path === path).map((f) => f.step.id);
  change((s) => patchSteps(s, ids, (x) => ({ ...x, video: { ...x.video!, sha256, ...(v.plays ? { duration: v.duration, width: v.width, height: v.height } : {}) } })));
}
