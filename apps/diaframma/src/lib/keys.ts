/** Keyboard helpers: one place knows which key is "the command key" (Ctrl on Windows, ⌘ on a Mac). */

export const isMac = typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent);

/** The command key is held. */
export const mod = (e: { ctrlKey: boolean; metaKey: boolean }) => (isMac ? e.metaKey : e.ctrlKey);
/** No command key, Ctrl or Alt: a plain key (Shift is allowed). */
export const plain = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean }) => !e.ctrlKey && !e.metaKey && !e.altKey;

/** "Ctrl S" or "⌘ S". */
export const modText = (key: string) => (isMac ? `⌘ ${key}` : `Ctrl ${key}`);

export function isTyping(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  if (e.tagName === "INPUT") return !["range", "checkbox", "radio", "button"].includes((e as HTMLInputElement).type);
  return e.tagName === "TEXTAREA" || e.tagName === "SELECT" || e.isContentEditable;
}
