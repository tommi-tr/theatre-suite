import { create } from "zustand";

export type Mode = "prepare" | "show";
export const MODES: Mode[] = ["prepare", "show"];

export type DialogKind = "settings" | "versions" | "newShow" | "screens" | "check" | "text" | "slidesHelp";
export type SettingsTab = "general" | "projection" | "keys" | "about";

export interface Toast {
  message: string;
  kind: "info" | "error";
}

interface UiStore {
  mode: Mode;
  dialog: DialogKind | null;
  settingsTab: SettingsTab;
  toast: Toast | null;
  banner: { kind: "crashRestored" | "crashRestoreAvailable"; data?: string } | null;
  /** Steps and groups selected in Prepare, in the order they were picked; the last one is the one shown. */
  selected: string[];
  /** Groups closed in the list. */
  closed: string[];
  /** Something long is going on ("Copying the video…"), with its progress 0–1 when known. */
  busy: { text: string; progress: number | null } | null;
  /** A text file dropped on the list: the text window opens with it. */
  textDraft: string;
  /** Show: only the safe keys work. */
  locked: boolean;
  setMode: (m: Mode) => void;
  openDialog: (kind: DialogKind) => void;
  openSettings: (tab?: SettingsTab) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  closeDialog: () => void;
  showToast: (message: string, kind?: "info" | "error") => void;
  clearToast: () => void;
  setBanner: (kind: "crashRestored" | "crashRestoreAvailable" | null, data?: string) => void;
  select: (ids: string[]) => void;
  toggleClosed: (id: string) => void;
  setBusy: (busy: UiStore["busy"]) => void;
  setLocked: (locked: boolean) => void;
}

export const useUi = create<UiStore>((set) => ({
  mode: "prepare",
  dialog: null,
  settingsTab: "general",
  toast: null,
  banner: null,
  selected: [],
  closed: [],
  busy: null,
  textDraft: "",
  locked: false,
  setMode: (mode) => set({ mode, locked: false }),
  openDialog: (dialog) => set({ dialog }),
  openSettings: (tab) => set((s) => ({ dialog: "settings", settingsTab: tab ?? s.settingsTab })),
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  closeDialog: () => set({ dialog: null }),
  showToast: (message, kind = "info") => set({ toast: { message, kind } }),
  clearToast: () => set({ toast: null }),
  setBanner: (kind, data) => set({ banner: kind ? { kind, data } : null }),
  select: (selected) => set({ selected }),
  toggleClosed: (id) => set((s) => ({ closed: s.closed.includes(id) ? s.closed.filter((x) => x !== id) : [...s.closed, id] })),
  setBusy: (busy) => set({ busy }),
  setLocked: (locked) => set({ locked }),
}));
