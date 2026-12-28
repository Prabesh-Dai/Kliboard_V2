"use client";

import { useEffect } from "react";
import { format, isValid, parse } from "date-fns";
import { useReducedMotion } from "motion/react";
import { Pause, Play, SkipBack } from "lucide-react";
import { useAudioPlayback, type PlaybackSnapshot } from "@/hooks/use-audio-playback";
import { SPIN_SECONDS, useDiscScrub } from "@/hooks/use-disc-scrub";
import type { FileRecord } from "@/hooks/use-file-list";
import { VolumeKnob } from "@/components/space/volume-knob";
import { Waveform } from "@/components/space/waveform";
import { splitFilename } from "@/lib/filename";
import { formatClipTime, formatFileSize } from "@/lib/utils";

const GROOVES = "repeating-radial-gradient(circle, #1b1e1e 0 2px, #0c0d0d 2px 5px)";
const GRIP =
  "repeating-conic-gradient(var(--surface-bright) 0deg 1.5deg, var(--surface-container) 1.75deg 3.1deg, var(--surface-bright) 3.3333deg)";
const SHEEN =
  "conic-gradient(from 20deg, transparent 0deg, rgba(227,230,230,0.13) 35deg, transparent 80deg, transparent 180deg, rgba(227,230,230,0.09) 215deg, transparent 260deg)";

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];
const MAX_LABEL_CHARS = 12;
const RECORDING_NAME = /^recording-(\d{8}-\d{6})$/;

const deckButtonClass =
  "pointer-events-auto absolute flex cursor-pointer items-center justify-center rounded-full shadow-[0_6px_14px_rgba(0,0,0,0.45)] transition-[scale,background-color] active:scale-95 player-short:static player-short:shrink-0";
const greyButtonClass = "bg-surface-bright text-muted-foreground hover:bg-knob hover:text-foreground";
const bigButtonClass = "size-[clamp(2.75rem,calc(var(--wheel)*0.185),4rem)]";

function formatTitle(filename: string): string {
  const { base } = splitFilename(filename);
  const recordedAt = parse(RECORDING_NAME.exec(base)?.[1] ?? "", "yyyyMMdd-HHmmss", new Date());
  return isValid(recordedAt) ? format(recordedAt, "d MMM HH:mm") : base;
}

function shorten(title: string): string {
  const chars = Array.from(title);
  if (chars.length <= MAX_LABEL_CHARS) return title;
  return `${chars.slice(0, MAX_LABEL_CHARS - 1).join("").trimEnd()}…`;
}

interface RecordPlayerProps {
  clip: FileRecord;
  src: string;
  resume: PlaybackSnapshot;
  open: boolean;
  playButtonRef: React.RefObject<HTMLButtonElement | null>;
  speed: number;
  onSpeedChange: (speed: number) => void;
}

