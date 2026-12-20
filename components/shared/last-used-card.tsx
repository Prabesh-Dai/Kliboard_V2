"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import {
  CircleDashed,
  ClipboardPaste,
  Copy,
  FileText,
  FolderOpen,
  KeyRound,
  Loader2,
  Lock,
  Paperclip,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/auth-provider";
import { useSpace, useUpdateSpace, type SpaceError } from "@/hooks/use-space";
import { useLastSpaceName, useLastSpaceStore } from "@/stores/last-space-store";
import { useIsMobile } from "@/hooks/use-is-mobile";
import {
  readClipboardText,
  copyImageToClipboard,
  CLIPBOARD_READ_MESSAGES,
  IMAGE_COPY_MESSAGES,
} from "@/lib/clipboard";
import {
  IMAGE_MIME_TYPES,
  LAST_SPACE_HTML_CLASS,
  MAX_CONTENT_LENGTH,
  SIGNED_URL_TTL_SECONDS,
} from "@/lib/constants";

const PREVIEW_LINE_HEIGHT_PX = 22;
const PREVIEW_LINES = 3;
const PREVIEW_TEXT_LIMIT = 600;
const MAX_PREVIEW_IMAGES = 3;
const MAX_PREVIEW_FILE_NAMES = 4;

interface PreviewFile {
  id: string;
  filename: string;
  mime_type: string;
  signed_url: string | null;
}

const ACTION_CLASS =
  "flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm bg-surface-container-high text-[10px] dark:bg-surface-bright font-medium uppercase tracking-widest text-foreground transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40";

function getIcon(hasText: boolean, hasFiles: boolean) {
  if (hasText && hasFiles) return FolderOpen;
  if (hasFiles) return Paperclip;
  if (hasText) return FileText;
  return CircleDashed;
}

function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface-container p-4 ring-1 ring-panel-edge">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-3 w-12" />
      </div>
      <div className="flex h-[66px] flex-col gap-2.5 pt-1.5">
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
        <Skeleton className="h-3 w-2/5" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-8 flex-1 rounded-sm" />
        <Skeleton className="h-8 flex-1 rounded-sm" />
      </div>
    </div>
  );
}

