"use client";

import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";

const MAX_DRAG_TILT = 20;
const MAX_HOVER_TILT = 10;
const TILT_SPRING = { stiffness: 160, damping: 18, mass: 0.6 };

export function TiltSurface({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const rotateX = useSpring(targetX, TILT_SPRING);
  const rotateY = useSpring(targetY, TILT_SPRING);
  const glare = useTransform(
    [rotateX, rotateY],
    ([x, y]: number[]) =>
      `radial-gradient(circle at ${50 - y * 2.5}% ${50 + x * 2.5}%, rgba(255,255,255,0.16), rgba(255,255,255,0) 60%)`
  );
  const glareOpacity = useTransform([rotateX, rotateY], ([x, y]: number[]) =>
    Math.min(1, Math.hypot(x, y) / MAX_HOVER_TILT)
  );
  const surfaceRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  function tiltToward(clientX: number, clientY: number, max: number) {
    const el = surfaceRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const nx = clamp((clientX - rect.left - rect.width / 2) / (rect.width / 2));
    const ny = clamp((clientY - rect.top - rect.height / 2) / (rect.height / 2));
    targetY.set(nx * max);
    targetX.set(-ny * max);
  }

  function reset() {
    targetX.set(0);
    targetY.set(0);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (reduceMotion) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    tiltToward(e.clientX, e.clientY, MAX_DRAG_TILT);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduceMotion) return;
    if (draggingRef.current) {
      tiltToward(e.clientX, e.clientY, MAX_DRAG_TILT);
    } else if (e.pointerType === "mouse") {
      tiltToward(e.clientX, e.clientY, MAX_HOVER_TILT);
    }
  }

  function handlePointerEnd() {
    draggingRef.current = false;
    reset();
  }

  return (
    <motion.div
      ref={surfaceRef}
      style={{ rotateX, rotateY }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={(e) => {
        if (!draggingRef.current && e.pointerType === "mouse") reset();
      }}
      className={`relative touch-none select-none overflow-hidden shadow-[0px_32px_64px_rgba(0,0,0,0.18)] ring-1 ring-panel-edge dark:shadow-[0px_40px_80px_rgba(0,0,0,0.55)] dark:ring-white/10 ${reduceMotion ? "" : "cursor-grab active:cursor-grabbing"} ${className}`}
    >
      {children}
      {!reduceMotion && (
        <motion.div
          aria-hidden
          style={{ background: glare, opacity: glareOpacity }}
          className="pointer-events-none absolute inset-0"
        />
      )}
    </motion.div>
  );
}
