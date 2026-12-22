"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, ClipboardPaste, Copy, Loader2 } from "lucide-react";
import { baseTransition } from "@/lib/animations";

interface ClipboardBarProps {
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

const BUTTON_CLASS =
  "flex h-8 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-[10px] font-medium uppercase tracking-widest text-foreground transition-all hover:bg-primary/10 active:scale-95 active:bg-primary/25 active:duration-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

export function ClipboardBar({
  canCopy,
  isCopying = false,
  copied,
  showPaste,
  isPasting,
  onCopy,
  onPaste,
  avoidElement,
}: ClipboardBarProps) {
  const pillRef = useRef<HTMLDivElement>(null);
  const [isCovering, setIsCovering] = useState(false);

  useEffect(() => {
    const pill = pillRef.current;
    if (!avoidElement || !pill) return;

    let observer: IntersectionObserver | null = null;
    const observe = () => {
      observer?.disconnect();
      const pillTop = window.innerHeight - pill.offsetHeight - parseFloat(getComputedStyle(pill.parentElement!).paddingBottom);
      const hiddenAbove = Math.max(0, Math.round(pillTop - AVOID_MARGIN_PX));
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
  }, [avoidElement]);

  const isHidden = Boolean(avoidElement) && isCovering;

  return (
    <div
      data-clipboard-bar
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[calc(env(safe-area-inset-bottom)+1.5rem)] md:hidden"
    >
      <motion.div
        ref={pillRef}
        initial={false}
        animate={{ opacity: isHidden ? 0 : 1, y: isHidden ? 12 : 0 }}
        transition={baseTransition}
        aria-hidden={isHidden}
        className={`flex gap-0.5 rounded-lg bg-surface-container-lowest p-1 shadow-[0px_10px_28px_rgba(0,0,0,0.35)] ring-1 ring-primary/30 dark:bg-surface-bright ${
          isHidden ? "" : "pointer-events-auto"
        }`}
      >
        <button
          type="button"
          onClick={onCopy}
          disabled={!canCopy || isCopying}
          tabIndex={isHidden ? -1 : undefined}
          className={`${BUTTON_CLASS} w-24 justify-center`}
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
        {showPaste && (
          <button
            type="button"
            onClick={onPaste}
            disabled={isPasting}
            tabIndex={isHidden ? -1 : undefined}
            className={BUTTON_CLASS}
          >
            {isPasting ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
            ) : (
              <ClipboardPaste className="size-3.5 text-muted-foreground" />
            )}
            Paste
          </button>
        )}
      </motion.div>
    </div>
  );
}
