import { useEffect } from "react";
import { isMac } from "@theatre-suite/core";

/** Paper and margins of a print, in millimetres. Landscape = wider than tall. */
export interface PaperMm {
  widthMm: number;
  heightMm: number;
  marginMm: number;
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

/** The bridge to the native side, or nothing in a browser. */
const bridge = (): Invoke | undefined => (window as unknown as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__?.invoke;

/**
 * Opens the system print window for what the page shows on paper (`@media print`). The web engine of macOS does not read
 * the paper from the `@page` rules, so there it is given to the system; elsewhere the rules of the page count.
 * On a Mac it ends when the print window is closed.
 */
export async function printPage(paper: PaperMm, title: string): Promise<void> {
  const invoke = bridge();
  if (invoke && isMac) await invoke("plugin:suite-shell|print", { paper, title });
  else window.print();
}

/**
 * Prints `html` alone: it goes in an element with the given `id` that only the printer sees (the app hides it on screen
 * and hides everything else on paper), removed afterwards.
 */
export async function printLayer(id: string, html: string, paper: PaperMm, title: string): Promise<void> {
  document.getElementById(id)?.remove();
  const el = document.createElement("div");
  el.id = id;
  el.innerHTML = html;
  document.body.appendChild(el);
  const prevTitle = document.title;
  document.title = title;
  const done = () => {
    el.remove();
    document.title = prevTitle;
    window.removeEventListener("afterprint", done);
  };
  // The new element is laid out before the print window reads it.
  await new Promise((r) => setTimeout(r, 30));
  if (bridge() && isMac) return printPage(paper, title).finally(done);
  window.addEventListener("afterprint", done);
  window.print();
}

/** While `on`, the computer does not go to sleep and the screen stays lit: for what is used during the show. */
export function useKeepAwake(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    const invoke = bridge();
    invoke?.("plugin:suite-shell|keep_awake", { on: true }).catch(() => undefined);
    return () => void invoke?.("plugin:suite-shell|keep_awake", { on: false }).catch(() => undefined);
  }, [on]);
}
