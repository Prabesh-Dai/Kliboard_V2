import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CLIPBOARD_BAR_STORAGE_KEY } from "@/lib/constants";

interface ClipboardBarState {
  isMinimized: boolean;
  setMinimized: (isMinimized: boolean) => void;
}

export const useClipboardBarStore = create<ClipboardBarState>()(
  persist(
    (set) => ({
      isMinimized: false,
      setMinimized: (isMinimized) => set({ isMinimized }),
    }),
    { name: CLIPBOARD_BAR_STORAGE_KEY }
  )
);
