"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { encodeWav } from "@/lib/wav";
import { useVolumeStore } from "@/stores/volume-store";

const WAVEFORM_BARS = 80;
const END_HOLD_MS = 500;
const DECODE_RATE = 44100;
const MAX_COPY_SECONDS = 600;
const OGG_MARK = "OggS";
const POSITION_TOLERANCE = 0.3;
const PAUSE_DRIFT = 1;
const SEEK_TIMEOUT_MS = 800;
const STALL_CHECK_MS = 1500;

interface DecodedAudio {
  peaks: number[];
  duration: number;
  copy: Blob | null;
}

interface KnownAudio {
  peaks: number[];
  duration: number;
  copyUrl: string | null;
}

export interface PlaybackSnapshot {
  time: number;
  playing: boolean;
}

const decodedBySrc = new Map<string, KnownAudio>();
const mountedPlayers = new Map<HTMLAudioElement, string>();

function remember(src: string, { peaks, duration, copy }: DecodedAudio) {
  if (decodedBySrc.has(src)) return;
  decodedBySrc.set(src, { peaks, duration, copyUrl: copy && URL.createObjectURL(copy) });
}

function freeUnusedCopy(src: string) {
  const copyUrl = decodedBySrc.get(src)?.copyUrl;
  if (!copyUrl || [...mountedPlayers.values()].includes(src)) return;
  URL.revokeObjectURL(copyUrl);
  decodedBySrc.delete(src);
}

// Safari guesses an Ogg file's timing from its size, so its clock drifts and jumps land in the wrong place
// (https://bugs.webkit.org/show_bug.cgi?id=293310)
function hasUnreliableTiming(file: ArrayBuffer): boolean {
  const mark = String.fromCharCode(...new Uint8Array(file, 0, Math.min(OGG_MARK.length, file.byteLength)));
  return mark === OGG_MARK && navigator.vendor.startsWith("Apple");
}

function pauseOtherPlayers(active: HTMLAudioElement) {
  for (const player of mountedPlayers.keys()) {
    if (player !== active) player.pause();
  }
}

