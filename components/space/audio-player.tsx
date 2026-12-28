"use client";

import { AnimatePresence, motion } from "motion/react";
import { Play, Pause } from "lucide-react";
import { iconSwap, DURATION, EASE_OUT } from "@/lib/animations";
import { formatClipTime } from "@/lib/utils";
import { useAudioPlayback } from "@/hooks/use-audio-playback";
import { VolumeControl } from "@/components/space/volume-control";
import { Waveform } from "@/components/space/waveform";

interface AudioPlayerProps {
  src: string;
  className?: string;
  variant?: "default" | "hero";
  caption?: string;
  onExpand?: () => void;
  expandLabel?: string;
}

export function AudioPlayer({
  src,
  className,
  variant = "default",
  caption,
  onExpand,
  expandLabel,
}: AudioPlayerProps) {
  const {
    audioRef,
    barRef,
    fillRef,
    thumbRef,
    playedClipRef,
    audioProps,
    playing,
    current,
    duration,
    peaks,
    togglePlay,
    startScrub,
  } = useAudioPlayback(src);

  const audioElement = <audio ref={audioRef} aria-label="Audio attachment" {...audioProps} />;

  if (variant === "hero") {
    return (
      <div
        ref={barRef}
        onPointerDown={(e) => {
          if (onExpand || (e.target as HTMLElement).closest("[data-player-control]")) return;
          startScrub(e.clientX);
        }}
        className={`@container relative flex aspect-4/3 cursor-pointer select-none items-center justify-center overflow-hidden ${className ?? ""}`}
      >
        {audioElement}
        {!peaks && (
          <div
            ref={fillRef}
            aria-hidden
            className="absolute inset-y-0 left-0 w-0 bg-primary/15"
          />
        )}
        {peaks && (
          <>
            <div className="pointer-events-none absolute inset-x-3 top-1/2 h-3/5 -translate-y-1/2">
              <Waveform peaks={peaks} className="size-full fill-muted-foreground/30" />
            </div>
            <div
              ref={playedClipRef}
              aria-hidden
              className="pointer-events-none absolute inset-x-3 top-1/2 h-3/5 -translate-y-1/2"
              style={{ clipPath: "inset(0 100% 0 0)" }}
            >
              <Waveform peaks={peaks} className="size-full fill-primary" />
            </div>
          </>
        )}
        {onExpand && (
          <button
            type="button"
            onClick={onExpand}
            aria-label={expandLabel ?? "Open player"}
            className="absolute inset-0 cursor-pointer outline-none transition-colors hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50 active:bg-primary/10"
          />
        )}
        <button
          type="button"
          data-player-control
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label={playing ? "Pause" : "Play"}
          className="relative z-10 flex size-11 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105 active:scale-95"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={playing ? "pause" : "play"}
              variants={iconSwap}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
              className="flex items-center justify-center"
            >
              {playing ? (
                <Pause className="size-4 fill-current" />
              ) : (
                <Play className="size-4 translate-x-px fill-current" />
              )}
            </motion.span>
          </AnimatePresence>
        </button>
        {caption && (
          <p className="pointer-events-none absolute left-3 top-2 z-10 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            {caption}
          </p>
        )}
        <div className="pointer-events-none absolute inset-x-3 bottom-1 z-10 flex h-6 items-center justify-between gap-2">
          <VolumeControl className="pointer-events-auto -ml-1.5" sliderClassName="hidden w-14 shrink @[176px]:block" />
          <p className="ml-auto shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
            {formatClipTime(current)} / {formatClipTime(duration)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`@container flex items-center gap-2.5 rounded-md bg-surface-container-high px-2.5 py-2 ${className ?? ""}`}
    >
      {audioElement}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause" : "Play"}
        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 active:opacity-75"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={playing ? "pause" : "play"}
            variants={iconSwap}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className="flex items-center justify-center"
          >
            {playing ? (
              <Pause className="size-3 fill-current" />
            ) : (
              <Play className="size-3 translate-x-px fill-current" />
            )}
          </motion.span>
        </AnimatePresence>
      </button>
      <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
        {formatClipTime(current)}
        <span className="hidden text-muted-foreground/60 @[180px]:inline"> / {formatClipTime(duration)}</span>
      </span>
      <div
        ref={barRef}
        onPointerDown={(e) => startScrub(e.clientX)}
        className="group relative h-1.5 flex-1 cursor-pointer rounded-full bg-surface-container"
      >
        <div
          ref={fillRef}
          className="absolute inset-y-0 left-0 w-0 rounded-full bg-primary"
        />
        <div
          ref={thumbRef}
          className="absolute top-1/2 size-3 -translate-y-1/2 rounded-full bg-primary opacity-0 ring-2 ring-surface-container-high transition-opacity group-hover:opacity-100"
          style={{ left: "calc(0% - 6px)" }}
        />
      </div>
      <VolumeControl className="-my-1 -mr-1" sliderClassName="hidden w-20 shrink-0 @[260px]:block" />
    </div>
  );
}
