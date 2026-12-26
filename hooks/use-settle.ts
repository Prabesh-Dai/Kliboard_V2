"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { useReducedMotion } from "motion/react";
import { DURATION, EASE_GENTLE } from "@/lib/animations";

const MIN_CHANGE_PX = 2;

// Slides loaded blocks from where their placeholders were. Runs once per load and never re-lays out the page
export function useSettle(rootRef: RefObject<HTMLElement | null>, loading: boolean) {
  const reduceMotion = useReducedMotion();
  const wasLoading = useRef(loading);

  useLayoutEffect(() => {
    const finishedLoading = wasLoading.current && !loading;
    wasLoading.current = loading;
    const root = rootRef.current;
    if (!root || !finishedLoading || reduceMotion) return;

    const moves = Array.from(root.querySelectorAll<HTMLElement>("[data-settle]")).flatMap((block) => {
      const placeholder = root.querySelector(`[data-settle-from="${block.dataset.settle}"]`);
      if (!placeholder) return [];
      const from = placeholder.getBoundingClientRect();
      const to = block.getBoundingClientRect();
      return [{ block, offset: from.top - to.top, growth: Math.max(0, to.height - from.height) }];
    });

    for (const { block, offset, growth } of moves) {
      if (Math.abs(offset) < MIN_CHANGE_PX && growth < MIN_CHANGE_PX) continue;
      block.animate(
        [
          { transform: `translateY(${offset}px)`, clipPath: `inset(-2px -2px ${growth}px -2px round 8px)` },
          { transform: "none", clipPath: "inset(-2px -2px -2px -2px round 8px)" },
        ],
        { duration: DURATION.medium * 1000, easing: `cubic-bezier(${EASE_GENTLE.join(",")})` }
      );
    }
  }, [loading, reduceMotion, rootRef]);
}
