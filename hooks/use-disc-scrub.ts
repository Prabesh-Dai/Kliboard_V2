"use client";

import { useRef } from "react";
import { fromCentre, shortestTurn } from "@/lib/turning";
import type { useAudioPlayback } from "@/hooks/use-audio-playback";
import { useScratchSound } from "@/hooks/use-scratch-sound";

export const SPIN_SECONDS = 5;

const TURNS_PER_CLIP = 3;
const MIN_SECONDS_PER_TURN = 0.5;
const MAX_SECONDS_PER_TURN = 3;
const DRAG_THRESHOLD_PX = 4;
const LABEL_DRAG_THRESHOLD_PX = 10;
const LABEL_RADIUS = 0.335;
const DEAD_CENTRE = 0.15;

type Playback = Pick<
  ReturnType<typeof useAudioPlayback>,
  "duration" | "grab" | "moveGrab" | "letGo" | "togglePlay"
>;

interface Drag {
  pointerId: number;
  startX: number;
  startY: number;
  threshold: number;
  angle: number | null;
  time: number | null;
}

function placeOnDisc(e: React.MouseEvent<HTMLElement>): { angle: number | null; onLabel: boolean } {
  const { angle, distance } = fromCentre(e.currentTarget, e.clientX, e.clientY);
  return {
    angle: distance < DEAD_CENTRE ? null : angle,
    onLabel: distance <= LABEL_RADIUS,
  };
}

export function useDiscScrub(src: string, canResume: boolean, playback: Playback) {
  const { duration, grab, moveGrab, letGo, togglePlay } = playback;
  const discRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const turnedRef = useRef(false);
  const deckRef = useScratchSound(src, duration);
  const secondsPerTurn = Math.max(
    MIN_SECONDS_PER_TURN,
    Math.min(MAX_SECONDS_PER_TURN, duration / TURNS_PER_CLIP)
  );

  function turnDisc(turns: number) {
    const spin = discRef.current?.getAnimations()[0];
    if (!spin) return;
    const period = SPIN_SECONDS * 1000;
    const next = (Number(spin.currentTime ?? 0) + turns * period) % period;
    spin.currentTime = next < 0 ? next + period : next;
  }

  function endDrag() {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    deckRef.current?.release();
    if (drag.time !== null) letGo({ canResume });
  }

  function handlePointerDown(e: React.PointerEvent<HTMLElement>) {
    if (dragRef.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    deckRef.current?.wake();
    turnedRef.current = false;
    const { angle, onLabel } = placeOnDisc(e);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      threshold: onLabel ? LABEL_DRAG_THRESHOLD_PX : DRAG_THRESHOLD_PX,
      angle,
      time: null,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { angle } = placeOnDisc(e);

    if (drag.time === null) {
      const moved = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (moved < drag.threshold) {
        drag.angle = angle;
        return;
      }
      turnedRef.current = true;
      drag.time = grab();
      if (drag.time === null) return;
      deckRef.current?.grab(drag.time);
    }

    const previous = drag.angle;
    drag.angle = angle;
    if (angle === null || previous === null) return;

    const turned = (shortestTurn(previous, angle) / 360) * secondsPerTurn;
    const time = Math.max(0, Math.min(duration, drag.time + turned));
    if (!moveGrab(time)) {
      endDrag();
      return;
    }
    turnDisc((time - drag.time) / secondsPerTurn);
    deckRef.current?.move(time);
    drag.time = time;
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLElement>) {
    if (dragRef.current?.pointerId === e.pointerId) endDrag();
  }

  function handleClick(e: React.MouseEvent<HTMLElement>) {
    if (!turnedRef.current && placeOnDisc(e).onLabel) togglePlay();
  }

  return {
    discRef,
    dragProps: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
      onLostPointerCapture: handlePointerEnd,
      onClick: handleClick,
    },
  };
}
