"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from "motion/react";
import { Check, ClipboardPaste, Copy, Loader2 } from "lucide-react";
import { baseTransition, DURATION, EASE_OUT } from "@/lib/animations";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useClipboardBarStore } from "@/stores/clipboard-bar-store";

interface ClipboardBarProps {
  isPageSettled: boolean;
  canCopy: boolean;
  isCopying?: boolean;
  copied: boolean;
  showPaste: boolean;
  isPasting: boolean;
  onCopy: () => void;
  onPaste: () => void;
  avoidElement?: HTMLElement | null;
}

const AVOID_MARGIN_PX = 8;
const HEIGHT_PX = { open: 46, minimized: 22 };
const HANDLE_WIDTH_PX = { open: 44, minimized: 68 };
const DRAG_DISTANCE_PX = 36;
const FLICK_VELOCITY = 300;
const ENTER_DELAY_S = 0.4;
const EXPAND_DELAY_S = 0.7;
const HINT_DELAY_MS = 3000;
const HINT_DURATION_S = 1.6;

const BUTTON_CLASS =
  "flex h-full w-26 shrink-0 cursor-pointer items-center justify-center gap-2 text-[10px] font-medium uppercase tracking-widest text-foreground transition-colors hover:bg-primary/10 active:bg-primary/25 active:duration-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

