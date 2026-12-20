import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { LAST_SPACE_STORAGE_KEY } from "@/lib/constants";

interface LastSpaceState {
  name: string | null;
  setLastSpace: (name: string) => void;
  clearLastSpace: () => void;
}

export const useLastSpaceStore = create<LastSpaceState>()(
  persist(
    (set) => ({
      name: null,
      setLastSpace: (name) => set({ name: name.toLowerCase() }),
      clearLastSpace: () => set({ name: null }),
    }),
    { name: LAST_SPACE_STORAGE_KEY }
  )
);

const subscribeToNothing = () => () => {};

export function useLastSpaceName(): string | null {
  const name = useLastSpaceStore((state) => state.name);
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  return hydrated ? name : null;
}
