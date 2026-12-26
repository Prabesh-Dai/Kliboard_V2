"use client";

import { useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

interface AnimatedClockProps {
  className?: string;
}

const CX = 12;
const CY = 14;
const HAND_LENGTH = 5;
const REDRAW_MS = 100;

export function AnimatedClock({ className = "" }: AnimatedClockProps) {
  const reduceMotion = useReducedMotion();
  const handRef = useRef<SVGLineElement>(null);

  // Firefox turns a CSS-rotated line this small into jagged blocks, so its end point moves instead.
  useLayoutEffect(() => {
    if (reduceMotion) return;
    function drawHand() {
      const angle = ((Date.now() % 60000) / 60000) * 2 * Math.PI;
      handRef.current?.setAttribute("x2", (CX + HAND_LENGTH * Math.sin(angle)).toFixed(3));
      handRef.current?.setAttribute("y2", (CY - HAND_LENGTH * Math.cos(angle)).toFixed(3));
    }
    drawHand();
    const id = setInterval(drawHand, REDRAW_MS);
    return () => clearInterval(id);
  }, [reduceMotion]);

  // The button on top pushes the ring below the middle, so the view is shifted to centre the ring instead.
  return (
    <svg
      viewBox="0 1.5 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`overflow-visible ${className}`}
    >
      <line x1="10" x2="14" y1="2" y2="2" />
      <circle cx={CX} cy={CY} r="8" />
      <line ref={handRef} x1={CX} y1={CY} x2={CX} y2={CY - HAND_LENGTH} />
    </svg>
  );
}
