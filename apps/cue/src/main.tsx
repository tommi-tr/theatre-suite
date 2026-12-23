import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@theatre-suite/ui/theme.css";
import "./app.css";
import { App } from "./App";
import { OutputPage } from "./outputs/OutputPage";

// This is an app, not a web page: no browser menu, no accidental reloads.
window.addEventListener("keydown", (e) => {
  if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r")) e.preventDefault();
});
// Ctrl + wheel never zooms the whole window (in Cue, Ctrl held is the peek on the script).
window.addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey) e.preventDefault();
  },
  { passive: false },
);
window.addEventListener("contextmenu", (e) => {
  const el = e.target as HTMLElement;
  if (!el.closest("input, textarea")) e.preventDefault();
});

// The screens (windows "output-<id>") load the same page with ?output=<id> and show only their picture.
const output = new URLSearchParams(location.search).get("output");

createRoot(document.getElementById("root")!).render(<StrictMode>{output ? <OutputPage id={output} /> : <App />}</StrictMode>);
