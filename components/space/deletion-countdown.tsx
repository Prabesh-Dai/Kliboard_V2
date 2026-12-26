"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { AnimatedClock } from "@/components/space/animated-clock";
import { DurationPanel } from "@/components/space/duration-panel";
import { ADMIN_DURATION_OPTIONS } from "@/lib/constants";
import { setFoldStart } from "@/lib/duration-fold";

const CARD_CLASS = "flex h-9 rounded-lg bg-surface-container ring-1 sm:h-13";

const FOLD_CLASS =
  "[transition:--fold_320ms_cubic-bezier(0.33,0,0.2,1)] data-ending-style:[--fold:1] data-starting-style:[--fold:1] motion-reduce:transition-none!";

const PANEL_CARD_CLASS =
  "absolute top-0 right-0 bottom-[calc(var(--fold)*(100%-var(--anchor-height)))] left-[calc(var(--fold)*(100%-var(--anchor-width)))] rounded-lg bg-surface-container shadow-[0px_24px_48px_rgb(0_0_0/calc(0.18*(1-var(--fold))))] ring-1 ring-panel-edge dark:shadow-[0px_24px_48px_rgb(0_0_0/calc(0.5*(1-var(--fold))))]";

interface RollingValueProps {
  countdown: string;
  durationLabel: string;
  showDuration: boolean;
}

function RollingValue({ countdown, durationLabel, showDuration }: RollingValueProps) {
  const [width, setWidth] = useState<number>();
  const measureText = useCallback((node: HTMLSpanElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.ceil(entry.borderBoxSize[0].inlineSize))
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      data-fold="value"
      style={{ width }}
      className={`relative block font-heading text-sm leading-5 font-medium whitespace-nowrap text-primary transition-[width] duration-300 ease-out motion-reduce:transition-none sm:text-base sm:leading-5 ${countdown.endsWith("s") ? "tabular-nums" : ""}`}
    >
      <span ref={measureText} aria-hidden="true" className="invisible block w-max">
        {showDuration ? durationLabel : countdown}
      </span>
      <span
        aria-hidden={showDuration}
        className={`absolute inset-0 flex items-center transition-transform duration-300 ease-out motion-reduce:transition-none ${showDuration ? "-translate-y-full" : ""}`}
      >
        {countdown}
      </span>
      <span
        aria-hidden={!showDuration}
        className={`absolute inset-0 flex items-center transition-transform duration-300 ease-out motion-reduce:transition-none ${showDuration ? "" : "translate-y-full"}`}
      >
        {durationLabel}
      </span>
    </span>
  );
}

interface DeletionCountdownProps {
  countdown: string;
  expiresAt?: string;
  isSaved: boolean;
  duration: number;
  onDurationChange?: (value: number) => void;
  isAdmin?: boolean;
  isAnon?: boolean;
  isGuestSpace?: boolean;
  hasUnsavedDuration?: boolean;
  hasUnsavedChanges?: boolean;
}

export function DeletionCountdown({
  countdown,
  expiresAt,
  isSaved,
  duration,
  onDurationChange,
  isAdmin,
  isAnon,
  isGuestSpace,
  hasUnsavedDuration,
  hasUnsavedChanges,
}: DeletionCountdownProps) {
  const durationLabel = ADMIN_DURATION_OPTIONS.find((o) => o.value === duration)?.label ?? "";

  const [showFlash, setShowFlash] = useState(false);
  const [isPanelShown, setIsPanelShown] = useState(false);
  const flashTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isFirstRender = useRef(true);
  const sliderRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (!isSaved) return;
    setShowFlash(true);
    clearTimeout(flashTimeout.current);
    flashTimeout.current = setTimeout(() => setShowFlash(false), 2000);
    return () => clearTimeout(flashTimeout.current);
  }, [duration, isSaved]);

  const attachPanel = useCallback((panel: HTMLDivElement | null) => {
    panelRef.current = panel;
    if (panel && boxRef.current) setFoldStart(boxRef.current, panel);
  }, []);

  function handleOpenChange(open: boolean) {
    if (open) setIsPanelShown(true);
    else if (boxRef.current && panelRef.current) setFoldStart(boxRef.current, panelRef.current);
  }

  const showDuration = duration === 0 || !isSaved || showFlash || Boolean(hasUnsavedDuration);
  const value = (
    <RollingValue countdown={countdown} durationLabel={durationLabel} showDuration={showDuration} />
  );

  if (!onDurationChange) {
    return (
      <div className={`${CARD_CLASS} items-stretch overflow-hidden px-3 ring-panel-edge sm:px-4`}>
        <span className="sr-only">Time left</span>
        {value}
      </div>
    );
  }

  return (
    <Popover.Root
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={(open) => {
        if (!open) setIsPanelShown(false);
      }}
    >
      <Popover.Trigger
        ref={boxRef}
        aria-label={`${showDuration ? durationLabel : countdown}, change how long to keep it`}
        className={`group/box cursor-pointer p-0.75 outline-none focus-visible:ring-primary/40 sm:p-1 ${CARD_CLASS} ${isPanelShown ? "ring-transparent" : "ring-panel-edge"}`}
      >
        <span
          data-fold="groove"
          className="flex rounded-[0.375rem] bg-foreground/8 p-0.75 sm:p-1 dark:bg-background"
        >
          <span
            data-fold="knob"
            className="flex overflow-hidden rounded-[0.3125rem] bg-knob px-2.5 shadow-[0_2px_8px_rgba(0,0,0,0.12)] transition-colors group-hover/box:bg-[color-mix(in_oklab,var(--knob),var(--foreground)_6%)] group-active/box:bg-[color-mix(in_oklab,var(--knob),var(--foreground)_14%)] group-active/box:duration-0 sm:px-3.5 dark:shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
          >
            {value}
          </span>
          <span className="-mr-0.75 grid w-7.5 place-items-center text-primary sm:-mr-1 sm:w-11">
            <span data-fold="clock">
              <AnimatedClock className="size-4.5 sm:size-5" />
            </span>
          </span>
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="end"
          sideOffset={({ anchor }) => -anchor.height}
          collisionAvoidance={{ side: "none", align: "none" }}
          className="isolate z-50 outline-none"
        >
          <Popover.Popup
            ref={attachPanel}
            initialFocus={sliderRef}
            className={`relative grid w-[calc(100vw-3rem)] max-w-85.5 gap-4 p-4 text-foreground outline-none ${FOLD_CLASS}`}
          >
            <span aria-hidden="true" className={PANEL_CARD_CLASS} />
            <DurationPanel
              sliderRef={sliderRef}
              title={showDuration ? durationLabel : countdown}
              duration={duration}
              savedExpiry={isSaved && !hasUnsavedDuration ? expiresAt : undefined}
              onDurationChange={onDurationChange}
              isAdmin={isAdmin}
              isAnon={isAnon}
              isGuestSpace={isGuestSpace}
              hasUnsavedChanges={hasUnsavedChanges}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