export function LastUsedCard() {
  const storedName = useLastSpaceName();
  const isMobile = useIsMobile();
  const name = isMobile ? storedName : null;
  const clearLastSpace = useLastSpaceStore((state) => state.clearLastSpace);
  const { user } = useAuth();
  const router = useRouter();
  const spaceQuery = useSpace(name ?? "", { enabled: Boolean(name) });
  const updateSpace = useUpdateSpace(name ?? "");
  const [isPasting, setIsPasting] = useState(false);
  const [isCopyingImage, setIsCopyingImage] = useState(false);
  const [textLines, setTextLines] = useState(0);
  const [overflowing, setOverflowing] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);

  const spaceError = spaceQuery.error as SpaceError | null;
  const isGone = Boolean(name && spaceError?.status === 404);
  const isPrivate = Boolean(spaceError?.requiresPassword);
  const space = isGone || isPrivate ? undefined : spaceQuery.data;
  const text = space?.content.trim() ?? "";
  const previewText = text.slice(0, PREVIEW_TEXT_LIMIT);
  const hasRoomForFiles =
    Boolean(space?.file_count) && (!text || (textLines > 0 && textLines < PREVIEW_LINES));

  const { data: files, isLoading: filesLoading } = useQuery({
    queryKey: ["files", name],
    queryFn: async () => {
      const res = await fetch(`/api/spaces/${name}/files`);
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error ?? "Failed to load files");
      }
      return res.json() as Promise<PreviewFile[]>;
    },
    enabled: Boolean(name) && hasRoomForFiles,
    staleTime: (SIGNED_URL_TTL_SECONDS - 600) * 1000,
  });

  useEffect(() => {
    document.documentElement.classList.toggle(LAST_SPACE_HTML_CLASS, Boolean(storedName));
  }, [storedName]);

  useEffect(() => {
    if (isGone) clearLastSpace();
  }, [isGone, clearLastSpace]);

  const images = (files ?? [])
    .filter((file) => IMAGE_MIME_TYPES.includes(file.mime_type) && file.signed_url)
    .slice(0, MAX_PREVIEW_IMAGES);
  const otherFiles = (files ?? []).slice(0, MAX_PREVIEW_FILE_NAMES);
  const fileCount = files?.length ?? space?.file_count ?? 0;

  useEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const measure = () => {
      const textHeight = textRef.current?.scrollHeight ?? 0;
      setTextLines(Math.round(textHeight / PREVIEW_LINE_HEIGHT_PX));
      setOverflowing(inner.scrollHeight > box.clientHeight + 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [previewText, images.length, fileCount, space?.id]);

  if (!name || isGone) {
    return (
      <section aria-hidden className="hidden w-full max-w-lg max-md:[.has-last-space_&]:block">
        <p className="mb-3.5 mt-5 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
          last used
        </p>
        <CardSkeleton />
      </section>
    );
  }

  const isOwner = Boolean(user && space?.owner_id === user.id);
  const canModify = Boolean(space) && (isOwner || (Boolean(user) && !space?.is_locked));
  const Icon = isPrivate ? KeyRound : getIcon(Boolean(text), fileCount > 0);

  const firstImageUrl = images[0]?.signed_url ?? null;
  const canCopy = Boolean(space?.content) || Boolean(firstImageUrl);

  async function handleCopy() {
    if (!space?.content) {
      if (!firstImageUrl) return;
      setIsCopyingImage(true);
      const result = await copyImageToClipboard(firstImageUrl);
      setIsCopyingImage(false);
      if (result.ok) toast.success("Image copied");
      else toast.error(IMAGE_COPY_MESSAGES[result.reason]);
      return;
    }
    try {
      await navigator.clipboard.writeText(space.content);
      toast.success("Copied to clipboard");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Copy failed";
      toast.error(msg);
    }
  }

  async function savePaste(nextContent: string, successMessage: string, undoTo?: string) {
    setIsPasting(true);
    try {
      await updateSpace.mutateAsync({ content: nextContent });
      toast.success(
        successMessage,
        undoTo === undefined
          ? undefined
          : { action: { label: "Undo", onClick: () => savePaste(undoTo, "Paste undone") } }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Couldn't save the pasted text";
      toast.error(msg);
    } finally {
      setIsPasting(false);
    }
  }

  async function handlePaste() {
    if (!space || isPasting) return;
    if (!canModify) {
      if (user) {
        toast.info("This space is locked by its owner");
      } else {
        toast.info("Log in to paste into this space", {
          action: { label: "Log in", onClick: () => router.push("/login") },
        });
      }
      return;
    }
    const result = await readClipboardText();
    if (!result.ok) {
      const message = CLIPBOARD_READ_MESSAGES[result.reason];
      if (result.reason === "empty") toast.warning(message);
      else toast.error(message);
      return;
    }
    if (result.text.length > MAX_CONTENT_LENGTH) {
      toast.error(
        `That's too long to paste (max ${MAX_CONTENT_LENGTH.toLocaleString()} characters)`
      );
      return;
    }
    if (result.text === space.content) {
      toast.success("Already saved");
      return;
    }
    await savePaste(result.text, "Pasted and saved", space.content);
  }

  const showLoading = spaceQuery.isLoading;

  return (
    <section className="hidden w-full max-w-lg max-md:[.has-last-space_&]:block">
      <p className="mb-3.5 mt-5 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
        last used
      </p>
      {showLoading ? (
        <CardSkeleton />
      ) : (
        <div className="group relative flex flex-col gap-3 rounded-lg bg-surface-container p-4 ring-1 ring-panel-edge transition-colors hover:bg-surface-container-high">
          <Link
            href={`/space/${name}`}
            aria-label={`Open ${name}`}
            className="absolute inset-0 rounded-lg"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Icon className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
              <p className="truncate font-heading text-sm font-medium">{name}</p>
            </div>
            {space && (
              <span className="shrink-0 text-[9px] font-medium uppercase tracking-wider text-muted-foreground/40">
                {formatDistanceToNowStrict(new Date(space.updated_at), { addSuffix: true })}
              </span>
            )}
          </div>

          <div
            ref={boxRef}
            className={`h-[66px] overflow-hidden ${
              overflowing ? "[mask-image:linear-gradient(to_bottom,#000_38%,transparent)]" : ""
            }`}
          >
            <div ref={innerRef} className="flex flex-col gap-1.5">
              {!space ? (
                <p className="text-xs leading-[22px] text-muted-foreground">
                  {isPrivate ? "Private space. Open it to enter the password" : "Couldn't load this space"}
                </p>
              ) : (
                <>
                  {previewText && (
                    <p
                      ref={textRef}
                      className="whitespace-pre-wrap break-words font-heading text-[15px] leading-[22px]"
                    >
                      {previewText}
                    </p>
                  )}
                  {images.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      {images.map((file) => (
                        <div
                          key={file.id}
                          className="relative aspect-square overflow-hidden rounded-md bg-surface-container-high"
                        >
                          <Image
                            src={file.signed_url ?? ""}
                            alt=""
                            fill
                            sizes="160px"
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                      ))}
                    </div>
                  ) : !previewText && filesLoading ? (
                    <div className="flex flex-col gap-2.5 pt-1.5">
                      <Skeleton className="h-3 w-3/5" />
                      <Skeleton className="h-3 w-2/5" />
                    </div>
                  ) : !previewText && otherFiles.length > 0 ? (
                    <div>
                      {otherFiles.map((file) => (
                        <p
                          key={file.id}
                          className="flex items-center gap-2 font-heading text-[15px] leading-[22px]"
                        >
                          <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{file.filename}</span>
                        </p>
                      ))}
                    </div>
                  ) : !previewText ? (
                    <p className="text-xs leading-[22px] text-muted-foreground">Empty space</p>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <div className="relative flex gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!canCopy || isCopyingImage}
              className={ACTION_CLASS}
            >
              {isCopyingImage ? (
                <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
              ) : (
                <Copy className="size-3.5 text-muted-foreground" />
              )}
              Copy
            </button>
            {space && (
              <button
                type="button"
                onClick={handlePaste}
                disabled={isPasting}
                aria-disabled={!canModify}
                className={`${ACTION_CLASS} ${canModify ? "" : "opacity-50"}`}
              >
                {isPasting ? (
                  <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                ) : canModify ? (
                  <ClipboardPaste className="size-3.5 text-muted-foreground" />
                ) : (
                  <Lock className="size-3.5 text-muted-foreground" />
                )}
                Paste
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
