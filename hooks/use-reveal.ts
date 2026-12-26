"use client";

import { useEffect, useState, type RefObject } from "react";

type Stage = "loading" | "preparing" | "shown";

const ENTRY_ANIMATION = "fade-up";
const SMOOTH_FRAME_MS = 25;
const SMOOTH_FRAMES = 3;
const MAX_WAIT_MS = 600;

function entryAnimationsDone(root: HTMLElement | null): Promise<unknown> {
  const entries = (root?.getAnimations({ subtree: true }) ?? []).filter(
    (animation) => (animation as CSSAnimation).animationName === ENTRY_ANIMATION
  );
  return Promise.allSettled(entries.map((animation) => animation.finished));
}

function onceFramesAreSmooth(callback: () => void): () => void {
  const startedAt = performance.now();
  let previous = startedAt;
  let smoothFrames = 0;
  let frame = requestAnimationFrame(function check() {
    const now = performance.now();
    smoothFrames = now - previous < SMOOTH_FRAME_MS ? smoothFrames + 1 : 0;
    previous = now;
    if (smoothFrames >= SMOOTH_FRAMES || now - startedAt > MAX_WAIT_MS) callback();
    else frame = requestAnimationFrame(check);
  });
  return () => cancelAnimationFrame(frame);
}

// Mounts a loaded view unseen, waits for the browser to finish drawing it, then shows it in one go
export function useReveal(
  rootRef: RefObject<HTMLElement | null>,
  { view, ready }: { view: string; ready: boolean }
) {
  const [stage, setStage] = useState<Stage>(ready ? "preparing" : "loading");
  const [startedReady, setStartedReady] = useState(ready);
  const [currentView, setCurrentView] = useState(view);

  if (view !== currentView) {
    setCurrentView(view);
    if (stage !== "loading" && !ready) {
      setStage("loading");
      setStartedReady(false);
    }
  }

  useEffect(() => {
    if (stage !== "loading" || !ready) return;
    let cancelled = false;
    void entryAnimationsDone(rootRef.current).then(() => {
      if (!cancelled) setStage("preparing");
    });
    return () => {
      cancelled = true;
    };
  }, [stage, ready, rootRef]);

  useEffect(() => {
    if (stage !== "preparing") return;
    return onceFramesAreSmooth(() => setStage("shown"));
  }, [stage]);

  const isPreparing = stage === "preparing";
  return {
    showPlaceholder: stage === "loading" || (isPreparing && !startedReady),
    showContent: stage !== "loading",
    isPreparing,
    startedReady,
  };
}
