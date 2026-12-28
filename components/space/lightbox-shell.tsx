"use client";

import { useRef } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, X } from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";

export const lightboxControlClass =
  "flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white/90 transition-colors hover:bg-black/70 hover:text-white active:bg-white/15 disabled:pointer-events-none disabled:opacity-40";

const pillClass =
  "flex h-9 cursor-pointer items-center gap-2 rounded-full bg-black/50 px-4 text-xs text-white/90 transition-colors hover:bg-black/70 hover:text-white active:bg-white/15 disabled:pointer-events-none disabled:opacity-60";

interface LightboxShellProps {
  open: boolean;
  item: { filename: string; signed_url: string | null } | null;
  index: number;
  count: number;
  noun: string;
  onClose: () => void;
  onStep: (delta: number) => void;
  onDownload: () => void;
  downloading: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  initialFocus?: React.RefObject<HTMLElement | null>;
  arrowClassName?: string;
  children: React.ReactNode;
}

export function LightboxShell({
  open,
  item,
  index,
  count,
  noun,
  onClose,
  onStep,
  onDownload,
  downloading,
  onKeyDown,
  initialFocus,
  arrowClassName = "",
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
        <DialogOverlay className="bg-black/85 duration-150 supports-backdrop-filter:backdrop-blur-sm" />
        <DialogPrimitive.Popup
          onKeyDown={handleKeyDown}
          initialFocus={initialFocus}
          className="fixed inset-0 z-50 flex flex-col outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fill-mode-forwards data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          {item && (
            <>
              <div className="flex items-center gap-3 px-4 pt-4">
                <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-heading text-sm text-white/80">
                  {item.filename}
                </DialogPrimitive.Title>
                {hasMany && (
                  <p className="shrink-0 font-mono text-xs text-white/50">
                    {index + 1} / {count}
                  </p>
                )}
                <DialogPrimitive.Close className={lightboxControlClass} aria-label="Close">
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>

              <div
                className="relative flex min-h-0 flex-1 items-center justify-center p-4"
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
                      className={`${lightboxControlClass} absolute top-1/2 left-4 -translate-y-1/2 ${arrowClassName}`}
                      aria-label={`Previous ${noun}`}
                    >
                      <ChevronLeft className="size-5" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onStep(1)}
                      className={`${lightboxControlClass} absolute top-1/2 right-4 -translate-y-1/2 ${arrowClassName}`}
                      aria-label={`Next ${noun}`}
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
                  <a href={item.signed_url} target="_blank" rel="noopener noreferrer" className={pillClass}>
                    <ExternalLink className="size-3.5" />
                    Open original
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
