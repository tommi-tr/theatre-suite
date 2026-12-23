import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * A panel that opens next to its button, always inside the window (above or below, wherever there is room).
 * A click outside or Esc closes it: while it is open Esc never stops the sound (`.df-menu`, see the keyboard of the modes).
 */
export function Popover({ anchor, onClose, width, label, children }: { anchor: RefObject<HTMLElement | null>; onClose: () => void; width: number; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const p = ref.current?.getBoundingClientRect();
      if (!a || !p) return;
      const left = Math.max(8, Math.min(window.innerWidth - p.width - 8, a.left + a.width / 2 - p.width / 2));
      const below = a.bottom + 6;
      const top = below + p.height <= window.innerHeight - 8 ? below : Math.max(8, a.top - 6 - p.height);
      setAt((x) => (x && Math.abs(x.left - left) < 1 && Math.abs(x.top - top) < 1 ? x : { left, top }));
    };
    place();
    const ro = new ResizeObserver(place);
    if (ref.current) ro.observe(ref.current);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [anchor]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element;
      // A panel opened from this one is part of it.
      if (ref.current?.contains(el) || anchor.current?.contains(el)) return;
      const other = el.closest?.(".df-pop");
      if (other && ref.current && ref.current.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) return;
      close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const all = document.querySelectorAll(".df-pop");
      if (all[all.length - 1] !== ref.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [anchor]);

  return createPortal(
    <div ref={ref} className="df-menu df-pop" role="dialog" aria-label={label} style={{ width, left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? "visible" : "hidden" }}>
      {children}
    </div>,
    document.body,
  );
}
