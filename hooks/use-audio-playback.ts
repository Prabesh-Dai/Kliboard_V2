"use client";

import { useEffect, useRef, useState } from "react";
import { useVolumeStore } from "@/stores/volume-store";

const WAVEFORM_BARS = 80;
const END_HOLD_MS = 500;

interface DecodedAudio {
  peaks: number[];
  duration: number;
}

export interface PlaybackSnapshot {
  time: number;
  playing: boolean;
}

const decodedBySrc = new Map<string, DecodedAudio>();
const mountedPlayers = new Set<HTMLAudioElement>();

function pauseOtherPlayers(active: HTMLAudioElement) {
  for (const player of mountedPlayers) {
    if (player !== active) player.pause();
  }
}

export function takeOverPlayback(src: string): PlaybackSnapshot {
  let snapshot: PlaybackSnapshot = { time: 0, playing: false };
  for (const player of mountedPlayers) {
    if (player.getAttribute("src") === src) {
      snapshot = { time: player.ended ? 0 : player.currentTime, playing: !player.paused };
    }
    player.pause();
  }
  return snapshot;
}

async function decodeAudio(src: string, bars: number, signal: AbortSignal): Promise<DecodedAudio> {
  const res = await fetch(src, { signal });
  if (!res.ok) throw new Error(`Audio fetch failed: ${res.status}`);
  const buf = await res.arrayBuffer();
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error("AudioContext not supported");
  const ctx = new Ctx();
  try {
    const audioBuf = await ctx.decodeAudioData(buf);
    const chan = audioBuf.getChannelData(0);
    const chunk = Math.max(1, Math.floor(chan.length / bars));
    const out: number[] = [];
    let max = 0;
    for (let i = 0; i < bars; i++) {
      let peak = 0;
      const start = i * chunk;
      const end = Math.min(chan.length, start + chunk);
      for (let j = start; j < end; j++) {
        const v = Math.abs(chan[j]);
        if (v > peak) peak = v;
      }
      out.push(peak);
      if (peak > max) max = peak;
    }
    return {
      peaks: max > 0 ? out.map((p) => Math.max(0.04, p / max)) : out,
      duration: audioBuf.duration,
    };
  } finally {
    ctx.close().catch((err) => console.warn("AudioContext close failed", err));
  }
}

// A recording's file can state a length longer than its audio, or none at all
function getPlayableDuration(stated: number, decoded?: number): number {
  const known = [stated, decoded ?? 0].filter((d) => Number.isFinite(d) && d > 0);
  return known.length ? Math.min(...known) : 0;
}

