"use client";

import { useEffect, useState, type RefObject } from "react";
import { MainLink } from "@/components/shared/main-link";
import { Popover } from "@base-ui/react/popover";
import { addMinutes, format, isToday, isTomorrow } from "date-fns";
import { Lock } from "lucide-react";
import { AnimatedClock } from "@/components/space/animated-clock";
import { DurationSlider } from "@/components/space/duration-slider";
import {
  ADMIN_DURATION_OPTIONS,
  DURATION_OPTIONS,
  MAX_ANON_DURATION_MINUTES,
} from "@/lib/constants";

const CLOCK_TICK_MS = 5000;

function formatEnd(end: Date): string {
  const time = format(end, "HH:mm");
  if (isToday(end)) return time;
  if (isTomorrow(end)) return `tomorrow, ${time}`;
  return `${format(end, "d MMM")}, ${time}`;
}

interface DurationPanelProps {
  sliderRef: RefObject<HTMLDivElement | null>;
  title: string;
  duration: number;
  savedExpiry?: string;
  onDurationChange: (value: number) => void;
  isAdmin?: boolean;
  isAnon?: boolean;
  isGuestSpace?: boolean;
  hasUnsavedChanges?: boolean;
}

export function DurationPanel({
  sliderRef,
  title,
  duration,
  savedExpiry,
  onDurationChange,
  isAdmin,
  isAnon,
  isGuestSpace,
  hasUnsavedChanges,
}: DurationPanelProps) {
  const options = isAdmin ? ADMIN_DURATION_OPTIONS : DURATION_OPTIONS;
  const isLimited = Boolean(isAnon || isGuestSpace);
  const lastAllowed = isLimited
    ? options.filter((o) => o.value > 0 && o.value <= MAX_ANON_DURATION_MINUTES).length - 1
    : options.length - 1;
  const chosenIndex = options.findIndex((o) => o.value === duration);

  const [slidIndex, setSlidIndex] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  const index = slidIndex ?? chosenIndex;
  const minutes = index < 0 ? duration : options[index].value;
  const label = options[index]?.label ?? "Unlimited";
  const end =
    slidIndex === null && savedExpiry ? new Date(savedExpiry) : addMinutes(now, minutes);
  const endText = minutes === 0 ? "never deleted" : formatEnd(end);

  function handlePick(next: number) {
    setSlidIndex(null);
    onDurationChange(options[next].value);
  }

  return (
    <>
      <Popover.Close
        aria-label="Close"
        className="relative z-10 -m-4 flex cursor-pointer items-center gap-2 p-4 text-left font-heading font-medium whitespace-nowrap outline-none"
      >
        <span
          data-fold="value"
          className={`origin-left text-lg leading-5 text-primary [scale:calc(1-var(--fold)*var(--value-shrink))] [translate:calc(var(--fold)*var(--value-x))_calc(var(--fold)*var(--value-y))] ${slidIndex === null && title.endsWith("s") ? "tabular-nums" : ""}`}
        >
          {slidIndex === null ? title : label}
        </span>
        <span className="ml-auto text-sm leading-5 opacity-[calc(1-var(--fold)*2.2)]">{endText}</span>
        <span
          data-fold="clock"
          className="-mr-0.75 shrink-0 text-primary [scale:calc(1-var(--fold)*var(--clock-shrink))] [translate:calc(var(--fold)*var(--clock-x))_calc(var(--fold)*var(--clock-y))]"
        >
          <AnimatedClock className="size-5" />
        </span>
      </Popover.Close>
      <DurationSlider
        sliderRef={sliderRef}
        labels={options.map((o) => o.short)}
        index={index}
        lastAllowed={lastAllowed}
        valueText={minutes === 0 ? `${label}, ${endText}` : `${label}, deleted ${endText}`}
        onSlide={setSlidIndex}
        onPick={handlePick}
        onCancel={() => setSlidIndex(null)}
      />
      {isLimited && (
        <p className="relative flex items-center gap-1.5 text-xs leading-4 text-muted-foreground opacity-[calc(1-var(--fold)*12)]">
          <Lock className="size-2.5 shrink-0" />
          {isAnon ? (
            <span>
              <MainLink
                href="/login"
                target={hasUnsavedChanges ? "_blank" : undefined}
                className="font-medium text-primary underline-offset-4 hover:underline active:underline"
              >
                Sign in
              </MainLink>{" "}
              to keep it for {options[lastAllowed + 1].label}
            </span>
          ) : (
            <span>Guest spaces last {options[lastAllowed].label} at most</span>
          )}
        </p>
      )}
    </>
  );
}