export function RecordPlayer({
  clip,
  src,
  resume,
  open,
  playButtonRef,
  speed,
  onSpeedChange,
}: RecordPlayerProps) {
  const playback = useAudioPlayback(src);
  const {
    audioRef,
    positionRef,
    cancelPendingPlay,
    barRef,
    fillRef,
    thumbRef,
    playedClipRef,
    audioProps,
    playing,
    grabbed,
    current,
    duration,
    peaks,
    togglePlay,
    startScrub,
    restart,
  } = playback;
  const { discRef, dragProps } = useDiscScrub(src, open, playback);
  const reduceMotion = useReducedMotion();
  const spinning = playing && !grabbed && !reduceMotion;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    positionRef.current = resume.time;
    if (audio.currentTime !== resume.time) audio.currentTime = resume.time;
    if (resume.playing) {
      audio.play().catch((err) => console.warn("Audio resume failed", err));
    }
  }, [resume, audioRef, positionRef]);

  useEffect(() => {
    if (open) return;
    cancelPendingPlay();
    audioRef.current?.pause();
  }, [open, audioRef, cancelPendingPlay]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.defaultPlaybackRate = speed;
    audio.playbackRate = speed;
    discRef.current?.getAnimations()[0]?.updatePlaybackRate(speed);
  }, [speed, audioRef, discRef]);

  const title = formatTitle(clip.filename);
  const label = shorten(title);

  return (
    <div
      data-record
      className="dark relative grid justify-items-center gap-3 rounded-xl bg-linear-to-b from-surface-container-high to-surface-container p-3.5 shadow-[0_40px_80px_rgba(0,0,0,0.55)] ring-1 ring-panel-edge [--wheel:min(28.25rem,calc(100vw-5.2rem),calc(100dvh-16rem))] w-[calc(var(--wheel)+3.125rem)] player-short:w-auto player-short:grid-cols-[var(--wheel)_16rem] player-short:grid-rows-[auto_1fr] player-short:[--wheel:calc(100dvh-10.5rem)]"
    >
      <audio ref={audioRef} aria-label={clip.filename} {...audioProps} />

      <div className="w-full rounded-md bg-surface-container-lowest px-3.5 pt-2 pb-2.5 ring-1 ring-panel-edge player-short:col-start-2 player-short:row-start-1">
        <p className="flex justify-between gap-3 font-mono text-[11px] leading-4 text-foreground/80 tabular-nums">
          <span className="truncate">{title}</span>
          <span className="shrink-0 text-primary">
            {formatClipTime(current)} / {formatClipTime(duration)}
          </span>
        </p>
        <div
          ref={barRef}
          onPointerDown={(e) => startScrub(e.clientX)}
          className="relative mt-1 h-10 cursor-pointer touch-none select-none"
        >
          {peaks ? (
            <>
              <Waveform peaks={peaks} className="size-full fill-white/25" />
              <div
                ref={playedClipRef}
                aria-hidden
                className="absolute inset-0"
                style={{ clipPath: "inset(0 100% 0 0)" }}
              >
                <Waveform peaks={peaks} className="size-full fill-primary" />
              </div>
            </>
          ) : (
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/15">
              <div ref={fillRef} className="h-full w-0 bg-primary" />
            </div>
          )}
          <div
            ref={thumbRef}
            aria-hidden
            className="pointer-events-none absolute -inset-y-0.5 -left-1.5 flex w-3 justify-center"
          >
            <span className="w-0.5 rounded-full bg-foreground/80" />
          </div>
        </div>
      </div>

      <div
        {...dragProps}
        className="relative col-start-1 row-start-2 size-(--wheel) cursor-grab touch-none select-none rounded-full shadow-[0_12px_28px_rgba(0,0,0,0.5)] active:cursor-grabbing player-short:row-span-2 player-short:row-start-1"
      >
        <div
          ref={discRef}
          className="absolute inset-0 animate-spin rounded-full bg-surface-bright"
          style={{
            animationDuration: `${SPIN_SECONDS}s`,
            animationPlayState: spinning ? "running" : "paused",
          }}
        >
          <div className="absolute inset-[0.8%] rounded-full" style={{ background: GRIP }} />
          <div className="absolute inset-[2.7%] rounded-full bg-surface-bright" />
          <div className="@container absolute inset-[3.54%] rounded-full" style={{ background: GROOVES }}>
            <div className="absolute inset-[32%] cursor-pointer rounded-full bg-primary text-primary-foreground transition-transform active:scale-95">
              <span
                className="absolute inset-x-[9%] top-[19%] truncate text-center font-heading font-semibold"
                style={{ fontSize: `max(8px, min(4.6cqw, ${46 / label.length}cqw))` }}
              >
                {label}
              </span>
              <span
                aria-hidden
                className="absolute top-1/2 left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background"
              />
              <span className="absolute inset-x-0 bottom-[17%] whitespace-nowrap text-center font-mono text-[length:max(8px,3.6cqw)]">
                {formatFileSize(clip.size_bytes)}
              </span>
            </div>
          </div>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-[3.54%] rounded-full"
          style={{ background: SHEEN }}
        />
      </div>

      <div className="pointer-events-none relative col-start-1 row-start-2 size-full player-short:col-start-2 player-short:flex player-short:items-center player-short:justify-center player-short:gap-3">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={restart}
          aria-label="Back to start"
          className={`${deckButtonClass} ${greyButtonClass} ${bigButtonClass} -right-0.5 -bottom-0.5 pointer-fine:top-1 pointer-fine:right-auto pointer-fine:bottom-auto pointer-fine:left-1 pointer-fine:size-11 player-short:size-11`}
        >
          <SkipBack className="size-4.5 fill-current" />
        </button>
        <button
          ref={playButtonRef}
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
          className={`${deckButtonClass} ${bigButtonClass} -bottom-0.5 -left-0.5 bg-primary text-primary-foreground`}
        >
          {playing ? (
            <Pause className="size-5 fill-current" />
          ) : (
            <Play className="size-5 translate-x-px fill-current" />
          )}
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onSpeedChange(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
          aria-label={`Playback speed ${speed}x`}
          className={`${deckButtonClass} ${greyButtonClass} -top-1.5 -right-1.5 size-11 font-mono text-[11px] tracking-tight md:top-1 md:right-1`}
        >
          {speed}x
        </button>
        <VolumeKnob className="pointer-events-auto absolute -right-0.5 -bottom-0.5 hidden w-[clamp(3.5rem,calc(var(--wheel)*0.16),4.5rem)] pointer-fine:flex player-short:relative player-short:shrink-0" />
      </div>
    </div>
  );
}
