"use client";

import { useRef } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, X } from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";

const controlClass =
  "flex size-9 cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground active:bg-foreground/15 dark:bg-black/50 dark:text-white/90 dark:hover:bg-black/70 dark:hover:text-white dark:active:bg-white/15 disabled:pointer-events-none disabled:opacity-40";

const arrowClass = `${controlClass} absolute top-1/2 -translate-y-1/2 player-stack:top-auto player-stack:bottom-[calc(max(1rem,env(safe-area-inset-bottom))-0.25rem)] player-stack:size-11 player-stack:translate-y-0`;

const pillClass =
  "relative flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-xs bg-surface-container-high text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground active:bg-foreground/15 dark:bg-black/50 dark:text-white/90 dark:hover:bg-black/70 dark:hover:text-white dark:active:bg-white/15 disabled:pointer-events-none disabled:opacity-60";

const SWIPE_PX = 10;

// After a quick swipe the browser treats the next tap as stopping a scroll and drops its click
function keepTapsAfterSwipes(area: HTMLDivElement | null) {
  if (!area) return;
  let start = { x: 0, y: 0 };
  function onTouchStart(e: TouchEvent) {
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  function onTouchMove(e: TouchEvent) {
    if (!e.cancelable || e.touches.length > 1) return;
    const moved = Math.hypot(e.touches[0].clientX - start.x, e.touches[0].clientY - start.y);
    if (moved > SWIPE_PX) e.preventDefault();
  }
  area.addEventListener("touchstart", onTouchStart, { passive: true });
  area.addEventListener("touchmove", onTouchMove, { passive: false });
  return () => {
    area.removeEventListener("touchstart", onTouchStart);
    area.removeEventListener("touchmove", onTouchMove);
  };
}

interface LightboxShellProps {
  open: boolean;
  item: { filename: string; signed_url: string | null } | null;
  index: number;
  count: number;
  onClose: () => void;
  onStep: (delta: number) => void;
  onDownload: () => void;
  downloading: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  popupRef: React.RefObject<HTMLDivElement | null>;
  initialFocus: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export function LightboxShell({
  open,
  item,
  index,
  count,
  onClose,
  onStep,
  onDownload,
  downloading,
  onKeyDown,
  popupRef,
  initialFocus,
  children,
}: LightboxShellProps) {
  const hasMany = count > 1;
  const pressedBackdropRef = useRef(false);

  function handleKeyDown(e: React.KeyboardEvent) {
    onKeyDown?.(e);
    if (e.defaultPrevented || (e.target as HTMLElement).closest("[data-player-control]")) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onStep(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onStep(1);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPortal>
        <DialogOverlay className="bg-background/97 dark:bg-black/92 duration-150 supports-backdrop-filter:backdrop-blur-none" />
        <DialogPrimitive.Popup
          ref={popupRef}
          onKeyDown={handleKeyDown}
          initialFocus={initialFocus}
          className="fixed inset-0 z-50 flex flex-col outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fill-mode-forwards data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          {item && (
            <>
              <div className="flex items-center gap-3 px-4 pt-4">
                <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-heading text-sm text-foreground/80 dark:text-white/80">
                  {item.filename}
                </DialogPrimitive.Title>
                {hasMany && (
                  <p className="shrink-0 font-mono text-xs text-muted-foreground dark:text-white/50">
                    {index + 1} / {count}
                  </p>
                )}
                <DialogPrimitive.Close className={controlClass} aria-label="Close">
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>

              <div
                ref={keepTapsAfterSwipes}
                className="flex min-h-0 flex-1 items-center justify-center p-4"
                onPointerDown={(e) => {
                  pressedBackdropRef.current = e.target === e.currentTarget;
                }}
                onClick={(e) => {
                  if (pressedBackdropRef.current && e.target === e.currentTarget) onClose();
                }}
              >
                {children}

                {hasMany && (
                  <>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onStep(-1)}
                      className={`${arrowClass} left-4 player-stack:left-3`}
                      aria-label="Previous file"
                    >
                      <ChevronLeft className="size-5" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onStep(1)}
                      className={`${arrowClass} right-4 player-stack:right-3`}
                      aria-label="Next file"
                    >
                      <ChevronRight className="size-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={onDownload}
                  disabled={downloading || !item.signed_url}
                  className={pillClass}
                >
                  {downloading ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                  Download
                </button>
                {item.signed_url && (
                  <a
                    href={item.signed_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open original"
                    className={pillClass}
                  >
                    <ExternalLink className="size-3.5" />
                    <span className={hasMany ? "max-[24rem]:hidden" : ""}>Open original</span>
                  </a>
                )}
              </div>
            </>
          )}
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
