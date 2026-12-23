import { useT, modKey } from "@theatre-suite/core";
import { Button, Icon, Kbd } from "@theatre-suite/ui";
import { useUi } from "../store/ui";
import { showAction } from "./keys";

/** While locked nothing but the keys of the show (and saving) works. True if the key must be stopped. */
export function lockBlocks(e: KeyboardEvent): boolean {
  if (!useUi.getState().locked) return false;
  const save = modKey(e) && !e.shiftKey && e.key.toLowerCase() === "s";
  return !save && !showAction(e, modKey(e));
}

export function LockButton() {
  const t = useT();
  return <Button variant="ghost" iconOnly icon="lock" aria-label={t("Lock")} title={`${t("Lock: only the keys of the show work, clicks are blocked")} · Ctrl L`} onClick={() => useUi.getState().setLocked(true)} />;
}

/** Covers the window and takes every click; the show stays visible and its keys work. */
export function LockVeil() {
  const t = useT();
  const locked = useUi((s) => s.locked);
  if (!locked) return null;
  return (
    <div className="vd-lock" onWheel={(e) => e.stopPropagation()}>
      <div className="vd-lock__pill">
        <Icon name="lock" size={15} />
        {t("Locked: only the keys of the show work.")}
        <Kbd>Ctrl L</Kbd>
        <Button variant="sm" icon="unlock" onClick={() => useUi.getState().setLocked(false)}>
          {t("Unlock")}
        </Button>
      </div>
    </div>
  );
}
