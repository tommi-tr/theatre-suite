import { create } from "zustand";

/** The instructions of the controller, in a panel that stays open while one works. */
export const useGuide = create<{ open: boolean; toggle: () => void; show: () => void; close: () => void }>((set) => ({
  open: false,
  toggle: () => set((s) => ({ open: !s.open })),
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}));
