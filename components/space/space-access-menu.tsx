"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LockOpen,
  RotateCcwKey,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { iconSwap, DURATION, EASE_OUT } from "@/lib/animations";

interface SpaceAccessMenuProps {
  isPrivate: boolean;
  isLocked: boolean;
  spaceExists: boolean;
  showLockState: boolean;
  canSetVisibility: boolean;
  canToggleLock: boolean;
  visibilityPending?: boolean;
  lockPending?: boolean;
  onVisibilityChange: (isPrivate: boolean) => void;
  onToggleLock: () => void;
  onRotatePassword: () => void;
}

const LABEL_CLASS =
  "flex items-center gap-1.5 whitespace-nowrap text-[11px] uppercase tracking-[0.2em] text-muted-foreground md:text-[10px]";

const ITEM_CLASS = "gap-3.5 px-3 py-2.5 md:gap-1.5 md:px-1.5 md:py-1";
const ITEM_ICON_CLASS = "size-4.5 text-muted-foreground md:size-3.5";
const CHECK_CLASS = "pr-10 md:pr-8 max-md:[&>[data-slot$=indicator]]:right-3 max-md:[&>[data-slot$=indicator]]:text-primary";

function SwapIcon({ swapKey, children }: { swapKey: string; children: React.ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={swapKey}
        variants={iconSwap}
        initial="hidden"
        animate="visible"
        exit="exit"
        transition={{ duration: DURATION.fast, ease: EASE_OUT }}
        className="inline-flex"
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

function ItemText({ label, hint }: { label: string; hint: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-[15px] font-medium md:text-xs">{label}</span>
      <span className="mt-0.5 block text-xs text-muted-foreground md:hidden">{hint}</span>
    </span>
  );
}

function SwitchMark({ isOn }: { isOn: boolean }) {
  return (
    <span
      aria-hidden
      className={`ml-auto flex h-6 w-10 shrink-0 rounded-full p-0.75 transition-colors duration-200 md:hidden ${isOn ? "bg-primary" : "bg-foreground/15"}`}
    >
      <span
        className={`size-4.5 rounded-full transition-[translate,background-color] duration-200 ease-out ${isOn ? "translate-x-4 bg-primary-foreground" : "bg-muted-foreground"}`}
      />
    </span>
  );
}

export function SpaceAccessMenu({
  isPrivate,
  isLocked,
  spaceExists,
  showLockState,
  canSetVisibility,
  canToggleLock,
  visibilityPending,
  lockPending,
  onVisibilityChange,
  onToggleLock,
  onRotatePassword,
}: SpaceAccessMenuProps) {
  const [open, setOpen] = useState(false);

  const summary = (
    <>
      <span className="inline-flex items-center gap-1">
        <SwapIcon swapKey={`read-${visibilityPending ? "pending" : isPrivate ? "private" : "public"}`}>
          {visibilityPending ? (
            <Loader2 className="size-3 animate-spin md:size-2.5" />
          ) : isPrivate ? (
            <KeyRound className="size-3 md:size-2.5" />
          ) : (
            <Globe className="size-3 md:size-2.5" />
          )}
        </SwapIcon>
        {isPrivate ? "Private" : "Public"}
      </span>
      {showLockState && (
        <>
          <span aria-hidden className="text-muted-foreground/40">
            &middot;
          </span>
          <span className="inline-flex items-center gap-1">
            <SwapIcon swapKey={`write-${lockPending ? "pending" : isLocked ? "locked" : "unlocked"}`}>
              {lockPending ? (
                <Loader2 className="size-3 animate-spin md:size-2.5" />
              ) : isLocked ? (
                <Lock className="size-3 md:size-2.5" />
              ) : (
                <LockOpen className="size-3 md:size-2.5" />
              )}
            </SwapIcon>
            {isLocked ? "Locked" : "Unlocked"}
          </span>
        </>
      )}
    </>
  );

  if (!canSetVisibility && !canToggleLock) {
    return <p className={LABEL_CLASS}>{spaceExists ? summary : "Space"}</p>;
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        className={`${LABEL_CLASS} -my-3 cursor-pointer rounded-sm py-3 outline-none transition-colors hover:text-foreground focus-visible:text-foreground active:text-foreground md:my-0 md:py-0`}
      >
        {summary}
        <ChevronDown
          className={`size-3 md:size-2.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[calc(100vw-3rem)] max-w-88 p-1.5 max-md:-mt-2 md:w-52 md:p-1">
        <DropdownMenuRadioGroup
          value={isPrivate ? "private" : "public"}
          onValueChange={(value) => onVisibilityChange(value === "private")}
        >
          <DropdownMenuRadioItem
            value="public"
            closeOnClick
            disabled={visibilityPending}
            className={`${ITEM_CLASS} ${CHECK_CLASS}`}
          >
            {visibilityPending && !isPrivate ? (
              <Loader2 className={`${ITEM_ICON_CLASS} animate-spin`} />
            ) : (
              <Globe className={ITEM_ICON_CLASS} />
            )}
            <ItemText label="Public" hint="Anyone with the name can open it" />
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem
            value="private"
            closeOnClick
            disabled={visibilityPending}
            className={`${ITEM_CLASS} ${CHECK_CLASS}`}
          >
            {visibilityPending && isPrivate ? (
              <Loader2 className={`${ITEM_ICON_CLASS} animate-spin`} />
            ) : (
              <KeyRound className={ITEM_ICON_CLASS} />
            )}
            <ItemText label="Private" hint="Needs a password" />
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />

        {spaceExists ? (
          <DropdownMenuCheckboxItem
            checked={!isLocked}
            onCheckedChange={onToggleLock}
            disabled={!canToggleLock || lockPending}
            className={`${ITEM_CLASS} max-md:pr-3 max-md:[&>[data-slot$=indicator]]:hidden`}
          >
            {lockPending ? (
              <Loader2 className={`${ITEM_ICON_CLASS} animate-spin`} />
            ) : isLocked ? (
              <Lock className={ITEM_ICON_CLASS} />
            ) : (
              <LockOpen className={ITEM_ICON_CLASS} />
            )}
            <ItemText
              label="Let others edit"
              hint={isPrivate ? "Anyone signed in with the password" : "Anyone signed in can change it"}
            />
            <SwitchMark isOn={!isLocked} />
          </DropdownMenuCheckboxItem>
        ) : (
          <DropdownMenuItem disabled className={ITEM_CLASS}>
            <Lock className={ITEM_ICON_CLASS} />
            <ItemText label="Let others edit" hint="Save the space first" />
            <SwitchMark isOn={false} />
          </DropdownMenuItem>
        )}

        {isPrivate && spaceExists && (
          <DropdownMenuItem
            onClick={onRotatePassword}
            disabled={visibilityPending}
            className={ITEM_CLASS}
          >
            <RotateCcwKey className={ITEM_ICON_CLASS} />
            <ItemText label="Change password" hint="Others will need the new one" />
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
