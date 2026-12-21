"use client";

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, X } from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

export interface LightboxImage {
  id: string;
  filename: string;
  signed_url: string | null;
}

interface ImageLightboxProps<T extends LightboxImage> {
  images: T[];
  openId: string | null;
  onOpenIdChange: (id: string | null) => void;
  onDownload: (image: T) => void;
  downloadingId: string | null;
}

const controlClass =
  "flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/50 text-white/90 transition-colors hover:bg-black/70 hover:text-white disabled:pointer-events-none disabled:opacity-40";

export function ImageLightbox<T extends LightboxImage>({
  images,
  openId,
  onOpenIdChange,
  onDownload,
  downloadingId,
}: ImageLightboxProps<T>) {
  const index = openId ? images.findIndex((img) => img.id === openId) : -1;
  const current = index >= 0 ? images[index] : null;
  const hasMany = images.length > 1;
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [lastShown, setLastShown] = useState<T | null>(null);
  if (current && current !== lastShown) setLastShown(current);
  const image = current ?? lastShown;

  useEffect(() => {
    if (openId && index === -1) onOpenIdChange(null);
  }, [openId, index, onOpenIdChange]);

  function step(delta: number) {
    if (!hasMany || index < 0) return;
    const next = (index + delta + images.length) % images.length;
    onOpenIdChange(images[next].id);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    }
  }

  const isDownloading = image ? downloadingId === image.id : false;

  return (
    <Dialog open={Boolean(current)} onOpenChange={(open) => !open && onOpenIdChange(null)}>
      <DialogPortal>
        <DialogOverlay className="bg-black/85 supports-backdrop-filter:backdrop-blur-sm" />
        <DialogPrimitive.Popup
          onKeyDown={handleKeyDown}
          className="fixed inset-0 z-50 flex flex-col outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
        >
          {image && (
            <>
              <div className="flex items-center gap-3 px-4 pt-4">
                <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-heading text-sm text-white/80">
                  {image.filename}
                </DialogPrimitive.Title>
                {hasMany && (
                  <p className="shrink-0 font-mono text-xs text-white/50">
                    {index + 1} / {images.length}
                  </p>
                )}
                <DialogPrimitive.Close className={controlClass} aria-label="Close">
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>

              <div
                className="relative flex min-h-0 flex-1 items-center justify-center p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) onOpenIdChange(null);
                }}
              >
                {image.signed_url ? (
                  <>
                    {loadedId !== image.id && (
                      <Skeleton className="absolute size-48 rounded-lg" />
                    )}
                    <img
                      key={image.id}
                      src={image.signed_url}
                      alt={image.filename}
                      onLoad={() => setLoadedId(image.id)}
                      className={`max-h-full max-w-full rounded-sm object-contain shadow-[0px_24px_48px_rgba(0,0,0,0.4)] transition-opacity duration-200 ${loadedId === image.id ? "opacity-100" : "opacity-0"}`}
                    />
                  </>
                ) : (
                  <p className="text-sm text-white/70">Image link unavailable</p>
                )}

                {hasMany && (
                  <>
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      className={`${controlClass} absolute top-1/2 left-4 -translate-y-1/2`}
                      aria-label="Previous image"
                    >
                      <ChevronLeft className="size-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      className={`${controlClass} absolute top-1/2 right-4 -translate-y-1/2`}
                      aria-label="Next image"
                    >
                      <ChevronRight className="size-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => onDownload(image)}
                  disabled={isDownloading || !image.signed_url}
                  className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-black/50 px-4 text-xs text-white/90 transition-colors hover:bg-black/70 hover:text-white disabled:pointer-events-none disabled:opacity-60"
                >
                  {isDownloading ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                  Download
                </button>
                {image.signed_url && (
                  <a
                    href={image.signed_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-9 items-center gap-2 rounded-full bg-black/50 px-4 text-xs text-white/90 transition-colors hover:bg-black/70 hover:text-white"
                  >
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
