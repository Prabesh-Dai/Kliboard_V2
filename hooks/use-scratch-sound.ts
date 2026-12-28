"use client";

import { useEffect, useRef } from "react";
import { createScratchDeck, MAX_SCRATCH_SECONDS, type ScratchDeck } from "@/lib/scratch-deck";
import { useVolumeStore } from "@/stores/volume-store";

export function useScratchSound(src: string, duration: number) {
  const deckRef = useRef<ScratchDeck | null>(null);
  const audibleLevel = useVolumeStore((state) => (state.muted ? 0 : state.level));
  const fitsInMemory = duration > 0 && duration <= MAX_SCRATCH_SECONDS;

  useEffect(() => {
    const deck = createScratchDeck();
    deckRef.current = deck;
    return () => {
      deckRef.current = null;
      deck?.close();
    };
  }, []);

  useEffect(() => {
    deckRef.current?.setVolume(audibleLevel);
  }, [audibleLevel]);

  useEffect(() => {
    const deck = deckRef.current;
    if (!deck || !fitsInMemory) return;
    const controller = new AbortController();
    deck.load(src, controller.signal).catch((err) => {
      if (!controller.signal.aborted) console.warn("Scratch sound failed to load", err);
    });
    return () => {
      controller.abort();
      deck.unload();
    };
  }, [src, fitsInMemory]);

  return deckRef;
}
