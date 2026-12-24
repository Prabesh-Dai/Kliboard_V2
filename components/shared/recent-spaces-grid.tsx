"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentSpaces, useAllRecentSpaces } from "@/hooks/use-space";
import { useAuth } from "@/components/auth-provider";
import { useLastSpaceName } from "@/stores/last-space-store";
import { screenFade } from "@/lib/animations";
import { FileText, Paperclip, FolderOpen, CircleDashed, Lock, LockOpen, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const GRID_LIMIT = 6;

function getIcon(hasText: boolean, hasFiles: boolean) {
  if (hasText && hasFiles) return FolderOpen;
  if (hasFiles) return Paperclip;
  if (hasText) return FileText;
  return CircleDashed;
}

function getDescription(content: string | null, fileCount: number): string {
  if (content?.trim()) {
    const firstLine = content.trim().split("\n")[0];
    return firstLine.length > 40 ? firstLine.slice(0, 40) + "…" : firstLine;
  }
  if (fileCount > 0) {
    return `${fileCount} ${fileCount === 1 ? "file" : "files"}`;
  }
  return "Empty space";
}

function DialogSpaceRow({
  space,
  showLock,
}: {
  space: { id: string; name: string; content: string; file_count: number; updated_at: string; is_locked: boolean };
  showLock: boolean;
}) {
  const Icon = getIcon(!!space.content?.trim(), space.file_count > 0);
  const { pending } = useLinkStatus();
  return (
    <div className="group relative flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-surface-container">
      <Icon className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-heading text-sm font-medium">
          {space.name}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {getDescription(space.content, space.file_count)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {showLock && (
          space.is_locked ? (
            <Lock className="size-3 text-muted-foreground/40" />
          ) : (
            <LockOpen className="size-3 text-muted-foreground/40" />
          )
        )}
        <span className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground/40">
          {format(new Date(space.updated_at), "MMM d")}
        </span>
      </div>
      {pending && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-surface-container-high/70 backdrop-blur-[1px]">
          <Loader2 className="size-4 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}

function SpaceCard({
  space,
  showLock,
}: {
  space: { id: string; name: string; content: string; file_count: number; updated_at: string; is_locked: boolean };
  showLock: boolean;
}) {
  const Icon = getIcon(!!space.content?.trim(), space.file_count > 0);
  const { pending } = useLinkStatus();
  return (
    <div className="group relative flex flex-col gap-2 rounded-lg bg-surface-container ring-1 ring-panel-edge p-4 transition-colors hover:bg-surface-container-high">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
          <p className="truncate font-heading text-sm font-medium">
            {space.name}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {showLock && (
            space.is_locked ? (
              <Lock className="size-3 text-muted-foreground/40" />
            ) : (
              <LockOpen className="size-3 text-muted-foreground/40" />
            )
          )}
          <span className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground/40">
            {format(new Date(space.updated_at), "MMM d")}
          </span>
        </div>
      </div>
      <p className="truncate text-xs text-muted-foreground">
        {getDescription(space.content, space.file_count)}
      </p>
      {pending && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-surface-container-high/70 backdrop-blur-[1px]">
          <Loader2 className="size-4 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}

export function RecentSpacesGrid() {
  const { data: spaces, isLoading, error } = useRecentSpaces();
  const { user } = useAuth();
  const showLock = Boolean(user);
  const [open, setOpen] = useState(false);
  const { data: allSpaces, isLoading: allLoading } = useAllRecentSpaces(open);
  const lastSpaceName = useLastSpaceName();
  const gridSpaces = spaces?.slice(0, GRID_LIMIT + 1) ?? [];
  const lastUsedIndex = gridSpaces.findIndex((space) => space.name === lastSpaceName);
  const mobileNeedsExtra = lastUsedIndex !== -1 && lastUsedIndex < GRID_LIMIT;
  const hasMore = !isLoading && spaces && spaces.length >= GRID_LIMIT;

  const dialogSpaces = allSpaces ?? spaces;

  return (
    <>
      <div className="relative min-h-28">
        <AnimatePresence mode="popLayout" initial={false}>
          {isLoading ? (
            <motion.div
              key="skeleton"
              variants={screenFade}
              exit="exit"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-19 rounded-lg" />
              ))}
            </motion.div>
          ) : error || !gridSpaces.length ? (
            <motion.div
              key="empty"
              variants={screenFade}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="flex min-h-28 items-center justify-center"
            >
              <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">No recently visited spaces</p>
            </motion.div>
          ) : (
            <motion.div
              key="grid"
              variants={screenFade}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {gridSpaces.map((space, index) => {
                const isExtra = index === GRID_LIMIT;
                if (isExtra && !mobileNeedsExtra) return null;
                const visibility =
                  index === lastUsedIndex ? "max-md:hidden" : isExtra ? "md:hidden" : undefined;
                return (
                  <div key={space.id} className={visibility}>
                    <Link href={`/space/${space.name}`}>
                      <SpaceCard space={space} showLock={showLock} />
                    </Link>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {hasMore && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-xs text-muted-foreground/60 transition-colors hover:text-muted-foreground"
          >
            Show all spaces
          </button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[70dvh] flex-col overflow-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Recent spaces</DialogTitle>
          </DialogHeader>
          <div className="-mx-5 min-h-0 flex-1 overflow-y-auto px-5">
            {allLoading && !allSpaces ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {dialogSpaces?.map((space) => (
                  <Link
                    key={space.id}
                    href={`/space/${space.name}`}
                    onClick={() => setOpen(false)}
                  >
                    <DialogSpaceRow space={space} showLock={showLock} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
