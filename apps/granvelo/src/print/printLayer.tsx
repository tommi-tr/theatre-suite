import type { ReactElement } from "react";
import { isMac } from "@theatre-suite/core";
import { printLayer, type PaperMm } from "@theatre-suite/ui";

export interface PrintJob {
  sheet: ReactElement;
  /** As in the `@page` rules of print.css. */
  paper: PaperMm;
  title: string;
}

/**
 * Prints the sheets with the system print window (it also makes a PDF). A Mac prints a job on one kind of paper: there
 * the drawing (landscape) and the list (portrait) are two windows, one after the other. Elsewhere it is one job.
 */
export async function printSheets(jobs: PrintJob[]): Promise<void> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const html = (list: PrintJob[]) => list.map((j) => renderToStaticMarkup(j.sheet)).join("");
  const print = (list: PrintJob[]) => printLayer("gv-print", html(list), list[0].paper, list[0].title);
  if (!jobs.length) return;
  if (!isMac) return print(jobs);
  for (const job of jobs) await print([job]);
}
