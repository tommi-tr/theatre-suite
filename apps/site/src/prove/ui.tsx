import type { ComponentChildren, JSX, TargetedFocusEvent, TargetedKeyboardEvent } from "preact";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Answer, Lang } from "@theatre-suite/rehearsals";
import type { Strings } from "./strings";

/* Small pieces shared by the pages of the rehearsals, in the look of the site. */

const PATHS = {
  yes: "M5 12.5l4.5 4.5L19 7.5",
  maybe: "M8.6 9a3.5 3.5 0 1 1 5.2 3.1c-1.2.7-1.8 1.4-1.8 2.7M12 18.4v.1",
  no: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  none: "M8 12h8",
  plus: "M12 5v14M5 12h14",
  trash: "M4.5 7h15M10 4h4M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5",
  pencil: "M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z",
  copy: "M9 9h10.5v10.5H9zM5.5 15H4.5V4.5H15v1",
  share: "M12 15V4M8 7.5L12 3.5l4 4M5 12.5v7h14v-7",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  unlock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.7-1.4",
  calendar: "M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4",
  print: "M7 9V4h10v5M7 17H4.5V9h15v8H17M7 14h10v6H7z",
  down: "M6 9.5l6 6 6-6",
  up: "M6 14.5l6-6 6 6",
  gear: "M5 7h14M5 12h14M5 17h14M9 5v4M15 10v4M8 15v4",
  users: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.4-3.6 3-5.5 6.5-5.5s6.1 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.9c2 .7 3.2 2.4 3.5 5.1",
  grip: "M9 6v.1M15 6v.1M9 12v.1M15 12v.1M9 18v.1M15 18v.1",
  key: "M14.5 13.5a4.5 4.5 0 1 0-4-2.5L4 17.5V20h3v-2h2v-2h2l1.2-1.5M16 8v.1",
  file: "M6.5 3.5h7l4 4v13h-11zM13.5 3.5v4h4",
  note: "M5 5h14v10h-7l-4 4v-4H5z",
  warn: "M12 4.5L21 19.5H3zM12 10v4.5M12 17v.1",
  text: "M5 6h14M5 10.5h14M5 15h9",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, weight = 2 }: { name: IconName; size?: number; weight?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={weight} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

type ButtonProps = JSX.IntrinsicElements["button"] & { icon?: IconName; look?: "dark" | "line" | "plain" | "danger"; small?: boolean };

export function Button({ icon, look = "line", small, children, class: cls = "", type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} class={`btn btn--${look} ${small ? "btn--sm" : ""} ${cls}`} {...rest}>
      {icon && <Icon name={icon} size={small ? 16 : 18} />}
      {children}
    </button>
  );
}