export function takeOverPlayback(src: string): PlaybackSnapshot {
  let snapshot: PlaybackSnapshot = { time: 0, playing: false };
  for (const [player, playerSrc] of mountedPlayers) {
    if (playerSrc === src) {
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
  const needsCopy = hasUnreliableTiming(buf);
  const audioBuf = await new OfflineAudioContext(1, 1, DECODE_RATE).decodeAudioData(buf);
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
    copy: needsCopy && !signal.aborted && audioBuf.duration <= MAX_COPY_SECONDS ? encodeWav(audioBuf) : null,
  };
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
  const stallCheckRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const grabRef = useRef<{ from: number; time: number; resume: boolean } | null>(null);
  const pendingPlayRef = useRef<(() => void) | null>(null);
  // Phones can lose the element's own position, so this one decides where playback goes on
  const positionRef = useRef(0);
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
    mountedPlayers.set(a, src);
    return () => {
      mountedPlayers.delete(a);
      setTimeout(freeUnusedCopy, 0, src);
    };
  }, [src]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = level;
    a.muted = muted;
  }, [level, muted]);

  const cancelPendingPlay = useCallback((): boolean => {
    const cancel = pendingPlayRef.current;
    pendingPlayRef.current = null;
    cancel?.();
    return cancel !== null;
  }, []);

  useEffect(
    () => () => {
      clearTimeout(endHoldRef.current);
      clearTimeout(stallCheckRef.current);
      cancelPendingPlay();
      grabRef.current = null;
      positionRef.current = 0;
    },
    [src, cancelPendingPlay]
  );

  useEffect(() => {
    if (decodedBySrc.has(src)) return;
    const controller = new AbortController();
    decodeAudio(src, WAVEFORM_BARS, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        remember(src, result);
        setDecodedSrc(src);
      })
      .catch((err) => {
        if ((err as Error)?.name !== "AbortError") {
          console.warn("Waveform decode failed", err);
        }
      });
    return () => controller.abort();
  }, [src]);

  function play(a: HTMLAudioElement) {
    if (a.error || a.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) a.load();
    if (duration > 0 && positionRef.current >= duration) positionRef.current = 0;
    if (Math.abs(a.currentTime - positionRef.current) > POSITION_TOLERANCE) {
      a.currentTime = positionRef.current;
    }
    a.play().catch((err) => {
      console.warn("Audio play failed", err);
    });
  }

  function start(a: HTMLAudioElement) {
    clearTimeout(stallCheckRef.current);
    play(a);
    const from = a.currentTime;
    stallCheckRef.current = setTimeout(() => {
      const waitsForNetwork =
        a.readyState < HTMLMediaElement.HAVE_FUTURE_DATA &&
        a.networkState === HTMLMediaElement.NETWORK_LOADING;
      const stalled = !a.paused && a.currentTime === from && !waitsForNetwork;
      if (!stalled && !a.error) return;
      console.warn("Audio stalled, loading it again");
      a.load();
      play(a);
    }, STALL_CHECK_MS);
  }

  // An iPhone that plays before it has arrived at the new spot lets the old one be heard
  function startAfterSeek(a: HTMLAudioElement) {
    const begin = () => {
      cancelPendingPlay();
      start(a);
    };
    const timer = setTimeout(begin, SEEK_TIMEOUT_MS);
    a.addEventListener("seeked", begin);
    pendingPlayRef.current = () => {
      clearTimeout(timer);
      a.removeEventListener("seeked", begin);
    };
    a.currentTime = positionRef.current;
  }

  function togglePlay() {
    const a = audioRef.current;
    if (!a) return;
    if (grabRef.current) {
      grabRef.current.resume = !grabRef.current.resume;
      setPlaying(grabRef.current.resume);
      return;
    }
    if (cancelPendingPlay()) {
      setPlaying(false);
      return;
    }
    if (a.paused) {
      start(a);
      return;
    }
    positionRef.current = a.currentTime;
    setCurrent(a.currentTime);
    a.pause();
  }

  function restart() {
    const a = audioRef.current;
    if (!a || grabRef.current) return;
    clearTimeout(endHoldRef.current);
    clearTimeout(stallCheckRef.current);
    positionRef.current = 0;
    a.currentTime = 0;
    setCurrent(0);
    applyProgress(0);
  }

  function grab(): number | null {
    const a = audioRef.current;
    if (!a || !duration) return null;
    clearTimeout(endHoldRef.current);
    clearTimeout(stallCheckRef.current);
    const resume = cancelPendingPlay() || !a.paused;
    const time = Math.min(a.paused ? positionRef.current : a.currentTime, duration);
    positionRef.current = time;
    grabRef.current = { from: time, time, resume };
    a.pause();
    setGrabbed(true);
    return time;
  }

  function moveGrab(time: number): boolean {
    if (!grabRef.current) return false;
    grabRef.current.time = time;
    positionRef.current = time;
    setCurrent((shown) => (Math.floor(shown) === Math.floor(time) ? shown : time));
    applyProgress((time / duration) * 100);
    return true;
  }

  function letGo({ canResume }: { canResume: boolean }) {
    const a = audioRef.current;
    const held = grabRef.current;
    grabRef.current = null;
    setGrabbed(false);
    if (!a || !held) return;
    const moved = held.time !== held.from;
    const resume = held.resume && canResume;
    setCurrent(held.time);
    if (held.time >= duration) {
      a.currentTime = held.time;
      handleEnded();
    } else if (resume && moved) {
      startAfterSeek(a);
    } else if (resume) {
      start(a);
    } else {
      if (moved) a.currentTime = held.time;
      setPlaying(false);
    }
  }

  function seekToClientX(clientX: number) {
    const bar = barRef.current;
    const a = audioRef.current;
    if (!bar || !a || !duration) return;
    clearTimeout(endHoldRef.current);
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    positionRef.current = pct * duration;
    a.currentTime = positionRef.current;
    setCurrent(positionRef.current);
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
    applyProgress(((a.paused ? positionRef.current : a.currentTime) / duration) * 100);
  }, [duration, peaks, src]);

  useEffect(() => {
    if (!playing && !scrubbing) return;
    let raf = 0;
    function tick() {
      const a = audioRef.current;
      if (a && duration > 0) {
        applyProgress(((a.paused ? positionRef.current : a.currentTime) / duration) * 100);
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, scrubbing, duration]);

  function handleEnded() {
    positionRef.current = duration;
    clearTimeout(stallCheckRef.current);
    setPlaying(false);
    setCurrent(duration);
    applyProgress(100);
    clearTimeout(endHoldRef.current);
    endHoldRef.current = setTimeout(() => {
      const a = audioRef.current;
      positionRef.current = 0;
      if (a) a.currentTime = 0;
      setCurrent(0);
      applyProgress(0);
    }, END_HOLD_MS);
  }

  const audioProps: React.AudioHTMLAttributes<HTMLAudioElement> = {
    src: decoded?.copyUrl ?? src,
    preload: "auto",
    onEmptied: ({ currentTarget: a }) => {
      if (!playing || !a.paused || grabRef.current) return;
      cancelPendingPlay();
      start(a);
    },
    onTimeUpdate: ({ currentTarget: a }) => {
      if (a.ended || a.paused || a.seeking) return;
      positionRef.current = a.currentTime;
      setCurrent(a.currentTime);
    },
    onLoadedMetadata: ({ currentTarget: a }) => {
      setStatedDuration(a.duration);
      if (Math.abs(a.currentTime - positionRef.current) > POSITION_TOLERANCE) {
        a.currentTime = positionRef.current;
      }
    },
    onDurationChange: (e) => setStatedDuration(e.currentTarget.duration),
    onEnded: handleEnded,
    onPause: ({ currentTarget: a }) => {
      if (!a.paused || grabRef.current || pendingPlayRef.current) return;
      clearTimeout(stallCheckRef.current);
      if (Math.abs(a.currentTime - positionRef.current) < PAUSE_DRIFT) positionRef.current = a.currentTime;
      setPlaying(false);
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
    positionRef,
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
    cancelPendingPlay,
    grab,
    moveGrab,
    letGo,
  };
}
