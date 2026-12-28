"use client";

import { useRef } from "react";
import { fromCentre, shortestTurn } from "@/lib/turning";
import type { useAudioPlayback } from "@/hooks/use-audio-playback";
import { useScratchSound } from "@/hooks/use-scratch-sound";

export const SPIN_SECONDS = 5;

const TURNS_PER_CLIP = 3;
const MIN_SECONDS_PER_TURN = 0.5;
const MAX_SECONDS_PER_TURN = 3;
const MOUSE_TAP_PX = 10;
const FINGER_TAP_PX = 16;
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

// Without this the browser holds back a finger's first movements, in case it's a tap
function followFingerAtOnce(disc: HTMLElement | null) {
  if (!disc) return;
  function onTouchStart(e: TouchEvent) {
    const { clientX, clientY } = e.changedTouches[0];
    const { distance } = fromCentre(e.currentTarget as Element, clientX, clientY);
    if (e.cancelable && distance > LABEL_RADIUS) e.preventDefault();
  }
  disc.addEventListener("touchstart", onTouchStart, { passive: false });
  return () => disc.removeEventListener("touchstart", onTouchStart);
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

  function hold(): number | null {
    const time = grab();
    if (time !== null) deckRef.current?.grab(time);
    return time;
  }

  function endDrag() {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    deckRef.current?.release();
    if (drag.time !== null) letGo({ canResume });
  }

  function handlePointerDown(e: React.PointerEvent<HTMLElement>) {
    if (e.button !== 0 || (dragRef.current && !e.isPrimary)) return;
    endDrag();
    e.currentTarget.setPointerCapture(e.pointerId);
    deckRef.current?.wake();
    const { angle, onLabel } = placeOnDisc(e);
    const tapDistance = e.pointerType === "mouse" ? MOUSE_TAP_PX : FINGER_TAP_PX;
    turnedRef.current = !onLabel;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      threshold: onLabel ? tapDistance : 0,
      angle,
      time: onLabel ? null : hold(),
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
      drag.time = hold();
      if (drag.time === null) return;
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
      ref: followFingerAtOnce,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
      onLostPointerCapture: handlePointerEnd,
      onClick: handleClick,
    },
  };
}
