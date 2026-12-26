import { useEffect, useSyncExternalStore } from "react";

interface ChunkState<T> {
  status: "idle" | "loading" | "ready" | "failed";
  value: T | null;
}

// Unlike React.lazy, a chunk that is already loaded renders at once, with no fallback in between
export function createLazyChunk<T>(name: string, load: () => Promise<T>) {
  const idle: ChunkState<T> = { status: "idle", value: null };
  let state = idle;
  const listeners = new Set<() => void>();

  function setState(next: ChunkState<T>) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  function preload() {
    if (state.status === "loading" || state.status === "ready") return;
    setState({ status: "loading", value: null });
    load().then(
      (value) => setState({ status: "ready", value }),
      (err: unknown) => {
        console.error(`Failed to load ${name}`, err);
        setState({ status: "failed", value: null });
      }
    );
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function useChunk(): ChunkState<T> {
    const current = useSyncExternalStore(
      subscribe,
      () => state,
      () => idle
    );
    useEffect(preload, []);
    return current;
  }

  return { preload, useChunk };
}
