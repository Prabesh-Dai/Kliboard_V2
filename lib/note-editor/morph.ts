import { DURATION, EASE_OUT } from "@/lib/animations";

const MIN_CHANGE_PX = 2;
const EASING = `cubic-bezier(${EASE_OUT.join(",")})`;

// Formatting changes with every cursor move, so it has to feel immediate without jumping
export const FORMAT_MS = 90;
export const FORMAT_TIMING = `${FORMAT_MS}ms ${EASING}`;

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function animateHeight(
  element: HTMLElement,
  before: number,
  { fade = false, onDone }: { fade?: boolean; onDone?: () => void } = {}
) {
  const after = element.offsetHeight;
  if (prefersReducedMotion() || (!fade && Math.abs(after - before) < MIN_CHANGE_PX)) return;
  const animation = element.animate(
    [
      { height: `${before}px`, overflow: "hidden", opacity: fade ? 0 : 1 },
      { height: `${after}px`, overflow: "hidden", opacity: 1 },
    ],
    { duration: DURATION.fast * 1000, easing: EASING }
  );
  if (onDone) animation.addEventListener("finish", onDone);
}
