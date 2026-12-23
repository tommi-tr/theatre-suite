/** Files dropped on the window: real paths from the system in the app, plain files in a browser. */
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { basename, type TFunc } from "@theatre-suite/core";
import { create } from "zustand";
import type { Place } from "../model/edit";
import { isTauri } from "./api";
import { openDocPath, confirmDiscard } from "./files";
import { addFiles, type Picked } from "./importer";
import { placeAt } from "./place";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";

/** Files are over the window: where they would go. */
export const useDrop = create<{ over: boolean; place: Place | null }>(() => ({ over: false, place: null }));

const accepts = () => {
  const ui = useUi.getState();
  return !ui.busy && !ui.dialog && (!useDoc.getState().show || ui.mode === "prepare");
};

const over = (x: number, y: number) => useDrop.setState(accepts() ? { over: true, place: placeAt(x, y, false) } : { over: false, place: null });
const leave = () => useDrop.setState({ over: false, place: null });

async function drop(t: TFunc, files: Picked[]): Promise<void> {
  const { over: wasOver, place } = useDrop.getState();
  leave();
  if (!wasOver) return;
  const show = files.find((f) => /\.tvideo$/i.test(f.name) && f.path);
  if (show) {
    if (await confirmDiscard(t)) await openDocPath(t, show.path!);
  } else await addFiles(t, files, place ?? undefined);
}

export function startDrops(t: TFunc): () => void {
  if (isTauri) {
    const off = getCurrentWebview().onDragDropEvent(({ payload: p }) => {
      const k = window.devicePixelRatio || 1;
      if (p.type === "leave") leave();
      else if (p.type === "drop") void drop(t, p.paths.map((path) => ({ name: basename(path), path })));
      else over(p.position.x / k, p.position.y / k);
    });
    return () => void off.then((f) => f());
  }
  const files = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
  const onOver = (e: DragEvent) => files(e) && (e.preventDefault(), over(e.clientX, e.clientY));
  const onLeave = (e: DragEvent) => !e.relatedTarget && leave();
  const onDrop = (e: DragEvent) => files(e) && (e.preventDefault(), void drop(t, [...e.dataTransfer!.files].map((file) => ({ name: file.name, file }))));
  window.addEventListener("dragover", onOver);
  window.addEventListener("dragleave", onLeave);
  window.addEventListener("drop", onDrop);
  return () => {
    window.removeEventListener("dragover", onOver);
    window.removeEventListener("dragleave", onLeave);
    window.removeEventListener("drop", onDrop);
  };
}
