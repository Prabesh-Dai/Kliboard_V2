import { create } from "zustand";
import { persist } from "zustand/middleware";
import { VOLUME_STORAGE_KEY } from "@/lib/constants";

const UNMUTE_FALLBACK = 0.5;

interface VolumeState {
  level: number;
  muted: boolean;
  setLevel: (level: number) => void;
  toggleMuted: () => void;
}

export const useVolumeStore = create<VolumeState>()(
  persist(
    (set) => ({
      level: 1,
      muted: false,
      setLevel: (level) => set({ level, muted: level === 0 }),
      toggleMuted: () =>
        set((state) =>
          state.muted
            ? { muted: false, level: state.level || UNMUTE_FALLBACK }
            : { muted: true }
        ),
    }),
    { name: VOLUME_STORAGE_KEY }
  )
);