/** Icon only: the label is read aloud and shown when the mouse stops on it. */
export function IconButton({ icon, label, class: cls = "", ...rest }: JSX.IntrinsicElements["button"] & { icon: IconName; label: string }) {
  return (
    <button type="button" class={`pv-icon ${cls}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

async function toClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and windows without permission: the old way.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    (document.querySelector("dialog[open]") ?? document.body).append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function CopyButton({ t, text, label, look = "dark", small, onCopy }: { t: Strings; text: string; label?: string; look?: "dark" | "line"; small?: boolean; onCopy?: () => void }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => setDone(false), 1800);
    return () => clearTimeout(id);
  }, [done]);
  return (
    <Button
      look={look}
      small={small}
      icon={done ? "yes" : "copy"}
      onClick={async () => {
        if (await toClipboard(text)) {
          setDone(true);
          onCopy?.();
        }
      }}
    >
      <span aria-live="polite">{done ? t.copied : (label ?? t.copy)}</span>
    </Button>
  );
}

/** Native share sheet of phones: the text goes only where the person chooses. */
export function ShareButton({ t, text, small }: { t: Strings; text: string; small?: boolean }) {
  if (typeof navigator.share !== "function") return null;
  return (
    <Button small={small} icon="share" onClick={() => void navigator.share({ text }).catch(() => {})}>
      {t.share}
    </Button>
  );
}

/** A link in full, selectable, with its copy button. */
export function LinkBox({ t, url, label, look, onCopy }: { t: Strings; url: string; label: string; look?: "dark" | "line"; onCopy?: () => void }) {
  const id = useId();
  return (
    <div class="pv-link">
      <label class="pv-label" for={id}>
        {label}
      </label>
      <div class="pv-link__row">
        <input id={id} class="pv-input mono" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        <CopyButton t={t} text={url} label={t.copyLink} look={look} onCopy={onCopy} />
      </div>
    </div>
  );
}

/** A text ready to paste. */
export function TextBox({ t, text, label }: { t: Strings; text: string; label: string }) {
  return (
    <div class="pv-text">
      <div class="pv-label">{label}</div>
      <pre class="pv-text__body" tabIndex={0}>
        {text}
      </pre>
      <div class="pv-row">
        <CopyButton t={t} text={text} label={t.copyText} />
        <ShareButton t={t} text={text} />
      </div>
    </div>
  );
}

export function Dialog({ t, title, onClose, children, footer, wide }: { t: Strings; title: string; onClose: () => void; children: ComponentChildren; footer?: ComponentChildren; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const here = useRef(true);
  // Before the first paint: a quick Escape must already find it open.
  useLayoutEffect(() => {
    const d = ref.current;
    const from = document.activeElement as HTMLElement | null;
    d?.showModal();
    // The first field, if there is one marked; otherwise the title, so it is read aloud.
    d?.querySelector<HTMLElement>("[data-focus]")?.focus();
    return () => {
      here.current = false;
      d?.close();
      if (from?.isConnected) from.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      class={`pv-dialog ${wide ? "pv-dialog--wide" : ""}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Some browsers close it without asking first (a second Escape, the back gesture).
      onClose={() => here.current && onClose()}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div class="pv-dialog__in">
        <div class="pv-dialog__head">
          <h2 id={id} tabIndex={-1}>
            {title}
          </h2>
          <IconButton icon="no" label={t.close} onClick={onClose} />
        </div>
        <div class="pv-dialog__body">{children}</div>
        {footer && <div class="pv-dialog__foot">{footer}</div>}
      </div>
    </dialog>
  );
}

/** A yes or no question before something that cannot be undone. */
export function Ask({ t, title, text, yes, onYes, onClose }: { t: Strings; title: string; text: string; yes: string; onYes: () => void | Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      t={t}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} data-focus>
            {t.cancel}
          </Button>
          <Button
            look="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onYes();
              setBusy(false);
            }}
          >
            {yes}
          </Button>
        </>
      }
    >
      <p>{text}</p>
    </Dialog>
  );
}

export function Field({ label, hint, error, children, class: cls = "" }: { label: string; hint?: string; error?: string; children: (id: string, describedBy: string | undefined) => ComponentChildren; class?: string }) {
  const id = useId();
  const note = error || hint;
  return (
    <div class={`pv-field ${cls}`}>
      <label class="pv-label" for={id}>
        {label}
      </label>
      {children(id, note ? `${id}-h` : undefined)}
      {note && (
        <p id={`${id}-h`} class={error ? "pv-error" : "pv-hint"}>
          {note}
        </p>
      )}
    </div>
  );
}

export const onEnter = (f: () => void) => (e: TargetedKeyboardEvent<HTMLElement>) => {
  if (e.key === "Enter" && !e.isComposing) {
    e.preventDefault();
    f();
  }
};

