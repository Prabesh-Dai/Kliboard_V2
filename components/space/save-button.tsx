"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Cloud, CloudCheck, Lock, Trash2 } from "lucide-react";
import { DURATION, fadeIn, iconFade } from "@/lib/animations";

const SAVED_LABEL_MS = 1300;

export type SaveState =
  | "empty"
  | "save"
  | "update"
  | "saving"
  | "uploading"
  | "saved"
  | "delete"
  | "claim"
  | "claiming"
  | "login"
  | "locked";

const PILL_CLASS =
  "group/save flex h-11 rounded-full font-heading text-sm font-medium outline-none transition-[background-color,scale] duration-200 focus-visible:ring-2 focus-visible:ring-primary/50 enabled:cursor-pointer enabled:active:scale-97 disabled:cursor-default";

const PILL_TONE = {
  open: "bg-surface-container-lowest dark:bg-surface-bright",
  resting: "bg-surface-container-high text-muted-foreground",
};

const DISC_TONE = {
  ready: "bg-primary text-primary-foreground group-hover/save:bg-primary/85",
  busy: "bg-primary/16 text-primary",
  resting: "text-muted-foreground/70",
  delete: "bg-destructive text-destructive-foreground group-hover/save:bg-destructive/85",
};

const ICONS = { cloud: Cloud, saved: CloudCheck, delete: Trash2, locked: Lock };

function WithSpace({ verb }: { verb: string }) {
  return (
    <>
      {verb}
      <span className="hidden sm:inline">&nbsp;space</span>
    </>
  );
}

interface PillContentProps {
  label: ReactNode;
  labelKey: string;
  isOpen: boolean;
  icon: keyof typeof ICONS;
  tone: keyof typeof DISC_TONE;
  labelClass?: string;
  isLink?: boolean;
  ring?: number | "running";
}

function PillContent({ label, labelKey, isOpen, icon, tone, labelClass = "", isLink, ring }: PillContentProps) {
  const [labelWidth, setLabelWidth] = useState<number>();
  const measureLabel = useCallback((node: HTMLSpanElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setLabelWidth(Math.ceil(entry.borderBoxSize[0].inlineSize))
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const Icon = ICONS[icon];

  return (
    <>
      <span
        aria-hidden="true"
        style={{ width: isOpen ? labelWidth : 0 }}
        className={`relative block overflow-hidden whitespace-nowrap tabular-nums transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${labelClass}`}
      >
        <span ref={measureLabel} className="invisible block w-max pr-3 pl-4.5">
          {label}
        </span>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.span
              key={labelKey}
              variants={fadeIn}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={{ duration: DURATION.fast }}
              className="absolute inset-y-0 right-0 flex items-center pr-3 pl-4.5"
            >
              {isLink ? (
                <span className="underline-offset-4 group-hover/save:underline group-active/save:underline">
                  {label}
                </span>
              ) : (
                label
              )}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span
        aria-hidden="true"
        className={`relative m-1.25 grid size-8.5 shrink-0 place-items-center rounded-full transition-colors duration-200 ${DISC_TONE[tone]}`}
      >
        <AnimatePresence initial={false}>
          {ring !== undefined && (
            <motion.svg
              key="ring"
              viewBox="0 0 34 34"
              variants={fadeIn}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={{ duration: DURATION.base }}
              className="absolute inset-0 fill-none stroke-primary"
            >
              <circle
                cx="17"
                cy="17"
                r="15.5"
                pathLength={100}
                strokeWidth="2"
                strokeLinecap="round"
                transform="rotate(-90 17 17)"
                style={{ strokeDasharray: ring === "running" ? "28 72" : `${ring} ${100 - ring}` }}
                className={`transition-[stroke-dasharray] duration-250 ease-out ${ring === "running" ? "animate-ring-run" : ""}`}
              />
            </motion.svg>
          )}
          <motion.span
            key={icon}
            variants={iconFade}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute"
          >
            <Icon
              strokeWidth={1.9}
              className={icon === "cloud" || icon === "saved" ? "size-4.75" : "size-4"}
            />
          </motion.span>
        </AnimatePresence>
      </span>
    </>
  );
}

interface SaveButtonProps {
  state: SaveState;
  progress: { completed: number; total: number };
  loginLabel: string;
  disabled?: boolean;
  onClick: () => void;
}

export function SaveButton({ state, progress, loginLabel, disabled, onClick }: SaveButtonProps) {
  const [seen, setSeen] = useState({ state, justSaved: false });
  if (seen.state !== state) {
    const wasBusy = seen.state === "saving" || seen.state === "uploading";
    setSeen({ state, justSaved: state === "saved" && wasBusy });
  }

  useEffect(() => {
    if (!seen.justSaved) return;
    const id = setTimeout(
      () => setSeen((current) => ({ ...current, justSaved: false })),
      SAVED_LABEL_MS
    );
    return () => clearTimeout(id);
  }, [seen.justSaved]);

  const isBusy = state === "saving" || state === "uploading";
  const isResting = state === "empty" || (state === "saved" && !seen.justSaved);
  const isLink = state === "claim" || state === "login";
  const isLock = isLink || state === "locked" || state === "claiming";
  const isReady = isLink || state === "save" || state === "update" || state === "delete";
  const uploadLabel = `Uploading ${Math.min(progress.completed + 1, progress.total)} of ${progress.total}`;

  // While folded, the label is already the next action, so its width is known before it opens.
  const labels: Record<SaveState, { name: string; text: ReactNode }> = {
    empty: { name: "Nothing to save", text: <WithSpace verb="Save" /> },
    save: { name: "Save space", text: <WithSpace verb="Save" /> },
    update: { name: "Update", text: "Update" },
    saving: { name: "Saving", text: "Saving" },
    uploading: { name: uploadLabel, text: uploadLabel },
    saved: { name: "Saved", text: seen.justSaved ? "Saved" : "Update" },
    delete: { name: "Delete space", text: <WithSpace verb="Delete" /> },
    claim: { name: "Claim space", text: "Claim space" },
    claiming: { name: "Claiming", text: "Claiming" },
    login: { name: loginLabel, text: loginLabel },
    locked: { name: "Locked", text: "Locked" },
  };
  const labelClass =
    state === "delete"
      ? "text-destructive dark:text-[color-mix(in_oklab,var(--destructive),var(--foreground)_40%)]"
      : isLink
        ? "text-primary"
        : "";

  return (
    <button
      type="button"
      aria-label={labels[state].name}
      onClick={onClick}
      disabled={disabled || !isReady}
      className={`${PILL_CLASS} ${isResting || state === "locked" ? PILL_TONE.resting : PILL_TONE.open}`}
    >
      <PillContent
        label={labels[state].text}
        labelKey={state}
        labelClass={labelClass}
        isLink={isLink}
        isOpen={!isResting}
        icon={isLock ? "locked" : state === "delete" ? "delete" : state === "saved" ? "saved" : "cloud"}
        tone={
          state === "delete"
            ? "delete"
            : isLock || isResting
              ? "resting"
              : isBusy || state === "saved"
                ? "busy"
                : "ready"
        }
        ring={
          state === "saving"
            ? "running"
            : state === "uploading"
              ? Math.max(4, (progress.completed / progress.total) * 100)
              : undefined
        }
      />
    </button>
  );
}
