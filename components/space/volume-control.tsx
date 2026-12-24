"use client";

import { Slider } from "@base-ui/react/slider";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { useVolumeStore } from "@/stores/volume-store";

const LOUD_LEVEL = 0.65;

interface VolumeControlProps {
  className?: string;
  sliderClassName?: string;
}

export function VolumeControl({ className = "", sliderClassName = "" }: VolumeControlProps) {
  const level = useVolumeStore((state) => state.level);
  const muted = useVolumeStore((state) => state.muted);
  const setLevel = useVolumeStore((state) => state.setLevel);
  const toggleMuted = useVolumeStore((state) => state.toggleMuted);
  const audibleLevel = muted ? 0 : level;

  return (
    <div
      data-player-control
      className={`hidden min-w-0 cursor-default items-center gap-1 pointer-fine:flex ${className}`}
    >
      <button
        type="button"
        onClick={toggleMuted}
        aria-label={muted ? "Unmute" : "Mute"}
        className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground active:bg-primary/25"
      >
        {audibleLevel === 0 ? (
          <VolumeX className="size-3.5" />
        ) : audibleLevel < LOUD_LEVEL ? (
          <Volume1 className="size-3.5" />
        ) : (
          <Volume2 className="size-3.5" />
        )}
      </button>
      <Slider.Root
        value={Math.round(audibleLevel * 100)}
        onValueChange={(value) => setLevel(value / 100)}
        min={0}
        max={100}
        step={5}
        className={`group/volume min-w-0 ${sliderClassName}`}
      >
        <Slider.Control className="flex h-6 w-full cursor-pointer touch-none select-none items-center">
          <Slider.Track className="h-1 w-full rounded-full bg-surface-bright dark:bg-muted-foreground/25">
            <Slider.Indicator className="rounded-full bg-primary" />
            <Slider.Thumb
              aria-label="Volume"
              className="size-2.5 rounded-full bg-primary opacity-0 outline-none ring-primary/40 transition-opacity group-hover/volume:opacity-100 has-focus-visible:opacity-100 has-focus-visible:ring-2 data-dragging:opacity-100"
            />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
    </div>
  );
}
