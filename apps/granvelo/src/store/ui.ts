import { create } from "zustand";
import type { Id } from "../model/types";

/** The six pages, in the order of the work (selector at the top centre). None has to be finished before the next. */
export type Page = "stage" | "lights" | "addresses" | "desk" | "sequence" | "show";
/** The pages, and the one of the connections (button at the top left). */
export type Mode = Page | "connections";
export const PAGES: readonly Page[] = ["stage", "lights", "addresses", "desk", "sequence", "show"];

export type DialogKind = "settings" | "versions" | "newShow" | "check" | "print" | "groups" | "code";

/** Categories of the Settings window (10_granvelo.md, "Impostazioni"). */
export type SettingsTab = "general" | "preview" | "memories" | "test" | "about";
/** What can be connected to Granvelo. */
export type ConnectionTab = "dmx" | "phone" | "controller" | "sound";

/** What the window of the code writes: the memory on the desk (live or Blind), a saved one, or a new one. */
export type CodeTarget = { kind: "desk" } | { kind: "memory"; id: Id } | { kind: "new" };

export interface Toast {
  message: string;
  kind: "info" | "error";
}

export type BannerKind = "crashRestored" | "crashRestoreAvailable";

interface UiStore {
  mode: Mode;
  /** Where the page of the connections goes back to. */
  page: Page;
  dialog: DialogKind | null;
  settingsTab: SettingsTab;
  connectionTab: ConnectionTab;
  codeTarget: CodeTarget;
  toast: Toast | null;
  banner: { kind: BannerKind; data?: string } | null;
  /** Light with the cursor in the list of lights (the one the properties name first). */
  fixtureId: Id | null;
  /** All lights selected, on every page (several with Ctrl/Shift click); `fixtureId` is one of them. */
  selection: Id[];
  /** Where a Shift range starts. */
  anchorId: Id | null;
  /** Memory to bring into view when the Sequence page opens. */
  sequenceFocusId: Id | null;
  /** Changes the page at once: the interface goes through `switchMode` (Lock, Blind). */
  setMode: (m: Mode) => void;
  openDialog: (kind: DialogKind) => void;
  openSettings: (tab?: SettingsTab) => void;
  setConnectionTab: (tab: ConnectionTab) => void;
  leaveConnections: () => void;
  openCode: (target: CodeTarget) => void;
  setSequenceFocus: (id: Id | null) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  closeDialog: () => void;
  showToast: (message: string, kind?: "info" | "error") => void;
  clearToast: () => void;
  setBanner: (kind: BannerKind | null, data?: string) => void;
  selectFixture: (id: Id | null) => void;
  /** Selects several lights at once; `cursor` = the one with the cursor (default: the last), `anchor` = start of a Shift range (default: the cursor). */
  setSelection: (ids: Id[], cursor?: Id | null, anchor?: Id | null) => void;
}

export const useUi = create<UiStore>((set) => ({
  mode: "stage",
  page: "stage",
  dialog: null,
  settingsTab: "general",
  connectionTab: "dmx",
  codeTarget: { kind: "desk" },
  toast: null,
  banner: null,
  fixtureId: null,
  selection: [],
  anchorId: null,
  sequenceFocusId: null,
  setMode: (mode) => set(mode === "connections" ? { mode } : { mode, page: mode }),
  openDialog: (dialog) => set({ dialog }),
  openSettings: (tab) => set((s) => ({ dialog: "settings", settingsTab: tab ?? s.settingsTab })),
  setConnectionTab: (connectionTab) => set({ connectionTab }),
  leaveConnections: () => set((s) => ({ mode: s.page })),
  openCode: (codeTarget) => set({ dialog: "code", codeTarget }),
  setSequenceFocus: (sequenceFocusId) => set({ sequenceFocusId }),
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  closeDialog: () => set({ dialog: null }),
  showToast: (message, kind = "info") => set({ toast: { message, kind } }),
  clearToast: () => set({ toast: null }),
  setBanner: (kind, data) => set({ banner: kind ? { kind, data } : null }),
  selectFixture: (fixtureId) => set({ fixtureId, selection: fixtureId ? [fixtureId] : [], anchorId: fixtureId }),
  setSelection: (ids, cursor, anchor) => {
    const c = cursor === undefined ? (ids[ids.length - 1] ?? null) : cursor;
    set({ selection: ids, fixtureId: c, anchorId: anchor === undefined ? c : anchor });
  },
}));
