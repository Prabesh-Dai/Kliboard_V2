"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useAudioPlayback, takeOverPlayback, type PlaybackSnapshot } from "@/hooks/use-audio-playback";
import { LightboxShell, lightboxControlClass } from "@/components/space/lightbox-shell";
import { TiltSurface } from "@/components/space/tilt-surface";
import { VolumeControl } from "@/components/space/volume-control";
import { Waveform } from "@/components/space/waveform";
import { formatClipTime, formatFileSize } from "@/lib/utils";

export interface LightboxClip {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  signed_url: string | null;
}

export interface OpenClip extends PlaybackSnapshot {
  id: string;
}

interface AudioLightboxProps<T extends LightboxClip> {
  clips: T[];
  openClip: OpenClip | null;
  onOpenClipChange: (clip: OpenClip | null) => void;
  onDownload: (clip: T) => void;
  downloadingId: string | null;
}

const GROOVES = "repeating-radial-gradient(circle, #1b1e1e 0 2px, #0c0d0d 2px 5px)";
const SHEEN =
  "conic-gradient(from 20deg, transparent 0deg, rgba(227,230,230,0.13) 35deg, transparent 80deg, transparent 180deg, rgba(227,230,230,0.09) 215deg, transparent 260deg)";

function formatLabel(clip: LightboxClip): string {
  const dot = clip.filename.lastIndexOf(".");
  const format = dot > 0 ? clip.filename.slice(dot + 1) : (clip.mime_type.split("/")[1] ?? "");
  return format.slice(0, 4).toUpperCase();
}

function RecordPlayer({
  clip,
  src,
  resume,
  open,
  playButtonRef,
  onStep,
}: {
  clip: LightboxClip;
  src: string;
  resume: OpenClip;
  open: boolean;
  playButtonRef: React.RefObject<HTMLButtonElement | null>;
  onStep: ((delta: number) => void) | null;
}) {
  const {
    audioRef,
    barRef,
    fillRef,
    playedClipRef,
    audioProps,
    playing,
    current,
    duration,
    peaks,
    togglePlay,
    startScrub,
  } = useAudioPlayback(src);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (resume.time > 0) audio.currentTime = resume.time;
    if (resume.playing) {
      audio.play().catch((err) => console.warn("Audio resume failed", err));
    }
  }, [resume, audioRef]);

  useEffect(() => {
    if (!open) audioRef.current?.pause();
  }, [open, audioRef]);

  const elapsed = formatClipTime(current);
  const total = formatClipTime(duration);

  return (
    <div className="dark flex w-full max-w-2xl flex-col items-center gap-[min(2rem,3dvh)] player-row:px-6">
      <audio ref={audioRef} aria-label={clip.filename} {...audioProps} />

      <div className="[perspective:1200px]">
        <TiltSurface className="@container size-[min(17.5rem,56vw,34dvh)] rounded-full player-row:size-[max(11rem,min(17.5rem,34dvh))]">
          <div
            className="absolute inset-0 animate-spin rounded-full motion-reduce:animate-none"
            style={{
              background: GROOVES,
              animationDuration: "5s",
              animationPlayState: playing ? "running" : "paused",
            }}
          >
            <div className="absolute inset-[32%] rounded-full bg-primary text-primary-foreground">
              <span className="absolute inset-x-0 top-[17%] text-center font-heading text-[length:max(10px,4cqw)] font-semibold tracking-widest">
                {formatLabel(clip)}
              </span>
              <span
                aria-hidden
                className="absolute top-1/2 left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background"
              />
              <span className="absolute inset-x-0 bottom-[17%] whitespace-nowrap text-center font-mono text-[length:max(9px,3.6cqw)]">
                {formatFileSize(clip.size_bytes)}
              </span>
            </div>
          </div>
          <div aria-hidden className="absolute inset-0 rounded-full" style={{ background: SHEEN }} />
        </TiltSurface>
      </div>

      <div className="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 player-row:flex-nowrap">
        <div
          ref={barRef}
          onPointerDown={(e) => startScrub(e.clientX)}
          className="relative order-1 h-10 w-full cursor-pointer touch-none select-none player-row:order-2 player-row:h-9 player-row:w-auto player-row:flex-1"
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
        </div>

        <p className="order-2 flex w-full justify-between font-mono text-xs tabular-nums text-white/60 player-row:hidden">
          <span>{elapsed}</span>
          <span>{total}</span>
        </p>

        {onStep && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onStep(-1)}
            aria-label="Previous clip"
            className={`${lightboxControlClass} order-3 size-11 player-row:hidden`}
          >
            <ChevronLeft className="size-5" />
          </button>
        )}

        <button
          ref={playButtonRef}
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
          className="order-4 flex size-15 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 active:scale-95 player-stack:mx-3 player-row:order-1 player-row:size-12"
        >
          {playing ? (
            <Pause className="size-5 fill-current" />
          ) : (
            <Play className="size-5 translate-x-px fill-current" />
          )}
        </button>

        {onStep && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onStep(1)}
            aria-label="Next clip"
            className={`${lightboxControlClass} order-5 size-11 player-row:hidden`}
          >
            <ChevronRight className="size-5" />
          </button>
        )}

        <p className="hidden shrink-0 font-mono text-xs tabular-nums text-white/60 player-row:order-3 player-row:block">
          {elapsed} / {total}
        </p>

        <VolumeControl className="order-6 player-row:order-4" sliderClassName="hidden w-20 shrink-0 md:block" />
      </div>
    </div>
  );
}