export function useAudioPlayback(src: string) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const playedClipRef = useRef<HTMLDivElement>(null);
  const endHoldRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const grabRef = useRef<{ time: number; resume: boolean } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [statedDuration, setStatedDuration] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const [grabbed, setGrabbed] = useState(false);
  const [shownSrc, setShownSrc] = useState(src);
  const [, setDecodedSrc] = useState<string | null>(null);
  const decoded = decodedBySrc.get(src);
  const peaks = decoded?.peaks ?? null;
  const duration = getPlayableDuration(statedDuration, decoded?.duration);
  const level = useVolumeStore((state) => state.level);
  const muted = useVolumeStore((state) => state.muted);

  if (shownSrc !== src) {
    setShownSrc(src);
    setPlaying(false);
    setCurrent(0);
    setStatedDuration(0);
    setScrubbing(false);
    setGrabbed(false);
  }

  function applyProgress(pct: number) {
    const clamped = Math.max(0, Math.min(100, pct));
    if (fillRef.current) fillRef.current.style.width = `${clamped}%`;
    if (thumbRef.current) thumbRef.current.style.left = `calc(${clamped}% - 6px)`;
    if (playedClipRef.current) {
      playedClipRef.current.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
    }
  }

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    mountedPlayers.add(a);
    return () => {
      mountedPlayers.delete(a);
    };
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = level;
    a.muted = muted;
  }, [level, muted]);

  useEffect(
    () => () => {
      clearTimeout(endHoldRef.current);
      grabRef.current = null;
    },
    [src]
  );

  useEffect(() => {
    if (decodedBySrc.has(src)) return;
    const controller = new AbortController();
    decodeAudio(src, WAVEFORM_BARS, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        decodedBySrc.set(src, result);
        setDecodedSrc(src);
      })
      .catch((err) => {
        if ((err as Error)?.name !== "AbortError") {
          console.warn("Waveform decode failed", err);
        }
      });
    return () => controller.abort();
  }, [src]);

  function play() {
    audioRef.current?.play().catch((err) => {
      console.warn("Audio play failed", err);
    });
  }

  function togglePlay() {
    const a = audioRef.current;
    if (!a) return;
    if (grabRef.current) {
      grabRef.current.resume = !grabRef.current.resume;
      setPlaying(grabRef.current.resume);
      return;
    }
    if (a.paused) play();
    else a.pause();
  }

  function restart() {
    const a = audioRef.current;
    if (!a || grabRef.current) return;
    clearTimeout(endHoldRef.current);
    a.currentTime = 0;
    setCurrent(0);
    applyProgress(0);
  }

  function grab(): number | null {
    const a = audioRef.current;
    if (!a || !duration || !a.seekable.length) return null;
    clearTimeout(endHoldRef.current);
    const time = Math.min(a.currentTime, duration);
    grabRef.current = { time, resume: !a.paused };
    a.pause();
    setGrabbed(true);
    return time;
  }

  function moveGrab(time: number): boolean {
    if (!grabRef.current) return false;
    grabRef.current.time = time;
    setCurrent(time);
    applyProgress((time / duration) * 100);
    return true;
  }

  function letGo({ canResume }: { canResume: boolean }) {
    const a = audioRef.current;
    const held = grabRef.current;
    grabRef.current = null;
    setGrabbed(false);
    if (!a || !held) return;
    a.currentTime = held.time;
    if (held.time >= duration) handleEnded();
    else if (held.resume && canResume) play();
    else setPlaying(false);
  }

  function seekToClientX(clientX: number) {
    const bar = barRef.current;
    const a = audioRef.current;
    if (!bar || !a || !duration || !a.seekable.length) return;
    clearTimeout(endHoldRef.current);
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    a.currentTime = pct * duration;
    setCurrent(a.currentTime);
    applyProgress(pct * 100);
  }

  function startScrub(clientX: number) {
    if (grabRef.current) return;
    setScrubbing(true);
    seekToClientX(clientX);
  }

  useEffect(() => {
    if (!scrubbing) return;
    function onMove(e: PointerEvent) {
      seekToClientX(e.clientX);
    }
    function onUp() {
      setScrubbing(false);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [scrubbing, duration]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a || duration <= 0) {
      applyProgress(0);
      return;
    }
    applyProgress((a.currentTime / duration) * 100);
  }, [duration, peaks, src]);

  useEffect(() => {
    if (!playing && !scrubbing) return;
    let raf = 0;
    function tick() {
      const a = audioRef.current;
      if (a && duration > 0) {
        applyProgress(((grabRef.current?.time ?? a.currentTime) / duration) * 100);
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, scrubbing, duration]);

  function handleEnded() {
    setPlaying(false);
    setCurrent(duration);
    applyProgress(100);
    clearTimeout(endHoldRef.current);
    endHoldRef.current = setTimeout(() => {
      const a = audioRef.current;
      if (a) a.currentTime = 0;
      setCurrent(0);
      applyProgress(0);
    }, END_HOLD_MS);
  }

  const audioProps: React.AudioHTMLAttributes<HTMLAudioElement> = {
    src,
    preload: "auto",
    onTimeUpdate: (e) => {
      if (!e.currentTarget.ended && !grabRef.current) setCurrent(e.currentTarget.currentTime);
    },
    onLoadedMetadata: (e) => setStatedDuration(e.currentTarget.duration),
    onDurationChange: (e) => setStatedDuration(e.currentTarget.duration),
    onEnded: handleEnded,
    onPause: () => {
      if (!grabRef.current) setPlaying(false);
    },
    onPlay: (e) => {
      clearTimeout(endHoldRef.current);
      pauseOtherPlayers(e.currentTarget);
      setPlaying(true);
    },
    onError: () => setPlaying(false),
  };

  return {
    audioRef,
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
    grab,
    moveGrab,
    letGo,
  };
}
