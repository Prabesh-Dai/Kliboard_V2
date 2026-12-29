"use client";

import { useRef } from "react";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { fromCentre, shortestTurn } from "@/lib/turning";
import { useVolumeStore } from "@/stores/volume-store";

const MIN_ANGLE = 135;
const SWEEP = 270;
const MARKS = 11;
const FACE_RADIUS = 0.68;
const TURN_THRESHOLD_PX = 3;
const KEY_STEP = 0.05;
const LOUD_LEVEL = 0.65;

interface Turn {
  startX: number;
  startY: number;
  angle: number;
  level: number;
  turning: boolean;
}

function clamp(level: number): number {
  return Math.max(0, Math.min(1, level));
}

function levelAt(angle: number): number {
  const turned = (angle - MIN_ANGLE + 360) % 360;
  if (turned <= SWEEP) return turned / SWEEP;
  return turned < (SWEEP + 360) / 2 ? 1 : 0;
}

function line(angle: number, from: number, to: number) {
  const x = Math.cos((angle * Math.PI) / 180);
  const y = Math.sin((angle * Math.PI) / 180);
  return {
    x1: (x * from).toFixed(2),
    y1: (y * from).toFixed(2),
    x2: (x * to).toFixed(2),
    y2: (y * to).toFixed(2),
  };
}

export function VolumeKnob({ className = "" }: { className?: string }) {
  const level = useVolumeStore((state) => state.level);
  const muted = useVolumeStore((state) => state.muted);
  const setLevel = useVolumeStore((state) => state.setLevel);
  const toggleMuted = useVolumeStore((state) => state.toggleMuted);
  const turnRef = useRef<Turn | null>(null);
  const audibleLevel = muted ? 0 : level;
  const Icon = audibleLevel === 0 ? VolumeX : audibleLevel < LOUD_LEVEL ? Volume1 : Volume2;

  function apply(next: number) {
    setLevel(Math.round(clamp(next) * 100) / 100);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { angle, distance } = fromCentre(e.currentTarget, e.clientX, e.clientY);
    const onMarks = distance > FACE_RADIUS;
    const start = onMarks ? levelAt(angle) : audibleLevel;
    if (onMarks) apply(start);
    turnRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      angle,
      level: start,
      turning: onMarks,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const turn = turnRef.current;
    if (!turn) return;
    const { angle } = fromCentre(e.currentTarget, e.clientX, e.clientY);
    if (!turn.turning) {
      const moved = Math.hypot(e.clientX - turn.startX, e.clientY - turn.startY);
      if (moved < TURN_THRESHOLD_PX) return;
      turn.turning = true;
    }
    turn.level = clamp(turn.level + shortestTurn(turn.angle, angle) / SWEEP);
    turn.angle = angle;
    apply(turn.level);
  }

  function handlePointerUp() {
    if (turnRef.current && !turnRef.current.turning) toggleMuted();
    turnRef.current = null;
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    const next = {
      ArrowUp: audibleLevel + KEY_STEP,
      ArrowRight: audibleLevel + KEY_STEP,
      ArrowDown: audibleLevel - KEY_STEP,
      ArrowLeft: audibleLevel - KEY_STEP,
      Home: 0,
      End: 1,
    }[e.key];
    if (next !== undefined) apply(next);
    else if (e.key === " " || e.key === "Enter") toggleMuted();
    else return;
    e.preventDefault();
  }

  return (
    <div
      data-player-control
      role="slider"
      tabIndex={0}
      aria-label="Volume"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(audibleLevel * 100)}
      aria-valuetext={muted ? "Muted" : `${Math.round(audibleLevel * 100)}%`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        turnRef.current = null;
      }}
      onKeyDown={handleKeyDown}
      className={`group/knob aspect-square cursor-pointer touch-none select-none items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${className}`}
    >
      <svg viewBox="-36 -36 72 72" aria-hidden className="absolute inset-0 size-full">
        {Array.from({ length: MARKS }, (_, i) => (
          <line
            key={i}
            {...line(MIN_ANGLE + (i / (MARKS - 1)) * SWEEP, 28.5, 33)}
            strokeWidth={1.6}
            className={
              audibleLevel > 0 && i / (MARKS - 1) <= audibleLevel + 0.001
                ? "stroke-primary"
                : "stroke-muted-foreground/35"
            }
          />
        ))}
        <circle r={24} className="fill-knob dark:fill-surface-bright" />
        <circle r={19} className="fill-secondary transition-colors group-hover/knob:brightness-105 dark:fill-knob dark:group-hover/knob:brightness-110" />
        <line
          {...line(MIN_ANGLE + audibleLevel * SWEEP, 13.5, 21)}
          strokeWidth={2.4}
          strokeLinecap="round"
          className="stroke-foreground/85"
        />
      </svg>
      <Icon aria-hidden className="relative size-3.5 text-muted-foreground group-active/knob:text-foreground" />
    </div>
  );
}
