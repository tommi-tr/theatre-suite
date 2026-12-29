import { useEffect, useRef, useState } from "react";
import { usePadState, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { printSheets } from "../../print/printLayer";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { useGuide } from "./guideStore";
import { PadPage, PadSheet } from "./PadPage";
import "../../print/print.css";
import "./pad.css";

/**
 * The instructions of the controller in a panel over the window: not a dialog, so the controller goes on working and the
 * buttons pressed light up on the drawing. It is dragged by its title and resized from its corner.
 */
export function PadGuide() {
  const open = useGuide((s) => s.open);
  return open ? <Panel /> : null;
}

function Panel() {
  const t = useT();
  const map = useSettings((s) => s.settings.padMap);
  const { pad, down } = usePadState();
  const ref = useRef<HTMLElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const kind = pad?.kind ?? "playstation";

  // At the bottom right at first; always with its title inside the window.
  useEffect(() => {
    const fit = () =>
      setAt((p) => {
        const w = ref.current?.offsetWidth ?? 760;
        const h = ref.current?.offsetHeight ?? 560;
        const q = p ?? { x: innerWidth - w - 16, y: innerHeight - h - 40 };
        return { x: Math.max(8, Math.min(q.x, innerWidth - 120)), y: Math.max(8, Math.min(q.y, innerHeight - 60)) };
      });
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);

  const print = () => printSheets([{ sheet: <PadSheet t={t} map={map} kind={kind} />, paper: { widthMm: 297, heightMm: 210, marginMm: 10 }, title: t("Granvelo · controller") }]).catch((e) => useUi.getState().showToast(String(e), "error"));

  return (
    <section ref={ref} className="gv-guide" aria-label={t("Controller instructions")} style={at ? { left: at.x, top: at.y } : { visibility: "hidden" }}>
      <header
        className="gv-guide__head"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button") || !at) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { dx: e.clientX - at.x, dy: e.clientY - at.y };
        }}
        onPointerMove={(e) => {
          const g = grab.current;
          if (g) setAt({ x: Math.max(8 - 600, Math.min(e.clientX - g.dx, innerWidth - 120)), y: Math.max(8, Math.min(e.clientY - g.dy, innerHeight - 60)) });
        }}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
      >
        <span className="gv-guide__title">
          <Icon name="gamepad" size={17} />
          {t("Controller instructions")}
        </span>
        <span className="ts-spacer" />
        <Button variant="sm" icon="printer" onClick={() => void print()} title={t("Prints one A4 sheet, or makes a PDF")}>
          {t("Print or PDF")}
        </Button>
        <Button variant="sm" icon="phone" onClick={() => useUi.getState().openDialog("phone")} title={t("The page “Controller” of the phone remote shows these instructions")}>
          {t("On the phone")}
        </Button>
        <Button variant="ghost" iconOnly icon="x" aria-label={t("Close")} onClick={() => useGuide.getState().close()} />
      </header>
      <div className="gv-guide__body">
        <PadPage t={t} map={map} kind={kind} down={down} />
      </div>
    </section>
  );
}
