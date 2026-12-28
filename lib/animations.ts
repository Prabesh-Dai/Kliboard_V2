import type { Transition, Variants } from "motion/react";

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
// For whole-page reveals: a slow start hides a late first frame
export const EASE_GENTLE = [0.33, 0, 0.2, 1] as const;

export const DURATION = {
  fast: 0.15,
  base: 0.2,
  slow: 0.25,
  medium: 0.35,
  themeSwitch: 0.4,
} as const;

export const baseTransition: Transition = {
  duration: DURATION.base,
  ease: EASE_OUT,
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

export const iconFade: Variants = {
  hidden: { opacity: 0, scale: 0.8 },
  visible: { opacity: 1, scale: 1, transition: { duration: DURATION.slow, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: DURATION.fast } },
};

export const fileItemVariants: Variants = {
  hidden: { opacity: 0, y: -8 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 8, scale: 0.97 },
};

export const errorVariants: Variants = {
  hidden: { opacity: 0, y: -4 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

export const scaleReveal: Variants = {
  hidden: { opacity: 0, scale: 0.97 },
  visible: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.97 },
};

export const cardGrid: Variants = {
  hidden: {},
  visible: (delay: number) => ({
    transition: { staggerChildren: 0.05, delayChildren: delay },
  }),
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } },
};

// Same rise and speed as .animate-enter in globals.css
export const cardEnter: Variants = {
  hidden: (isMobile: boolean) => ({ opacity: 0.01, y: isMobile ? 16 : 8 }),
  visible: (isMobile: boolean) => ({
    opacity: 1,
    y: 0,
    transition: isMobile
      ? { duration: 0.4, ease: EASE_GENTLE }
      : { duration: DURATION.base, ease: EASE_OUT },
  }),
};

export const screenFade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DURATION.slow, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASE_OUT } },
};

// Starts just above zero: browsers skip drawing fully transparent content, then stall when it appears
export const screenReveal: Variants = {
  hidden: { opacity: 0.01, transition: { duration: 0 } },
  visible: { opacity: 1, transition: { duration: DURATION.medium, ease: EASE_GENTLE } },
  exit: { opacity: 0, transition: { duration: DURATION.medium, ease: EASE_GENTLE } },
};

export const stripReveal: Variants = {
  hidden: { opacity: 0, height: 0, marginBottom: "-0.5rem" },
  visible: { opacity: 1, height: "auto", marginBottom: 0 },
  exit: { opacity: 0, height: 0, marginBottom: "-0.5rem" },
};

export const switchVariants: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.95 },
};

export const iconSwap: Variants = {
  hidden: { opacity: 0, scale: 0.5, rotate: -90 },
  visible: { opacity: 1, scale: 1, rotate: 0 },
  exit: { opacity: 0, scale: 0.5, rotate: 90 },
};
