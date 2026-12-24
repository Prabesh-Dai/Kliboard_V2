import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CLIPBOARD_BAR_STORAGE_KEY } from "@/lib/constants";

const MAX_FOLD_HINTS = 3;

interface ClipboardBarState {
  isMinimized: boolean;
  hintsLeft: number;
  setMinimized: (isMinimized: boolean) => void;
  markHintShown: () => void;
}

export const useClipboardBarStore = create<ClipboardBarState>()(
  persist(
    (set) => ({
      isMinimized: false,
      hintsLeft: MAX_FOLD_HINTS,
      setMinimized: (isMinimized) => set({ isMinimized, hintsLeft: 0 }),
      markHintShown: () => set((state) => ({ hintsLeft: Math.max(0, state.hintsLeft - 1) })),
    }),
    { name: CLIPBOARD_BAR_STORAGE_KEY }
  )
);