export function ClipboardBar({
  isPageSettled,
  canCopy,
  isCopying = false,
  copied,
  showPaste,
  isPasting,
  onCopy,
  onPaste,
  avoidElement,
}: ClipboardBarProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isCovering, setIsCovering] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const isMinimized = useClipboardBarStore((state) => state.isMinimized);
  const setMinimized = useClipboardBarStore((state) => state.setMinimized);
  const reduceMotion = useReducedMotion();
  const isMobile = useIsMobile();

  const progress = useMotionValue(isMinimized || !reduceMotion ? 1 : 0);
  const stopIntro = useRef<(() => void) | null>(null);
  const dragStart = useRef(0);
  const didDrag = useRef(false);
  const height = useTransform(progress, [0, 1], [HEIGHT_PX.open, HEIGHT_PX.minimized]);
  const handleWidth = useTransform(progress, [0, 1], [HANDLE_WIDTH_PX.open, HANDLE_WIDTH_PX.minimized]);
  const actionWidth = useTransform(progress, [0, 1], ["6.5rem", "0rem"]);
  const actionOpacity = useTransform(progress, [0, 0.5], [1, 0]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!avoidElement || !wrapper) return;

    let observer: IntersectionObserver | null = null;
    const observe = () => {
      observer?.disconnect();
      const barHeight = isMinimized ? HEIGHT_PX.minimized : HEIGHT_PX.open;
      const barTop = window.innerHeight - barHeight - parseFloat(getComputedStyle(wrapper).paddingBottom);
      const hiddenAbove = Math.max(0, Math.round(barTop - AVOID_MARGIN_PX));
      observer = new IntersectionObserver(
        ([entry]) => setIsCovering(entry.isIntersecting),
        { rootMargin: `-${hiddenAbove}px 0px 0px 0px` }
      );
      observer.observe(avoidElement);
    };

    observe();
    window.addEventListener("resize", observe);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", observe);
    };
  }, [avoidElement, isMinimized]);

  useEffect(() => {
    if (!isPageSettled || !isMobile || reduceMotion || useClipboardBarStore.getState().isMinimized) return;

    let animation = animate(progress, 0, {
      delay: EXPAND_DELAY_S,
      duration: DURATION.medium,
      ease: EASE_OUT,
    });
    const hintTimer = setTimeout(() => {
      const { hintsLeft, markHintShown } = useClipboardBarStore.getState();
      const active = document.activeElement;
      const isTyping =
        active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable);
      if (!hintsLeft || isTyping || document.hidden) return;
      markHintShown();
      animation = animate(progress, [0, 1, 1, 0], {
        duration: HINT_DURATION_S,
        times: [0, 0.25, 0.75, 1],
        ease: EASE_OUT,
      });
    }, HINT_DELAY_MS);

    const stop = () => {
      clearTimeout(hintTimer);
      animation.stop();
    };
    stopIntro.current = stop;
    return stop;
  }, [progress, reduceMotion, isMobile, isPageSettled]);

  const foldTo = (target: number) => {
    if (reduceMotion) progress.set(target);
    else animate(progress, target, { duration: DURATION.slow, ease: EASE_OUT });
  };

  const settle = (minimized: boolean) => {
    setMinimized(minimized);
    foldTo(minimized ? 1 : 0);
  };

  const handlePointerDown = () => {
    didDrag.current = false;
    stopIntro.current?.();
  };

  const handlePointerUp = () => {
    if (!didDrag.current) foldTo(isMinimized ? 1 : 0);
  };

  const handlePanStart = () => {
    didDrag.current = true;
    progress.stop();
    dragStart.current = progress.get();
  };

  const handlePan = (_: PointerEvent, { offset }: PanInfo) => {
    progress.set(Math.min(1, Math.max(0, dragStart.current + offset.y / DRAG_DISTANCE_PX)));
  };

  const handlePanEnd = (_: PointerEvent, { velocity }: PanInfo) => {
    const isFlick = Math.abs(velocity.y) > FLICK_VELOCITY;
    settle(isFlick ? velocity.y > 0 : progress.get() > 0.5);
  };

  // A drag that ends on a button still fires a click. Keyboard clicks have detail 0
  const ignoreClickAfterDrag = (event: MouseEvent) => {
    if (didDrag.current && event.detail > 0) event.stopPropagation();
  };

  const isHidden = !isPageSettled || (Boolean(avoidElement) && isCovering);

  return (
    <div
      ref={wrapperRef}
      data-clipboard-bar
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[max(calc(env(safe-area-inset-bottom)+0.5rem),1.25rem)] md:hidden"
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: isHidden ? 0 : 1, y: isHidden ? 12 : 0 }}
        transition={hasEntered ? baseTransition : { ...baseTransition, delay: ENTER_DELAY_S }}
        onAnimationComplete={() => setHasEntered(isPageSettled)}
        style={{ height }}
        inert={isHidden}
        onPointerDownCapture={handlePointerDown}
        onPointerUp={handlePointerUp}
        onClickCapture={ignoreClickAfterDrag}
        onPanStart={handlePanStart}
        onPan={handlePan}
        onPanEnd={handlePanEnd}
        className={`flex touch-none rounded-full bg-surface-container-lowest shadow-[0px_10px_28px_rgba(0,0,0,0.35)] select-none dark:bg-surface-bright ${
          isHidden ? "" : "pointer-events-auto"
        }`}
      >
        <motion.div
          inert={isMinimized}
          style={{ width: actionWidth, opacity: actionOpacity }}
          className="flex justify-end overflow-hidden rounded-l-full"
        >
          <button
            type="button"
            onClick={onCopy}
            disabled={!canCopy || isCopying}
            className={`${BUTTON_CLASS} pl-2`}
          >
            {isCopying ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
            ) : copied ? (
              <Check className="size-3.5 text-primary" />
            ) : (
              <Copy className="size-3.5 text-muted-foreground" />
            )}
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
        </motion.div>
        <motion.button
          type="button"
          onClick={() => settle(progress.get() < 0.5)}
          aria-expanded={!isMinimized}
          aria-label={isMinimized ? "Show copy and paste" : "Hide copy and paste"}
          style={{ width: handleWidth }}
          className={`group relative flex shrink-0 cursor-pointer items-center justify-center rounded-full ${
            isMinimized ? "before:absolute before:-inset-x-4 before:-top-4 before:-bottom-2" : ""
          }`}
        >
          <span className="h-1 w-6.5 rounded-full bg-muted-foreground/70 transition-colors group-active:bg-primary group-active:duration-0" />
        </motion.button>
        {showPaste && (
          <motion.div
            inert={isMinimized}
            style={{ width: actionWidth, opacity: actionOpacity }}
            className="flex overflow-hidden rounded-r-full"
          >
            <button
              type="button"
              onClick={onPaste}
              disabled={isPasting}
              className={`${BUTTON_CLASS} pr-2`}
            >
              {isPasting ? (
                <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
              ) : (
                <ClipboardPaste className="size-3.5 text-muted-foreground" />
              )}
              Paste
            </button>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
