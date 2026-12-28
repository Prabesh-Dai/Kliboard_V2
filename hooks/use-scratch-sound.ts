"use client";

import { useEffect, useRef, useState } from "react";
import { keepPlaybackSession } from "@/lib/audio-session";
import { createScratchDeck, MAX_SCRATCH_SECONDS, type ScratchDeck } from "@/lib/scratch-deck";
import { useVolumeStore } from "@/stores/volume-store";

export function useScratchSound(src: string, duration: number) {
  const deckRef = useRef<ScratchDeck | null>(null);
  const audibleLevel = useVolumeStore((state) => (state.muted ? 0 : state.level));
  const fitsInMemory = duration > 0 && duration <= MAX_SCRATCH_SECONDS;

  const [build, setBuild] = useState(0);

  useEffect(() => keepPlaybackSession(), []);

  // After time in the background an iPhone can leave the old deck running without sound
  useEffect(() => {
    if (!("audioSession" in navigator)) return;
    function onVisibilityChange() {
      if (document.visibilityState === "visible") setBuild((n) => n + 1);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    const deck = createScratchDeck(() => setBuild((n) => n + 1));
    deckRef.current = deck;
    return () => {
      deckRef.current = null;
      deck?.close();
    };
  }, [build]);

  useEffect(() => {
    deckRef.current?.setVolume(audibleLevel);
  }, [audibleLevel, build]);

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
  }, [src, fitsInMemory, build]);

  return deckRef;
}
