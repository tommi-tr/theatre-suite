/**
 * The system the interface runs on. The suite is written once with the Windows names of the keys ("Ctrl S"): on a Mac
 * the same command is given with ⌘, and the texts are shown the Mac way. Nothing else in the apps should ask which
 * system it is.
 */
interface KeyLike {
  ctrlKey: boolean;
  metaKey: boolean;
}

export function detectMac(nav: { platform?: string; userAgent?: string } | undefined): boolean {
  return !!nav && (/^Mac/.test(nav.platform ?? "") || /\bMacintosh\b/.test(nav.userAgent ?? ""));
}

export const isMac: boolean = detectMac(typeof navigator === "undefined" ? undefined : navigator);

/** Is the command key of the shortcuts held? Ctrl on Windows and Linux, ⌘ on a Mac. */
export const modKey = (e: KeyLike, mac: boolean = isMac): boolean => (mac ? e.metaKey : e.ctrlKey);

/** Name of `KeyboardEvent.key` for the command key alone (interfaces that react while it is held). */
export const MOD_KEY_NAME: "Meta" | "Control" = isMac ? "Meta" : "Control";

/** The order in which a Mac writes the modifiers: ⌥ ⇧ ⌘. */
const MAC_ORDER = ["⌥", "⇧", "⌘"];
const MAC_SIGN: Record<string, string> = { ctrl: "⌘", alt: "⌥", shift: "⇧", maiusc: "⇧", canc: "⌦", del: "⌦", delete: "⌦", backspace: "⌫" };
const GROUP = /\b(?:Ctrl|Alt|Shift|Maiusc)(?:\s*\+\s*|\s+)(?:(?:Ctrl|Alt|Shift|Maiusc)(?:\s*\+\s*|\s+))*(?:Canc|Del|Delete|Backspace|Enter|Invio|Esc|F\d{1,2}|[A-Z0-9](?![\p{L}\p{N}])|[.,;+−←→↑↓-])/gu;
const ALONE = /\bCtrl\b/g;

/**
 * Rewrites the shortcuts inside a text the Mac way: "Save · Ctrl Shift S" → "Save · ⇧⌘S", "hold Ctrl" → "hold ⌘".
 * Used once by the translations and by `Kbd`, so the texts of the apps stay written with Ctrl.
 */
export function macKeys(text: string): string {
  if (!/Ctrl|Alt|Shift|Maiusc/.test(text)) return text;
  return text
    .replace(GROUP, (group) => {
      const parts = group.split(/\s*\+\s*(?=\S)|\s+/).filter(Boolean);
      const key = parts.pop()!;
      const mods = parts.map((p) => MAC_SIGN[p.toLowerCase()] ?? p).sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b));
      return mods.join("") + (MAC_SIGN[key.toLowerCase()] ?? key);
    })
    .replace(ALONE, "⌘");
}

/** A text with shortcuts, as this system writes them. */
export const keysText = (text: string): string => (isMac ? macKeys(text) : text);

/** Writes the menu bar of a Mac in the language of the interface (native side: crates/suite-shell). Nothing elsewhere. */
export function menuLanguage(lang: string): void {
  if (!isMac) return;
  const bridge = (window as unknown as { __TAURI_INTERNALS__?: { invoke: (cmd: string, args: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__;
  bridge?.invoke("plugin:suite-shell|set_language", { lang }).catch(() => undefined);
}
