"use client";

import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Lock } from "lucide-react";
import { DURATION, EASE_OUT } from "@/lib/animations";

const DRAG_START_PX = 4;
const RESISTANCE = 0.12;

const GROOVE_FOLD_CLASS =
  "rounded-[calc(0.625rem-var(--fold)*0.25rem)] [--spare:calc((1-var(--fold))*-2px)] [clip-path:inset(calc(var(--fold)*var(--groove-trim-y)+var(--spare))_var(--spare)_calc(var(--fold)*var(--groove-trim-y)+var(--spare))_calc(var(--fold)*var(--groove-trim-x)+var(--spare))_round_calc(0.75rem-var(--fold)*0.375rem))] [translate:calc(var(--fold)*var(--groove-x))_calc(var(--fold)*var(--groove-y))]";

const KNOB_FOLD_CLASS =
  "inset-y-[calc(var(--fold)*var(--knob-trim-y))] w-[calc(var(--knob-width)+var(--fold)*(var(--knob-start-width)-var(--knob-width)))] rounded-[calc(0.375rem-var(--fold)*0.0625rem)] [translate:calc(var(--fold)*var(--knob-x)-50%)]";

interface DurationSliderProps {
  sliderRef: RefObject<HTMLDivElement | null>;
  labels: string[];
  index: number;
  lastAllowed: number;
  valueText: string;
  onSlide: (index: number) => void;
  onPick: (index: number) => void;
  onCancel: () => void;
}

export function DurationSlider({
  sliderRef,
  labels,
  index,
  lastAllowed,
  valueText,
  onSlide,
  onPick,
  onCancel,
}: DurationSliderProps) {
  const reduceMotion = useReducedMotion();
  const railRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    startX: number;
    offset: number;
    isMoving: boolean;
    index: number;
  } | null>(null);
  const last = labels.length - 1;
  const position = useMotionValue(Math.max(index, 0));
  const x = useTransform(position, (value) => `calc(${(value / last) * 100}% * (1 - var(--fold)))`);

  function settle(target: number) {
    animate(position, Math.max(target, 0), {
      duration: reduceMotion ? 0 : DURATION.slow,
      ease: EASE_OUT,
    });
  }

  useEffect(() => {
    if (drag.current?.isMoving) return;
    const motionToIndex = animate(position, Math.max(index, 0), {
      duration: reduceMotion ? 0 : DURATION.slow,
      ease: EASE_OUT,
    });
    return () => motionToIndex.stop();
  }, [index, position, reduceMotion]);

  function pointerPosition(event: PointerEvent): number {
    const rail = railRef.current!.getBoundingClientRect();
    return ((event.clientX - rail.left) / rail.width) * last;
  }

  function nearestStop(value: number): number {
    return Math.min(lastAllowed, Math.max(0, Math.round(value)));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const next = nearestStop(pointerPosition(event));
    if (index < 0) position.set(next);
    drag.current = { startX: event.clientX, offset: 0, isMoving: false, index: next };
    onSlide(next);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    if (!current.isMoving) {
      if (Math.abs(event.clientX - current.startX) < DRAG_START_PX) return;
      position.stop();
      current.isMoving = true;
      current.offset = position.get() - pointerPosition(event);
    }
    const target = pointerPosition(event) + current.offset;
    const limited = Math.min(lastAllowed, Math.max(0, target));
    position.set(limited + (target - limited) * RESISTANCE);
    current.index = nearestStop(limited);
    onSlide(current.index);
  }

  function handlePointerUp() {
    if (!drag.current) return;
    const { isMoving, index: next } = drag.current;
    drag.current = null;
    if (isMoving) settle(next);
    onPick(next);
  }

  function handlePointerCancel() {
    if (!drag.current) return;
    if (drag.current.isMoving) settle(index);
    drag.current = null;
    onCancel();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const targets: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      Home: 0,
      End: lastAllowed,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    const next = nearestStop(targets[event.key]);
    if (next === index) return;
    onSlide(next);
    onPick(next);
  }

  return (
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      aria-label="Keep this space for"
      aria-valuemin={0}
      aria-valuemax={lastAllowed}
      aria-valuenow={Math.max(index, 0)}
      aria-valuetext={valueText}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
      data-fold="groove"
      className={`relative h-11 cursor-grab touch-pan-y overflow-hidden bg-foreground/8 font-heading text-[13px] font-medium outline-none select-none focus-visible:ring-1 focus-visible:ring-primary/40 active:cursor-grabbing dark:bg-background ${GROOVE_FOLD_CLASS}`}
    >
      <div
        ref={railRef}
        data-fold="rail"
        className={`pointer-events-none absolute inset-y-1 ${last > 4 ? "inset-x-7 [--knob-width:3rem]" : "inset-x-8 [--knob-width:3.5rem]"}`}
      >
        <div className="absolute inset-0 opacity-[calc(1-var(--fold)*2.2)]">
          {labels.map((label, i) => (
            <span
              key={label}
              style={{ left: `${(i / last) * 100}%` }}
              className={`absolute inset-y-0 flex -translate-x-1/2 items-center gap-1 text-muted-foreground ${i > lastAllowed ? "opacity-50" : ""}`}
            >
              {i > lastAllowed && <Lock className="size-2.5" />}
              {label}
            </span>
          ))}
        </div>
        <motion.div style={{ x }} className={`absolute inset-0 ${index < 0 ? "opacity-(--fold)" : ""}`}>
          <span
            className={`absolute left-0 flex items-center justify-center bg-knob text-sm font-semibold text-primary shadow-[0_2px_8px_rgba(0,0,0,0.12)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.35)] ${KNOB_FOLD_CLASS}`}
          >
            <span className="opacity-[calc(1-var(--fold)*2.2)]">{labels[index]}</span>
          </span>
        </motion.div>
      </div>
    </div>
  );
}
