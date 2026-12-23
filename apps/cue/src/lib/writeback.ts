import { invoke } from "@tauri-apps/api/core";
import type { TFunc } from "@theatre-suite/core";
import { parseSource } from "../model/sources";
import { editSourceText, versionText, withoutWritten, type FileChange } from "../model/writeback";
import { useDoc } from "../store/doc";
import { logEvent, useEvening } from "../store/evening";
import { useLibrary } from "../store/library";
import { isTauri } from "./api";
import { saveDoc, stampNow } from "./files";
import { putDemoSourceFile, readWithSha } from "./sources";

/**
 * Writes the chosen changes into the Diaframma and Granvelo files of the show (model/writeback.ts): one file at a time,
 * with a copy of the old one in its versions folder, only if it is still the file Cue has read. Then the written values
 * are no longer Cue's own, and the show is saved at once: file and show always say the same thing.
 */

export interface WriteResult {
  written: FileChange[];
  /** Files not written, with the reason in the interface language. */
  failed: { file: string; reason: string }[];
}

export async function writeChanges(t: TFunc, changes: readonly FileChange[]): Promise<WriteResult> {
  const result: WriteResult = { written: [], failed: [] };
  const shas = new Map<string, string>();
  const { library } = useLibrary.getState();
  for (const sourceId of new Set(changes.map((c) => c.ref.sourceId))) {
    const mine = changes.filter((c) => c.ref.sourceId === sourceId);
    const source = library.source(sourceId);
    const app = source?.link.app;
    if (!source?.absPath || (app !== "granvelo" && app !== "diaframma")) continue;
    const file = source.absPath.split(/[\\/]/).pop() ?? source.title;
    try {
      const { text, sha256 } = await readWithSha(source.absPath);
      if (source.sha256 && source.sha256 !== sha256) throw new Error("changed:");
      const next = editSourceText(app, text, mine);
      // The other app must read it: checked before anything is written.
      const read = parseSource(source.link, next);
      if (read.status.state !== "ok" && read.status.state !== "otherDocument") throw new Error(`invalid: ${read.status.detail ?? ""}`);
      shas.set(sourceId, await write(source.absPath, next, sha256, versionText(app, text, t("Before the changes written by Cue"))));
      result.written.push(...mine);
    } catch (e) {
      const detail = String((e as Error)?.message ?? e);
      result.failed.push({
        file,
        reason: detail.startsWith("changed:")
          ? t("It was changed meanwhile: nothing was written. Look at the values again.")
          : detail.startsWith("missing:")
            ? t("The file is not there any more.")
            : `${t("It could not be written.")} (${detail})`,
      });
    }
  }
  if (result.written.length) {
    const { show, rebase } = useDoc.getState();
    if (show) {
      rebase({ ...show, gos: withoutWritten(show.gos, result.written), sources: show.sources.map((s) => (shas.has(s.id) ? { ...s, sha256: shas.get(s.id) } : s)) });
      useEvening.setState((s) => ({ baseline: s.baseline && withoutWritten(s.baseline, result.written) }));
    }
    logEvent("change", t("{n} changes written in the files of Diaframma and Granvelo", { n: result.written.length }));
    if (useDoc.getState().filePath) await saveDoc(t);
  }
  await useLibrary.getState().reload();
  return result;
}

async function write(path: string, text: string, expected: string, backup: string): Promise<string> {
  if (isTauri) return invoke<string>("files_write_source", { path, text, expected, stamp: stampNow(), backup });
  // The preview: its files are in memory.
  putDemoSourceFile(path, text);
  return (await readWithSha(path)).sha256;
}