/** The mark of an answer: a shape and a colour, and the word for those who listen. */
export function Mark({ t, state, size = 18 }: { t: Strings; state: Answer["state"] | "none"; size?: number }) {
  return (
    <span class={`pv-mark pv-mark--${state}`}>
      <Icon name={state} size={size} weight={2.6} />
      <span class="pv-sr">{t[state]}</span>
    </span>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset class="pv-seg">
      <legend class="pv-sr">{label}</legend>
      {options.map((o) => (
        <label key={o.value} class="pv-seg__item">
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="pv-switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="pv-switch__track" aria-hidden="true" />
      <span>
        <span class="pv-switch__label">{label}</span>
        {hint && <span class="pv-hint">{hint}</span>}
      </span>
    </label>
  );
}

export function Empty({ title, text, children }: { title: string; text: string; children?: ComponentChildren }) {
  return (
    <div class="pv-empty">
      <h2>{title}</h2>
      <p>{text}</p>
      {children && <div class="pv-row pv-row--center">{children}</div>}
    </div>
  );
}

/** The whole page instead of the content: link not valid, service not active. */
/** Always in sight where people write: the pages keep names, so as little as possible must end up in them. */
export function Care({ t, lang }: { t: Strings; lang: Lang }) {
  return (
    <aside class="callout callout--warn pv-care">
      <p class="callout__t">{t.careTitle}</p>
      <p>
        {t.careText} <a href={`${lang === "en" ? "/en" : ""}/privacy/#prove`}>{t.tPrivacy}</a>
      </p>
    </aside>
  );
}

export function Notice({ title, text, href, link }: { title: string; text: string; href?: string; link?: string }) {
  return (
    <div class="wrap wrap--narrow pv-notice" role="status">
      <h1 class="title">{title}</h1>
      <p class="lead">{text}</p>
      {href && (
        <p>
          <a class="btn btn--dark" href={href}>
            {link}
          </a>
        </p>
      )}
    </div>
  );
}

export interface ToastData {
  text: string;
  undo?: () => void;
}

export function Toast({ t, toast, onClose }: { t: Strings; toast: ToastData | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(onClose, toast.undo ? 8000 : 4500);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <div class="pv-toasts" role="status">
      {toast && (
        <div class="pv-toast">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                onClose();
              }}
            >
              {t.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Arrow keys move inside a table of buttons marked `data-cell`; Tab enters and leaves it. */
export function tableKeys(e: TargetedKeyboardEvent<HTMLElement>): void {
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]");
  if (!step || !cell) return;
  const [r, c] = cell.dataset.cell!.split(",").map(Number);
  const next = e.currentTarget.querySelector<HTMLElement>(`[data-cell="${r + step[0]},${c + step[1]}"]`);
  if (!next) return;
  e.preventDefault();
  next.focus();
}

/** Keeps one cell of the table reachable with Tab: the last one used. */
export function tableFocus(e: TargetedFocusEvent<HTMLElement>): void {
  const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]");
  if (!cell) return;
  for (const x of e.currentTarget.querySelectorAll<HTMLElement>('[data-cell][tabindex="0"]')) x.tabIndex = -1;
  cell.tabIndex = 0;
}

export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileName = (s: string): string => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "prove";

export function errorText(t: Strings, code: string): string {
  if (code === "offline") return t.eOffline;
  if (code === "too_many") return t.eMany;
  if (code === "bad_request" || code === "json_only") return t.eBad;
  if (code === "too_large") return t.eLimit;
  if (code === "full") return t.eFull;
  if (code === "inactive") return t.inactiveText;
  return t.eStorage;
}

/**
 * Keeps the page fresh: while it is visible and someone is using it, and as soon as one comes back to
 * it. A page forgotten open stops asking, so the free database can sleep.
 */
const IDLE = 10 * 60_000;
export function useRefresh(refresh: () => void, seconds: number): void {
  useEffect(() => {
    let last = Date.now();
    let touched = Date.now();
    const go = () => {
      last = Date.now();
      refresh();
    };
    const id = setInterval(() => document.visibilityState === "visible" && Date.now() - touched < IDLE && go(), seconds * 1000);
    const back = () => document.visibilityState === "visible" && Date.now() - last > 3000 && go();
    const touch = () => {
      const slept = Date.now() - touched >= IDLE;
      touched = Date.now();
      if (slept) back();
    };
    for (const e of ["pointerdown", "pointermove", "keydown", "scroll", "focus"]) window.addEventListener(e, touch, { passive: true });
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    window.addEventListener("online", back);
    return () => {
      clearInterval(id);
      for (const e of ["pointerdown", "pointermove", "keydown", "scroll", "focus"]) window.removeEventListener(e, touch);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
      window.removeEventListener("online", back);
    };
  }, []);
}
