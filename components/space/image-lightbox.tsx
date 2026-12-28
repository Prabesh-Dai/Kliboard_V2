"use client";

import { useEffect, useState } from "react";
import { LightboxShell } from "@/components/space/lightbox-shell";
import { TiltSurface } from "@/components/space/tilt-surface";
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

export function ImageLightbox<T extends LightboxImage>({
  images,
  openId,
  onOpenIdChange,
  onDownload,
  downloadingId,
}: ImageLightboxProps<T>) {
  const openIndex = openId ? images.findIndex((img) => img.id === openId) : -1;
  const current = openIndex >= 0 ? images[openIndex] : null;
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [lastShown, setLastShown] = useState<T | null>(null);
  if (current && current !== lastShown) setLastShown(current);
  const image = current ?? lastShown;
  const index = image ? images.findIndex((img) => img.id === image.id) : -1;

  useEffect(() => {
    if (openId && openIndex === -1) onOpenIdChange(null);
  }, [openId, openIndex, onOpenIdChange]);

  function step(delta: number) {
    if (images.length < 2 || openIndex < 0) return;
    const next = (openIndex + delta + images.length) % images.length;
    onOpenIdChange(images[next].id);
  }

  return (
    <LightboxShell
      open={Boolean(current)}
      item={image}
      index={index}
      count={images.length}
      noun="image"
      onClose={() => onOpenIdChange(null)}
      onStep={step}
      onDownload={() => image && onDownload(image)}
      downloading={image ? downloadingId === image.id : false}
    >
      {image?.signed_url ? (
        <div key={image.id} className="relative flex items-center justify-center [perspective:1200px]">
          {loadedId !== image.id && <Skeleton className="absolute size-48 rounded-lg" />}
          <TiltSurface
            className={`rounded-lg transition-opacity duration-200 ${loadedId === image.id ? "opacity-100" : "opacity-0"}`}
          >
            <img
              src={image.signed_url}
              alt={image.filename}
              draggable={false}
              onLoad={() => setLoadedId(image.id)}
              className="block max-h-[calc(100dvh-10rem)] max-w-[calc(100vw-3rem)] object-contain md:max-w-[calc(100vw-10rem)]"
            />
          </TiltSurface>
        </div>
      ) : (
        <p className="text-sm text-white/70">Image link unavailable</p>
      )}
    </LightboxShell>
  );
}
