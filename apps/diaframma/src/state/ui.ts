import { create } from "zustand";
import { api, isTauri } from "../lib/api";

export type Mode = "show" | "console" | "rehearsal";
export type DialogName = "settings" | "guide" | "phone" | "reorder" | "editor" | "versions" | null;

interface UiStore {
  mode: Mode;
  dialog: DialogName;
  /** Track id for the large editor. */
  editorTrackId: string | null;
  toast: { message: string; kind: "info" | "error" } | null;
  /** The deck the keyboard acts on, in the Console. */
  deck: number;
  /** IN of a loop taken by hand, waiting for its OUT (seconds, per deck). */
  loopIn: (number | null)[];
  /** Names of the audio outputs connected now. */
  devices: string[];
  refreshDevices: () => void;
  banner: { kind: "crashRestored" | "crashRestoreAvailable"; data?: string } | null;
  setMode: (m: Mode) => void;
  selectDeck: (deck: number) => void;
  setLoopIn: (deck: number, sec: number | null) => void;
  openDialog: (d: Exclude<DialogName, null>) => void;
  openEditor: (trackId: string) => void;
  closeDialog: () => void;
  showToast: (message: string, kind?: "info" | "error") => void;
  clearToast: () => void;
  setBanner: (kind: "crashRestored" | "crashRestoreAvailable" | null, data?: string) => void;
}

/** Outputs of the preview in a browser. */
const DEMO_OUTPUTS = ["Speakers (Realtek Audio)", "Headphones (WH-1000XM4 Stereo)", "DELL U2419H (NVIDIA High Definition Audio)"];

export const useUi = create<UiStore>((set) => ({
  mode: "show",
  dialog: null,
  editorTrackId: null,
  toast: null,
  banner: null,
  deck: 0,
  loopIn: [null, null, null, null],
  devices: [],
  refreshDevices: () => {
    if (!isTauri) return set({ devices: DEMO_OUTPUTS });
    api.engineDevices().then((devices) => set({ devices })).catch(() => {});
  },
  setMode: (mode) => set({ mode }),
  selectDeck: (deck) => set({ deck }),
  setLoopIn: (deck, sec) => set((s) => ({ loopIn: s.loopIn.map((x, i) => (i === deck ? sec : x)) })),
  openDialog: (dialog) => set({ dialog }),
  openEditor: (editorTrackId) => set({ dialog: "editor", editorTrackId }),
  closeDialog: () => set({ dialog: null }),
  showToast: (message, kind = "info") => set({ toast: { message, kind } }),
  clearToast: () => set({ toast: null }),
  setBanner: (kind, data) => set({ banner: kind ? { kind, data } : null }),
}));
