/** The keys of Show. The ones of the remote controls for presentations (Page Down, Page Up, `.`) work too. */
export type ShowAction = "go" | "back" | "pause" | "safety" | "black" | "lock";

export interface ShowKey {
  id: ShowAction;
  label: string;
  hint?: string;
  /** Written as they are shown. */
  keys: string[];
}

export const SHOW_KEYS: ShowKey[] = [
  { id: "go", label: "GO", hint: "Page Down is the “next” button of the remote controls for presentations; F13 is for a pedal.", keys: ["Space", "Page Down", "F13"] },
  { id: "back", label: "Back", keys: ["Backspace", "Page Up"] },
  { id: "pause", label: "Pause", hint: "Video, countdown and slideshow stand still; again to go on.", keys: ["P"] },
  { id: "safety", label: "Safety image", keys: ["T"] },
  { id: "black", label: "Black", keys: ["B", "."] },
  { id: "lock", label: "Lock", hint: "Only the keys of the show work.", keys: ["Ctrl L"] },
];

interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export function showAction(e: KeyLike, mod: boolean): ShowAction | null {
  if (mod) return e.key.toLowerCase() === "l" && !e.altKey ? "lock" : null;
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  switch (e.key) {
    case " ":
    case "PageDown":
    case "F13":
      return "go";
    case "Backspace":
    case "PageUp":
      return "back";
    case ".":
      return "black";
  }
  const k = e.key.toLowerCase();
  return k === "p" ? "pause" : k === "t" ? "safety" : k === "b" ? "black" : null;
}
