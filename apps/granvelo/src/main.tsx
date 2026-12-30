import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "@theatre-suite/ui/theme.css";
import "./app.css";
import { thisSide } from "./side/link";

/** The same page is the main window and, with `?side=`, the windows next to it: each one loads only its part. */
const App = lazy(() => import("./App").then((m) => ({ default: m.App })));
const SideApp = lazy(() => import("./side/SideApp").then((m) => ({ default: m.SideApp })));
const side = thisSide();

// This is an app, not a web page: no browser menu, no accidental reloads.
window.addEventListener("keydown", (e) => {
  if (e.key === "F5" || (e.ctrlKey && e.key.toLowerCase() === "r")) e.preventDefault();
});
window.addEventListener("contextmenu", (e) => {
  const el = e.target as HTMLElement;
  if (!el.closest("input, textarea")) e.preventDefault();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={null}>{side ? <SideApp side={side} /> : <App />}</Suspense>
  </StrictMode>,
);