export function AudioLightbox<T extends LightboxClip>({
  clips,
  openClip,
  onOpenClipChange,
  onDownload,
  downloadingId,
}: AudioLightboxProps<T>) {
  const openIndex = openClip ? clips.findIndex((c) => c.id === openClip.id) : -1;
  const current = openClip && openIndex >= 0 ? { clip: clips[openIndex], resume: openClip } : null;
  const [lastShown, setLastShown] = useState<{ clip: T; resume: OpenClip } | null>(null);
  if (current && (current.clip !== lastShown?.clip || current.resume !== lastShown.resume)) {
    setLastShown(current);
  }
  const shown = current ?? lastShown;
  const clip = shown?.clip ?? null;
  const index = clip ? clips.findIndex((c) => c.id === clip.id) : -1;
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const hasMany = clips.length > 1;

  useEffect(() => {
    if (openClip && openIndex === -1) onOpenClipChange(null);
  }, [openClip, openIndex, onOpenClipChange]);

  function step(delta: number) {
    if (!hasMany || openIndex < 0) return;
    const next = clips[(openIndex + delta + clips.length) % clips.length];
    const src = clips[openIndex].signed_url;
    const { playing } = src ? takeOverPlayback(src) : { playing: false };
    onOpenClipChange({ id: next.id, time: 0, playing });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key !== " " || e.repeat) return;
    if ((e.target as HTMLElement).closest("button, a, [data-player-control]")) return;
    e.preventDefault();
    playButtonRef.current?.click();
  }

  return (
    <LightboxShell
      open={Boolean(current)}
      item={clip}
      index={index}
      count={clips.length}
      noun="clip"
      onClose={() => onOpenClipChange(null)}
      onStep={step}
      onDownload={() => clip && onDownload(clip)}
      downloading={clip ? downloadingId === clip.id : false}
      onKeyDown={handleKeyDown}
      initialFocus={playButtonRef}
      arrowClassName="player-stack:hidden"
    >
      {shown?.clip.signed_url ? (
        <RecordPlayer
          clip={shown.clip}
          src={shown.clip.signed_url}
          resume={shown.resume}
          open={Boolean(current)}
          playButtonRef={playButtonRef}
          onStep={hasMany ? step : null}
        />
      ) : (
        <p className="text-sm text-white/70">Audio link unavailable</p>
      )}
    </LightboxShell>
  );
}
