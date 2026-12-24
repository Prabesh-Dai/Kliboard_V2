"use client";

import { useState, useCallback, useEffect, useEffectEvent, useRef, lazy, Suspense } from "react";
import { toast } from "sonner";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { format, isToday, isTomorrow } from "date-fns";

function formatCountdown(expiresAt: string): string {
  const remaining = new Date(expiresAt).getTime() - Date.now();
  if (remaining <= 0) return "expired";
  const totalSeconds = Math.floor(remaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${String(hours).padStart(2, "0")}h`;
  if (hours > 0) return `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
  return `${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
}

function useCountdown(expiresAt?: string) {
  const [text, setText] = useState(() =>
    expiresAt ? formatCountdown(expiresAt) : ""
  );
  useEffect(() => {
    if (!expiresAt) return;
    setText(formatCountdown(expiresAt));
    const id = setInterval(() => setText(formatCountdown(expiresAt)), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return text;
}
import { useRouter } from "next/navigation";
import NextLink from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  useSpace,
  useCreateSpace,
  useUpdateSpace,
  useToggleLock,
  useDeleteSpace,
  useUnlockSpace,
  useSetSpaceVisibility,
  filesQueryKey,
  isAccessLost,
  type SpaceError,
} from "@/hooks/use-space";
import { filesQueryOptions, useSpaceFileList } from "@/hooks/use-file-list";
import { withThumbnails } from "@/lib/thumbnails";
import { getClaimForSpace, removeAnonClaim } from "@/lib/anon-claims";
import { useBatchFileUpload, uploadFilesToStorage } from "@/hooks/use-file-upload";
import { friendlyUploadError } from "@/lib/upload-errors";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/auth-provider";
import { FileUpload } from "@/components/space/file-upload";
import { FileList } from "@/components/space/file-list";
import type { PendingFile } from "@/components/space/file-list";
import { AudioRecorder } from "@/components/space/audio-recorder";
const MarkdownRenderer = lazy(() => import("@/components/space/markdown-renderer").then((m) => ({ default: m.MarkdownRenderer })));
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DeletionCountdown } from "@/components/space/deletion-countdown";
import { DetectedLinks } from "@/components/space/detected-links";
import { SpaceAccessMenu } from "@/components/space/space-access-menu";
import { SetPasswordDialog } from "@/components/space/set-password-dialog";
import { SpacePasswordDialog } from "@/components/space/space-password-dialog";
import { ClipboardBar } from "@/components/space/clipboard-bar";
import { ChangeWash } from "@/components/space/change-wash";
import { useCopied } from "@/hooks/use-copied";
import { useSettle } from "@/hooks/use-settle";
import { getChangedLines, type WashLine } from "@/lib/changed-lines";
import {
  readClipboardText,
  copyImageToClipboard,
  CLIPBOARD_READ_MESSAGES,
  IMAGE_COPY_MESSAGES,
} from "@/lib/clipboard";
import { useLastSpaceStore } from "@/stores/last-space-store";
import { MAX_FILES_PER_SPACE, MAX_CONTENT_LENGTH, IMAGE_MIME_TYPES } from "@/lib/constants";
import {
  fadeUp,
  fadeIn,
  screenFade,
  switchVariants,
  baseTransition,
  EASE_OUT,
  DURATION,
} from "@/lib/animations";
import {
  NotepadText,
  LayoutGrid,
  List,
  EllipsisVertical,
  Lock,
  Info,
  NotebookPen,
  Download,
  Link,
  Check,
  X,
  Loader2,
  KeyRound,
  Copy,
  ClipboardPaste,
} from "lucide-react";

const HEADER_ACTION_CLASS =
  "flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground transition-all hover:bg-surface-container-high hover:text-foreground active:scale-95 active:bg-primary/25 active:duration-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted-foreground";

const MD_PATTERNS = [
  /^#{1,6}\s/m,
  /\*\*.+?\*\*/,
  /\[.+?\]\(.+?\)/,
  /^[-*+]\s/m,
  /^\d+\.\s/m,
  /^```/m,
  /^>\s/m,
  /^---$/m,
  /!\[.*?\]\(.*?\)/,
  /\|.+\|.+\|/,
];

function hasMarkdown(text: string): boolean {
  return MD_PATTERNS.some((p) => p.test(text));
}

function describeFileFailures(failedErrors: Map<string, string>): string {
  const reasons = Array.from(new Set(failedErrors.values()));
  if (reasons.length === 1) return reasons[0];
  return "See the file list for details";
}

interface SpacePageContentProps {
  name: string;
  isAdmin?: boolean;
}

export function SpacePageContent({ name, isAdmin: isAdminMode }: SpacePageContentProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const isAnon = !authLoading && !user;
  const spaceQuery = useSpace(name);
  const { isLoading, error, refetch } = spaceQuery;
  const spaceError = error as SpaceError | null;
  const isStaleError = spaceQuery.dataUpdatedAt < spaceQuery.errorUpdatedAt;
  const is404 = Boolean(spaceError?.status === 404 && isStaleError);
  const requiresPassword = Boolean(spaceError?.requiresPassword && isStaleError);
  const isNewSpace = is404;
  const space = is404 || requiresPassword ? undefined : spaceQuery.data;

  const [content, setContent] = useState("");
  const [duration, setDuration] = useState(5);
  const [prevSpaceId, setPrevSpaceId] = useState<string | null>(null);
  const [syncedContent, setSyncedContent] = useState("");
  const [syncedDuration, setSyncedDuration] = useState(5);
  const [renewRequested, setRenewRequested] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [storageProgress, setStorageProgress] = useState<{ completed: number; total: number }>({ completed: 0, total: 0 });
  const [fileViewMode, setFileViewMode] = useState<"grid" | "list">("grid");
  const [statusText, setStatusText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const statusTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const [nameClipped, setNameClipped] = useState(false);
  const [nameExpanded, setNameExpanded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const shareTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [confirmEmptyDelete, setConfirmEmptyDelete] = useState(false);
  const [markdownChunkReady, setMarkdownChunkReady] = useState(false);
  const [pendingPrivate, setPendingPrivate] = useState(false);
  const [pendingPassword, setPendingPassword] = useState<string | null>(null);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [passwordDialogMode, setPasswordDialogMode] = useState<"set" | "rotate">("set");
  const [unlockError, setUnlockError] = useState<string>();
  const [remoteSeen, setRemoteSeen] = useState<string | null>(null);
  const [incomingContent, setIncomingContent] = useState<string | null>(null);
  const [wash, setWash] = useState<{ id: number; lines: WashLine[] } | null>(null);
  const [refreshNotice, setRefreshNotice] = useState<{
    id: number;
    kind: "updated" | "current" | "failed";
  } | null>(null);
  const [wasRefetching, setWasRefetching] = useState(false);
  const [isPasting, setIsPasting] = useState(false);
  const [isCopyingImage, setIsCopyingImage] = useState(false);
  const [copied, showCopied] = useCopied();
  const [saveButtonElement, setSaveButtonElement] = useState<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();
  const setLastSpace = useLastSpaceStore((state) => state.setLastSpace);

  useEffect(() => {
    let cancelled = false;
    import("@/components/space/markdown-renderer")
      .then(() => {
        if (!cancelled) setMarkdownChunkReady(true);
      })
      .catch((err) => {
        console.error("Failed to preload markdown renderer", err);
        if (!cancelled) setMarkdownChunkReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    const measure = () => setNameClipped(el.scrollWidth > el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [name, isLoading]);
  const countdown = useCountdown(space?.expires_at);

  function showStatus(text: string) {
    setStatusText(text);
    clearTimeout(statusTimeout.current);
    statusTimeout.current = setTimeout(() => setStatusText(""), 2000);
  }

  const queryClient = useQueryClient();
  const createSpace = useCreateSpace();
  const updateSpace = useUpdateSpace(name);
  const toggleLock = useToggleLock(name);
  const deleteSpace = useDeleteSpace();
  const unlockSpace = useUnlockSpace(name);
  const setVisibility = useSetSpaceVisibility(name);
  const batchUpload = useBatchFileUpload();
  const { data: remoteFiles } = useSpaceFileList(name, {
    enabled: !is404 && !requiresPassword,
  });
  const firstImageUrl =
    remoteFiles?.find(
      (file) => IMAGE_MIME_TYPES.includes(file.mime_type) && file.signed_url
    )?.signed_url ?? null;
  const canCopy = Boolean(content) || Boolean(firstImageUrl);

  if (space && prevSpaceId !== space.id) {
    setPrevSpaceId(space.id);
    setContent(space.content);
    setDuration(space.duration);
    setRenewRequested(false);
    setSyncedContent(space.content);
    setSyncedDuration(space.duration);
    setPendingPrivate(space.is_private);
    setPendingPassword(null);
    setRemoteSeen(space.content);
    setIncomingContent(null);
    setWash(null);
  }

  if (is404 && prevSpaceId !== null) {
    setPrevSpaceId(null);
    setContent("");
    setDuration(5);
    setRenewRequested(false);
    setSyncedContent("");
    setSyncedDuration(5);
    setPendingPrivate(false);
    setPendingPassword(null);
    setRemoteSeen(null);
    setIncomingContent(null);
    setWash(null);
  }

  const isRefetching = spaceQuery.isRefetching;
  const isCurrentSpace = Boolean(space && prevSpaceId === space.id);
  let remoteChangedNow = false;

  if (space && isCurrentSpace && remoteSeen !== null && space.content !== remoteSeen) {
    remoteChangedNow = true;
    setRemoteSeen(space.content);
    if (space.content === content) {
      setSyncedContent(space.content);
      setIncomingContent(null);
    } else if (content === syncedContent) {
      const lines = getChangedLines(content, space.content);
      setWash((prev) => ({ id: (prev?.id ?? 0) + 1, lines }));
      setContent(space.content);
      setSyncedContent(space.content);
      setIncomingContent(null);
      setRefreshNotice((prev) => ({ id: (prev?.id ?? 0) + 1, kind: "updated" }));
    } else {
      setIncomingContent(space.content);
    }
  }

  if (
    space &&
    isCurrentSpace &&
    space.duration !== syncedDuration &&
    duration === syncedDuration
  ) {
    setDuration(space.duration);
    setSyncedDuration(space.duration);
  }

  if (isRefetching !== wasRefetching) {
    setWasRefetching(isRefetching);
    if (!isRefetching && space && !remoteChangedNow) {
      const kind = spaceQuery.isRefetchError ? "failed" : "current";
      setRefreshNotice((prev) => ({ id: (prev?.id ?? 0) + 1, kind }));
    }
  }

  useEffect(() => {
    if (!refreshNotice) return;
    const id = setTimeout(
      () => setRefreshNotice(null),
      refreshNotice.kind === "updated" ? 6000 : 2000
    );
    return () => clearTimeout(id);
  }, [refreshNotice]);

  useEffect(() => {
    if (!wash) return;
    const id = setTimeout(() => setWash(null), 2000);
    return () => clearTimeout(id);
  }, [wash]);

  const savedSpaceName = space?.name;
  useEffect(() => {
    if (savedSpaceName) setLastSpace(savedSpaceName);
  }, [savedSpaceName, setLastSpace]);

  useEffect(() => {
    if (is404) {
      queryClient.removeQueries({ queryKey: filesQueryKey(name) });
    }
  }, [is404, name, queryClient]);

  const isOwner = Boolean(user && space?.owner_id === user.id);
  const isLocked = space?.is_locked ?? true;
  const canModify = isNewSpace || isOwner || (Boolean(user) && !isLocked) || Boolean(isAdminMode);

  const [pendingClaimToken, setPendingClaimToken] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);

  useEffect(() => {
    const claim = getClaimForSpace(name);
    setPendingClaimToken(claim?.token ?? null);
  }, [name, space?.owner_id, user?.id]);

  const canClaim = Boolean(
    pendingClaimToken && user && space && !space.owner_id && !isOwner
  );
  const showClaimLoginCTA = Boolean(pendingClaimToken && !user && space && !space.owner_id);

  async function handleClaim() {
    if (!pendingClaimToken || isClaiming) return;
    setIsClaiming(true);
    try {
      const res = await fetch(`/api/spaces/${name}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: pendingClaimToken }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: res.statusText }));
        if (res.status === 404 || res.status === 409 || res.status === 403) {
          removeAnonClaim(name);
          setPendingClaimToken(null);
        }
        toast.error(data.error ?? "Failed to claim space");
        return;
      }
      removeAnonClaim(name);
      setPendingClaimToken(null);
      toast.success("Space claimed");
      await queryClient.invalidateQueries({ queryKey: ["space", name] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-spaces"] });
      queryClient.invalidateQueries({ queryKey: ["recent-spaces"] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to claim space";
      toast.error(msg);
    } finally {
      setIsClaiming(false);
    }
  }

  const canToggleLock = isOwner || Boolean(isAdminMode);
  const canDeleteSpace = isOwner || Boolean(isAdminMode) || Boolean(space?.is_admin);

  const isPrivate = isNewSpace ? pendingPrivate : Boolean(space?.is_private);
  const canSetVisibility = Boolean(user) && (isNewSpace || isOwner);

  function handleVisibilityChange(next: boolean) {
    if (next) {
      setPasswordDialogMode(isPrivate ? "rotate" : "set");
      setPasswordDialogOpen(true);
      return;
    }

    if (isNewSpace) {
      setPendingPrivate(false);
      setPendingPassword(null);
      return;
    }

    if (space?.is_private) handleMakePublic();
  }

  async function handleMakePublic() {
    try {
      await setVisibility.mutateAsync({ is_private: false });
      toast.success("Space is now public");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update visibility";
      toast.error(msg);
    }
  }

  async function handleSetPassword(password: string) {
    if (isNewSpace) {
      setPendingPrivate(true);
      setPendingPassword(password);
      setPasswordDialogOpen(false);
      toast.success("Private once you save");
      return;
    }

    try {
      await setVisibility.mutateAsync({ is_private: true, password });
      setPasswordDialogOpen(false);
      toast.success(
        passwordDialogMode === "rotate" ? "Password changed" : "Space is now private"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to set password";
      toast.error(msg);
    }
  }

  async function handleUnlock(password: string) {
    setUnlockError(undefined);
    try {
      await unlockSpace.mutateAsync(password);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Incorrect password");
    }
  }

  function handleDurationChange(next: number) {
    setDuration(next);
    setRenewRequested(Boolean(space && next === space.duration && next !== 0));
  }

  const hasPendingFiles = Boolean(pendingFiles.length);
  const hasContent = Boolean(content.trim());
  const existingFileCount = remoteFiles?.length ?? space?.file_count ?? 0;
  const canSave = hasContent || hasPendingFiles || existingFileCount > 0;
  const hasUnsavedDuration = Boolean(
    space && (duration !== space.duration || renewRequested)
  );
  const isGuestSpace = Boolean(space && !space.owner_id && !space.is_admin && !isAdminMode);
  const hasChanges = isNewSpace
    ? canSave
    : Boolean(
      space &&
      (content !== space.content ||
        hasUnsavedDuration ||
        pendingFiles.length > 0)
    );
  const isSaving =
    isSubmitting || createSpace.isPending || updateSpace.isPending || batchUpload.isPending;
  const activeUploadProgress =
    batchUpload.isPending && batchUpload.progress.total > 0
      ? batchUpload.progress
      : storageProgress.total > 0
        ? storageProgress
        : { completed: 0, total: 0 };

  const hasRemoteChanges = Boolean(
    space &&
    prevSpaceId === space.id &&
    (space.content !== syncedContent || space.duration !== syncedDuration)
  );

  const handleFilesSelected = useCallback((newFiles: File[]) => {
    const mapped: PendingFile[] = newFiles.map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl:
        file.type.startsWith("image/") || file.type.startsWith("audio/")
          ? URL.createObjectURL(file)
          : "",
    }));
    setPendingFiles((prev) => [...prev, ...mapped]);
  }, []);

  function handleRemovePending(id: string) {
    setPendingFiles((prev) => {
      const removed = prev.find((p) => p.id === id);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }


  const [isSyncing, setIsSyncing] = useState(false);
  async function handleSync() {
    setIsSyncing(true);
    try {
      const { data: fresh } = await refetch();
      if (fresh) {
        if (fresh.content !== content) {
          const lines = getChangedLines(content, fresh.content);
          setWash((prev) => ({ id: (prev?.id ?? 0) + 1, lines }));
        }
        setContent(fresh.content);
        setDuration(fresh.duration);
        setRenewRequested(false);
        setSyncedContent(fresh.content);
        setSyncedDuration(fresh.duration);
        setRemoteSeen(fresh.content);
        setIncomingContent(null);
      }
      showStatus("Synced");
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleCopy() {
    if (!content && firstImageUrl) {
      setIsCopyingImage(true);
      const result = await copyImageToClipboard(firstImageUrl);
      setIsCopyingImage(false);
      if (result.ok) showCopied();
      else toast.error(IMAGE_COPY_MESSAGES[result.reason]);
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      showCopied();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Copy failed";
      toast.error(msg);
    }
  }

  async function handlePaste() {
    const result = await readClipboardText();
    if (!result.ok) {
      const message = CLIPBOARD_READ_MESSAGES[result.reason];
      if (result.reason === "empty") toast.warning(message);
      else toast.error(message);
      return;
    }
    await applyPastedText(result.text);
  }

  async function applyPastedText(text: string) {
    if (!canModify || isPasting || isSaving) return;
    if (text.length > MAX_CONTENT_LENGTH) {
      toast.error(
        `That's too long to paste (max ${MAX_CONTENT_LENGTH.toLocaleString()} characters)`
      );
      return;
    }
    if (space && text === content && text === syncedContent) {
      showStatus("Already saved");
      return;
    }

    const pastedLines = getChangedLines(content, text);
    setContent(text);
    setWash((prev) => ({ id: (prev?.id ?? 0) + 1, lines: pastedLines }));

    if (!space) {
      showStatus("Pasted");
      return;
    }

    const previousLocal = content;
    const previousSaved = syncedContent;
    setIncomingContent(null);
    setIsPasting(true);
    try {
      await updateSpace.mutateAsync({ content: text });
      setSyncedContent(text);
      toast.success("Pasted and saved", {
        action: {
          label: "Undo",
          onClick: () => undoPaste(text, previousLocal, previousSaved),
        },
      });
    } catch (err) {
      setContent(previousLocal);
      setWash(null);
      const msg = err instanceof Error ? err.message : "Couldn't save the pasted text";
      toast.error(msg);
    } finally {
      setIsPasting(false);
    }
  }

  async function undoPaste(pastedText: string, previousLocal: string, previousSaved: string) {
    const restoredLines = getChangedLines(pastedText, previousLocal);
    setContent(previousLocal);
    setWash((prev) => ({ id: (prev?.id ?? 0) + 1, lines: restoredLines }));
    setSyncedContent(previousSaved);
    setRemoteSeen(previousSaved);
    setIsPasting(true);
    try {
      await updateSpace.mutateAsync({ content: previousSaved });
      toast.success("Paste undone");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Couldn't undo the paste";
      toast.error(msg);
    } finally {
      setIsPasting(false);
    }
  }

  function handleLoadIncoming() {
    if (incomingContent === null) return;
    const lines = getChangedLines(content, incomingContent);
    setWash((prev) => ({ id: (prev?.id ?? 0) + 1, lines }));
    setContent(incomingContent);
    setSyncedContent(incomingContent);
    setIncomingContent(null);
    setRefreshNotice((prev) => ({ id: (prev?.id ?? 0) + 1, kind: "updated" }));
  }

  function handleKeepMine() {
    if (incomingContent === null) return;
    setSyncedContent(incomingContent);
    setIncomingContent(null);
  }

  const pasteFromShortcut = useEffectEvent((text: string) => {
    void applyPastedText(text);
  });

  useEffect(() => {
    if (!canModify) return;
    function handleWindowPaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog']")) return;
      if (event.clipboardData?.files.length) return;
      const text = event.clipboardData?.getData("text/plain");
      if (!text) return;
      event.preventDefault();
      pasteFromShortcut(text);
    }
    window.addEventListener("paste", handleWindowPaste);
    return () => window.removeEventListener("paste", handleWindowPaste);
  }, [canModify]);

  function handleDownloadMd() {
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${space?.name ?? name}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadPdf() {
    const el = document.getElementById("md-preview-print");
    if (!el) {
      toast.error("Open preview first to download as PDF");
      return;
    }
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Popup blocked. Allow popups to download the PDF");
      return;
    }
    const title = space?.name ?? decodeURIComponent(name);
    printWindow.document.write(`<!DOCTYPE html><html><head><title>${title}</title><style>body{font-family:system-ui,sans-serif;max-width:800px;margin:2rem auto;padding:0 1rem;color:#1c1c1c;line-height:1.6}h1,h2,h3,h4,h5,h6{margin-top:1.5em;margin-bottom:0.5em}pre{background:#f5f5f4;padding:1rem;border-radius:4px;overflow-x:auto}code{background:#f5f5f4;padding:0.15em 0.4em;border-radius:3px;font-size:0.9em}pre code{background:none;padding:0}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1rem;color:#666}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:0.5rem;text-align:left}img{max-width:100%}@media print{body{margin:0;padding:0}}</style></head><body>${el.innerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.addEventListener("load", () => {
      printWindow.print();
      printWindow.close();
    });
  }

  const contentIsMarkdown = hasMarkdown(content);
  const willRenderMarkdown = !canModify && !isNewSpace && contentIsMarkdown;
  const showSkeleton = isLoading || authLoading || (willRenderMarkdown && !markdownChunkReady);
  const pageRef = useRef<HTMLDivElement>(null);
  useSettle(pageRef, showSkeleton);
  const [startedLoading] = useState(showSkeleton);
  const contentEntry = startedLoading ? "" : "animate-enter";
  const hasMenuItems = Boolean(space) || (Boolean(content) && contentIsMarkdown);

  const refreshLabel = isRefetching
    ? "Syncing…"
    : refreshNotice?.kind === "updated"
      ? "Updated just now"
      : refreshNotice?.kind === "current"
        ? "Up to date"
        : refreshNotice?.kind === "failed"
          ? "Couldn't refresh"
          : "";
  const headerStatus = statusText || refreshLabel;
  const showSyncSpinner = !statusText && isRefetching;

  function handleSaveClick() {
    if (!canSave || !hasChanges) return;
    executeSave();
  }

  async function handleToggleLock() {
    try {
      await toggleLock.mutateAsync();
      toast.success(space?.is_locked ? "Space unlocked" : "Space locked");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to toggle lock";
      toast.error(msg);
    }
  }

  async function executeSave() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const offlineMsg = "You're offline. Check your connection";
      if (pendingFiles.length > 0) {
        const offlineErrors = new Map<string, string>();
        for (const p of pendingFiles) offlineErrors.set(p.id, offlineMsg);
        setPendingFiles((prev) =>
          prev.map((p) => ({ ...p, error: offlineMsg, exiting: false }))
        );
        toast.warning("Can't save while you're offline");
      } else {
        toast.error(offlineMsg);
      }
      return;
    }

    setIsSubmitting(true);
    const failedFileErrors = new Map<string, string>();
    let attemptedFileCount = 0;
    let warnedOfflineMidSave = false;
    const handleOffline = () => {
      if (warnedOfflineMidSave) return;
      warnedOfflineMidSave = true;
      toast.warning("Connection lost. Waiting to reconnect");
    };
    window.addEventListener("offline", handleOffline);
    try {
      let savedSpace = space;

      if (isNewSpace) {
        let filesMeta: { filename: string; storage_path: string; mime_type: string; size_bytes: number }[] | undefined;
        let uploadedPaths: string[] = [];

        if (pendingFiles.length > 0) {
          attemptedFileCount = pendingFiles.length;
          setPendingFiles((prev) => prev.map((p) => ({ ...p, error: undefined })));
          setStorageProgress({ completed: 0, total: pendingFiles.length });
          const storageResults = await uploadFilesToStorage(
            pendingFiles.map((p) => ({ id: p.id, file: p.file })),
            name,
            (completed, total) => setStorageProgress({ completed, total })
          );
          for (const r of storageResults) {
            if (!r.success && r.error) failedFileErrors.set(r.id, r.error);
          }
          const succeeded = storageResults.filter((r) => r.success);
          uploadedPaths = succeeded.map((r) => r.storage_path);
          filesMeta = succeeded.map(({ filename, storage_path, mime_type, size_bytes }) => ({
            filename,
            storage_path,
            mime_type,
            size_bytes,
          }));
        }

        let created;
        try {
          created = await createSpace.mutateAsync({
            name,
            content,
            duration,
            files: filesMeta,
            is_private: pendingPrivate,
            password: pendingPassword ?? undefined,
          });
        } catch (err) {
          if (uploadedPaths.length) {
            const supabase = createClient();
            const { error: removeError } = await supabase.storage
              .from("space-files")
              .remove(withThumbnails(uploadedPaths));
            if (removeError) {
              console.error("Failed to roll back uploads", removeError);
            }
          }
          throw err;
        }
        savedSpace = created;
        queryClient.setQueryData(["space", name], created);

        if (pendingFiles.length > 0) {
          await queryClient.prefetchQuery({
            ...filesQueryOptions(queryClient, created.name),
            staleTime: 0,
          });
          await reconcilePendingFiles(failedFileErrors);
        }
      } else {
        const updates: {
          content?: string;
          duration?: number;
        } = {};
        if (content !== space!.content) updates.content = content;
        if (hasUnsavedDuration) updates.duration = duration;
        if (Object.keys(updates).length > 0) {
          savedSpace = await updateSpace.mutateAsync(updates);
        }

        if (pendingFiles.length > 0 && savedSpace) {
          attemptedFileCount = pendingFiles.length;
          setPendingFiles((prev) => prev.map((p) => ({ ...p, error: undefined })));
          const results = await batchUpload.mutateAsync({
            items: pendingFiles.map((p) => ({ id: p.id, file: p.file })),
            spaceName: savedSpace.name,
            spaceId: savedSpace.id,
          });

          for (const r of results) {
            if (!r.success && r.error) failedFileErrors.set(r.id, r.error);
          }

          await queryClient.invalidateQueries({ queryKey: filesQueryKey(savedSpace.name) });
          await reconcilePendingFiles(failedFileErrors);
          batchUpload.resetProgress();
        }
      }

      setSyncedContent(content);
      setSyncedDuration(duration);
      setRenewRequested(false);

      let dateInfo: string;
      if (!savedSpace || savedSpace.duration === 0) {
        dateInfo = "forever";
      } else {
        const expiresAt = new Date(savedSpace.expires_at);
        const time = format(expiresAt, "HH:mm");
        if (isToday(expiresAt)) {
          dateInfo = `until today at ${time}`;
        } else if (isTomorrow(expiresAt)) {
          dateInfo = `until tomorrow at ${time}`;
        } else {
          dateInfo = `until ${format(expiresAt, "d MMMM")} at ${time}`;
        }
      }

      const failedCount = failedFileErrors.size;
      if (failedCount === 0) {
        toast.success(`Space saved ${dateInfo}`);
      } else if (failedCount === attemptedFileCount) {
        toast.warning(
          `Space saved, but no files were uploaded. ${describeFileFailures(failedFileErrors)}`
        );
      } else {
        toast.warning(
          `Space saved, but ${failedCount} of ${attemptedFileCount} file${attemptedFileCount !== 1 ? "s" : ""} couldn't upload. ${describeFileFailures(failedFileErrors)}`
        );
      }
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 409) {
        await refetch();
        if (!isNewSpace && err instanceof Error) toast.error(err.message);
        return;
      }
      if (isAccessLost(err)) {
        toast.error("Enter the password again to keep editing");
        return;
      }
      const friendly = friendlyUploadError(err);
      if (attemptedFileCount > 0) {
        const allErrors = new Map<string, string>();
        for (const p of pendingFiles) {
          allErrors.set(p.id, failedFileErrors.get(p.id) ?? friendly);
        }
        setPendingFiles((prev) =>
          prev.map((p) => ({
            ...p,
            error: allErrors.get(p.id) ?? p.error,
            exiting: false,
          }))
        );
        toast.error(`Save failed. ${friendly}`);
      } else {
        toast.error(status === 403 && err instanceof Error ? err.message : friendly);
      }
    } finally {
      window.removeEventListener("offline", handleOffline);
      setIsSubmitting(false);
      setStorageProgress({ completed: 0, total: 0 });
      batchUpload.resetProgress();
    }
  }

  async function reconcilePendingFiles(failedErrors: Map<string, string>) {
    setPendingFiles((prev) =>
      prev.map((p) =>
        failedErrors.has(p.id)
          ? { ...p, error: failedErrors.get(p.id), exiting: false }
          : { ...p, exiting: true }
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    setPendingFiles((prev) => {
      const kept: PendingFile[] = [];
      for (const p of prev) {
        if (failedErrors.has(p.id)) {
          kept.push(p);
        } else if (p.previewUrl) {
          URL.revokeObjectURL(p.previewUrl);
        }
      }
      return kept;
    });
  }

  const totalFileCount = existingFileCount + pendingFiles.length;
  const fileSlotsFull = totalFileCount >= MAX_FILES_PER_SPACE;

  const willEmptyOnFileDelete = Boolean(
    space &&
    canDeleteSpace &&
    canModify &&
    !isNewSpace &&
    existingFileCount === 1 &&
    pendingFiles.length === 0 &&
    !hasContent &&
    !space.content.trim()
  );

  const wouldDeleteOnSave = Boolean(
    space &&
    canDeleteSpace &&
    canModify &&
    !isNewSpace &&
    !hasContent &&
    !hasPendingFiles &&
    existingFileCount === 0
  );

  async function handleDeleteEmptySpace() {
    if (!space) return;
    try {
      await deleteSpace.mutateAsync(space.name);
      queryClient.removeQueries({ queryKey: ["space", name] });
      queryClient.removeQueries({ queryKey: filesQueryKey(space.name) });
      toast.success("Space deleted");
      setConfirmEmptyDelete(false);
      router.push("/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete space";
      toast.error(msg);
    }
  }

  return (
    <div ref={pageRef} className="relative mx-auto max-w-6xl px-6 py-8">
      <AnimatePresence mode="popLayout" initial={false}>
        {showSkeleton ? (
          <motion.div
            key="skeleton"
            variants={screenFade}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div className="animate-enter animate-enter-1 mb-10 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
              <div className="col-span-2 mt-2 flex min-h-8 items-center sm:col-span-1">
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="col-start-1 row-start-2 h-9 w-40" />
              <Skeleton className="col-start-2 row-start-2 h-9 w-36 self-center rounded-lg sm:row-span-2 sm:row-start-1 sm:h-15 sm:w-56 sm:self-end" />
            </div>
            <div className="mb-10 grid gap-5 md:grid-cols-[1fr_320px]">
              <div data-settle-from="note" className="animate-enter animate-enter-2 flex flex-col gap-2 rounded-lg bg-surface-container p-4 pt-2 ring-1 ring-panel-edge md:p-6">
                <div className="mb-1.5 flex h-7 items-center gap-2">
                  <Skeleton className="size-3.5 rounded bg-surface-container-high" />
                  <Skeleton className="h-4 w-20 bg-surface-container-high" />
                </div>
                <div className="min-h-32 space-y-2.5 md:min-h-48">
                  <Skeleton className="h-3 w-full bg-surface-container-high" />
                  <Skeleton className="h-3 w-4/5 bg-surface-container-high" />
                  <Skeleton className="h-3 w-3/5 bg-surface-container-high" />
                </div>
                <Skeleton className="h-10 w-28 self-end rounded-sm bg-surface-container-high sm:w-40" />
              </div>
              <div data-settle-from="side" className="animate-enter animate-enter-2 flex flex-col gap-3">
                <Skeleton className="min-h-14 flex-1 rounded-lg" />
                <Skeleton className="h-10.5 rounded-md" />
              </div>
            </div>
            <div data-settle-from="files" className="animate-enter animate-enter-3">
              <div className="mb-5 flex h-8 items-center justify-between">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-8 w-15 rounded-md" />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex flex-col overflow-hidden rounded-lg max-sm:last:hidden">
                    <Skeleton className="aspect-4/3" />
                    <div className="space-y-1.5 p-3">
                      <Skeleton className="h-3 w-3/4" />
                      <Skeleton className="h-2 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : requiresPassword ? (
          <motion.div
            key="gated"
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={baseTransition}
            className="flex flex-col items-center gap-3 py-24 text-center"
          >
            <KeyRound className="size-6 text-muted-foreground" />
            <div>
              <p className="font-heading text-lg font-medium">
                {decodeURIComponent(name)}
              </p>
              <p className="text-sm text-muted-foreground">
                This space is private
              </p>
            </div>
          </motion.div>
        ) : error && !isNewSpace && !space ? (
          <motion.div
            key="error"
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={baseTransition}
            className="py-16 text-center"
          >
            <p className="text-sm text-muted-foreground">Something went wrong</p>
          </motion.div>
        ) : (
          <motion.div
            key="content"
            variants={screenFade}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div>
              <div className={`mb-10 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 animate-enter-1 ${contentEntry}`}>
                <div className="col-span-2 mt-2 flex min-h-8 items-center gap-2 sm:col-span-1">
                  <SpaceAccessMenu
                    isPrivate={isPrivate}
                    isLocked={isLocked}
                    spaceExists={Boolean(space)}
                    showLockState={Boolean(user && space)}
                    canSetVisibility={canSetVisibility}
                    canToggleLock={canToggleLock && Boolean(space)}
                    visibilityPending={setVisibility.isPending}
                    lockPending={toggleLock.isPending}
                    onVisibilityChange={handleVisibilityChange}
                    onToggleLock={handleToggleLock}
                    onRotatePassword={() => {
                      setPasswordDialogMode("rotate");
                      setPasswordDialogOpen(true);
                    }}
                  />
                </div>
                <div className="relative col-start-1 row-start-2 min-w-0 self-center sm:self-start">
                  <h1
                    ref={nameRef}
                    onClick={() => nameClipped && setNameExpanded((v) => !v)}
                    className={`truncate font-heading text-3xl font-medium tracking-tight ${nameClipped ? "cursor-pointer" : ""}`}
                  >
                    {decodeURIComponent(name)}
                  </h1>
                  {nameClipped && nameExpanded && (
                    <motion.p
                      variants={fadeUp}
                      initial="hidden"
                      animate="visible"
                      transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                      className="absolute left-0 z-10 mt-1 w-full break-all rounded-md bg-surface-container-high px-3 py-2 text-sm text-foreground shadow-md"
                    >
                      {decodeURIComponent(name)}
                    </motion.p>
                  )}
                </div>
                <div className="col-start-2 row-start-2 flex shrink-0 items-stretch self-center overflow-hidden rounded-lg bg-surface-container ring-1 ring-panel-edge sm:row-span-2 sm:row-start-1 sm:self-end">
                  <DeletionCountdown
                    countdown={countdown}
                    isSaved={Boolean(space)}
                    duration={duration}
                    onDurationChange={canModify ? handleDurationChange : undefined}
                    isAdmin={isAdminMode}
                    isAnon={isAnon}
                    isGuestSpace={isGuestSpace}
                    hasUnsavedDuration={hasUnsavedDuration}
                  />
                </div>
              </div>

              <div className="mb-10 grid gap-5 md:grid-cols-[1fr_320px]">
                <div
                  data-settle="note"
                  className={`relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-lg bg-surface-container ring-1 ring-panel-edge p-4 pt-2 transition-shadow focus-within:ring-primary/30 md:p-6 animate-enter-2 ${contentEntry}`}
                  onClick={(e) => {
                    if (canModify && !(e.target as HTMLElement).closest("button")) {
                      textareaRef.current?.focus();
                    }
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <NotebookPen className="size-3.5 text-muted-foreground" />
                      <p className="font-heading text-sm font-medium"><span className="hidden sm:inline">Add </span>Note</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <AnimatePresence mode="wait" initial={false}>
                        {headerStatus && !menuOpen && (
                          <motion.span
                            key={headerStatus}
                            variants={fadeUp}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                            className="flex items-center gap-1 whitespace-nowrap text-[10px] uppercase tracking-wider text-muted-foreground"
                          >
                            {showSyncSpinner && <Loader2 className="size-2.5 animate-spin" />}
                            {headerStatus}
                          </motion.span>
                        )}
                      </AnimatePresence>
                      {content && contentIsMarkdown && !menuOpen && (
                        <button
                          onClick={() => setPreviewOpen(true)}
                          className="cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-surface-container-high hover:text-foreground"
                        >
                          Preview
                        </button>
                      )}
                      {!menuOpen && (
                        <div className="hidden items-center gap-1 md:flex">
                          <button
                            type="button"
                            onClick={handleCopy}
                            disabled={!canCopy || isCopyingImage}
                            className={`${HEADER_ACTION_CLASS} w-20 justify-center`}
                          >
                            {isCopyingImage ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : copied ? (
                              <Check className="size-3 text-primary" />
                            ) : (
                              <Copy className="size-3" />
                            )}
                            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
                          </button>
                          {canModify && (
                            <button
                              type="button"
                              onClick={handlePaste}
                              disabled={isPasting}
                              className={HEADER_ACTION_CLASS}
                            >
                              {isPasting ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <ClipboardPaste className="size-3" />
                              )}
                              Paste
                            </button>
                          )}
                        </div>
                      )}
                      {space && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(window.location.href);
                            toast.success("Link copied to clipboard");
                            setShareCopied(true);
                            clearTimeout(shareTimeout.current);
                            shareTimeout.current = setTimeout(() => setShareCopied(false), 2000);
                          }}
                          className={`relative flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-surface-container-high hover:text-foreground ${menuOpen ? "pointer-events-none hidden" : ""}`}
                        >
                          <Link className={`size-3.5 transition-all duration-200 ${shareCopied ? "scale-0 opacity-0" : "scale-100 opacity-100"}`} />
                          <Check className={`absolute size-3.5 text-primary transition-all duration-200 ${shareCopied ? "scale-100 opacity-100" : "scale-0 opacity-0"}`} />
                        </button>
                      )}
                      <div className="flex items-center">
                        {hasMenuItems && (
                          <div className={`flex items-center gap-3 overflow-hidden transition-all duration-200 ease-out ${menuOpen ? "max-w-48 mr-1 opacity-100" : "pointer-events-none max-w-0 opacity-0"}`}>
                            {content && contentIsMarkdown && (
                              <button
                                type="button"
                                onClick={() => { setPreviewOpen(true); setMenuOpen(false); }}
                                className="mr-1 cursor-pointer whitespace-nowrap text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
                              >
                                Preview
                              </button>
                            )}
                            {space && (
                              <button
                                type="button"
                                onClick={() => { handleSync(); setMenuOpen(false); }}
                                disabled={isSyncing}
                                className="mr-1 flex cursor-pointer items-center gap-1 whitespace-nowrap text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {isSyncing && <Loader2 className="size-3 animate-spin" />}
                                {isSyncing ? "Syncing…" : "Sync"}
                              </button>
                            )}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setMenuOpen((v) => !v)}
                          disabled={!hasMenuItems}
                          aria-label="More actions"
                          className={`flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-container-high hover:text-foreground ${!hasMenuItems ? "invisible" : ""}`}
                        >
                          <EllipsisVertical className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {incomingContent !== null && (
                      <motion.div
                        key="incoming"
                        variants={fadeUp}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        transition={baseTransition}
                        className="flex items-center gap-1.5 rounded-md bg-warning/10 py-1.5 pl-3 pr-1.5"
                      >
                        <p className="min-w-0 flex-1 truncate text-xs">Newer clip available</p>
                        <button
                          type="button"
                          onClick={handleLoadIncoming}
                          className="flex h-7 shrink-0 cursor-pointer items-center rounded-sm bg-surface-container-high px-2.5 dark:bg-surface-bright text-[10px] font-medium uppercase tracking-widest text-foreground transition-opacity hover:opacity-80"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={handleKeepMine}
                          className="flex h-7 shrink-0 cursor-pointer items-center rounded-sm bg-surface-container-high px-2.5 dark:bg-surface-bright text-[10px] font-medium uppercase tracking-widest text-foreground transition-opacity hover:opacity-80"
                        >
                          Keep mine
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <AnimatePresence mode="wait" initial={false}>
                    {!canModify && !isNewSpace && contentIsMarkdown ? (
                      <motion.div
                        key="markdown-view"
                        variants={switchVariants}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        transition={{ duration: DURATION.base, ease: EASE_OUT }}
                        className="flex-1 min-h-32 md:min-h-48 max-h-[35dvh] md:max-h-[60dvh] overflow-y-auto"
                      >
                        <div
                          key={wash?.id ?? 0}
                          className={wash && !reduceMotion ? "animate-wash rounded-sm" : undefined}
                        >
                          <Suspense fallback={<Skeleton className="size-full" />}>
                            <MarkdownRenderer content={content} />
                          </Suspense>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="textarea-view"
                        variants={switchVariants}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        transition={{ duration: DURATION.base, ease: EASE_OUT }}
                        className="flex-1"
                      >
                        <div className="relative">
                          {wash && !reduceMotion && (
                            <ChangeWash
                              key={wash.id}
                              lines={wash.lines}
                              textareaRef={textareaRef}
                              className="break-all font-heading text-base md:text-sm"
                            />
                          )}
                          <Textarea
                            ref={textareaRef}
                            className="relative min-h-32 md:min-h-48 max-h-[35dvh] md:max-h-[60dvh] resize-none border-0 bg-transparent p-0 font-heading text-base md:text-sm shadow-none field-sizing-content overflow-y-auto break-all placeholder:text-muted-foreground focus-visible:ring-0"
                            placeholder="Start typing here..."
                            value={content}
                            onChange={(e) => {
                              if (!canModify) return;
                              setContent(e.target.value);
                              if (wash) setWash(null);
                            }}
                            readOnly={!canModify}
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <div className="relative flex items-end justify-end gap-2">
                    {(!user && isNewSpace) ? (
                      <p className="mr-auto flex items-center text-[10px] text-muted-foreground">
                        <Info className="size-3 shrink-0" />&nbsp;
                        Space will not be editable<span className="hidden sm:inline">&nbsp;after saving</span>
                      </p>
                    ) : (
                      <DetectedLinks content={content} />
                    )}
                    <div ref={setSaveButtonElement} className="relative shrink-0">
                      {!canModify && !isNewSpace && (
                        <motion.div
                          variants={fadeIn}
                          initial="hidden"
                          animate="visible"
                          transition={{ duration: DURATION.base }}
                          className="pointer-events-auto absolute -inset-px z-10 flex items-center justify-center gap-1.5 rounded-sm bg-surface-container/90"
                        >
                          <Lock className="size-3 text-muted-foreground" />
                          {canClaim ? (
                            <button
                              type="button"
                              onClick={handleClaim}
                              disabled={isClaiming}
                              className="cursor-pointer text-[10px] font-medium text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isClaiming ? "Claiming..." : "Claim space"}
                            </button>
                          ) : showClaimLoginCTA ? (
                            <NextLink
                              href="/login"
                              className="text-[10px] font-medium text-primary underline-offset-4 hover:underline"
                            >
                              Log in to claim
                            </NextLink>
                          ) : (
                            <p className="text-[10px] font-medium text-muted-foreground">
                              {!user ? "Log in to edit" : "Locked"}
                            </p>
                          )}
                        </motion.div>
                      )}
                      {wouldDeleteOnSave ? (
                        <button
                          type="button"
                          onClick={() => setConfirmEmptyDelete(true)}
                          disabled={isSaving || deleteSpace.isPending}
                          className="flex h-10 cursor-pointer items-center justify-center rounded-sm bg-destructive px-4 text-destructive-foreground shadow-md hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <span className="whitespace-nowrap text-xs font-medium uppercase tracking-widest">
                            Delete<span className="hidden sm:inline">&nbsp;Space</span>
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSaveClick}
                          disabled={!canModify || !canSave || !hasChanges || isSaving}
                          className="flex h-10 cursor-pointer items-center justify-center rounded-sm bg-linear-to-br from-primary to-primary-container px-4 text-primary-foreground shadow-md hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span
                              key={isSaving ? (activeUploadProgress.total > 0 ? "uploading" : "saving") : isNewSpace ? "save" : "update"}
                              variants={switchVariants}
                              initial="hidden"
                              animate="visible"
                              exit="exit"
                              transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                              className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium uppercase tracking-widest"
                            >
                              {isSaving ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  {activeUploadProgress.total > 0
                                    ? `uploading ${activeUploadProgress.completed}/${activeUploadProgress.total}...`
                                    : "saving..."}
                                </>
                              ) : isNewSpace ? (
                                <>{`Save`}<span className="hidden sm:inline">&nbsp;Space</span>{` \u2192`}</>
                              ) : (
                                <>{`Update`}<span className="hidden sm:inline">&nbsp;Space</span>{` \u2192`}</>
                              )}
                            </motion.span>
                          </AnimatePresence>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div data-settle="side" className={`relative isolate flex min-w-0 flex-col gap-3 animate-enter-2 ${contentEntry}`}>
                  <AnimatePresence>
                    {!canModify && !isNewSpace && (
                      <motion.div
                        variants={fadeIn}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        transition={{ duration: DURATION.base }}
                        className="pointer-events-auto absolute -inset-px z-30 flex flex-row items-center justify-center gap-1.5 rounded-lg bg-surface-container/85 backdrop-blur-md md:bg-surface-container-low/85 p-4"
                      >
                        <Lock className="size-3.5 text-muted-foreground" />
                        {canClaim ? (
                          <button
                            type="button"
                            onClick={handleClaim}
                            disabled={isClaiming}
                            className="cursor-pointer text-xs font-medium text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isClaiming ? "Claiming..." : "Claim space"}
                          </button>
                        ) : showClaimLoginCTA ? (
                          <NextLink
                            href="/login"
                            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                          >
                            Log in to claim
                          </NextLink>
                        ) : (
                          <p className="text-xs font-medium text-muted-foreground">
                            {!user ? "Log in to add files" : "Uploads locked by owner"}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <FileUpload
                    onFilesSelected={handleFilesSelected}
                    maxFiles={fileSlotsFull ? 0 : MAX_FILES_PER_SPACE - totalFileCount}
                    pendingFiles={pendingFiles}
                    onRemovePending={handleRemovePending}
                    uploading={isSaving && pendingFiles.length > 0}
                    full={fileSlotsFull}
                    progress={activeUploadProgress}
                    disabled={!canModify && !isNewSpace}
                  />
                  <AudioRecorder
                    onRecorded={(file) => handleFilesSelected([file])}
                    disabled={fileSlotsFull || (!canModify && !isNewSpace)}
                    fullWidth
                  />
                </div>
              </div>

              <div data-settle="files" className={`animate-enter-3 ${contentEntry}`}>
                <div className="mb-5 flex items-center justify-between">
                  <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Stored Items</p>
                  <div className="flex items-center rounded-md bg-surface-container-high p-0.5">
                    <button
                      type="button"
                      onClick={() => setFileViewMode("grid")}
                      className={`flex size-7 cursor-pointer items-center justify-center rounded-sm transition-all ${fileViewMode === "grid"
                        ? "bg-surface-container text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      <LayoutGrid className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFileViewMode("list")}
                      className={`flex size-7 cursor-pointer items-center justify-center rounded-sm transition-all ${fileViewMode === "list"
                        ? "bg-surface-container text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      <List className="size-3.5" />
                    </button>
                  </div>
                </div>
                <FileList
                  spaceName={space?.name ?? name}
                  canDelete={canModify && !isNewSpace}
                  pendingFiles={isSaving ? pendingFiles : []}
                  onRemovePending={handleRemovePending}
                  viewMode={fileViewMode}
                  uploading={isSaving}
                  spaceExists={Boolean(space)}
                  expectedCount={space?.file_count}
                  willEmptySpace={willEmptyOnFileDelete}
                  onLastItemDeleted={handleDeleteEmptySpace}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!showSkeleton && !requiresPassword && (Boolean(space) || isNewSpace) && (
        <ClipboardBar
          canCopy={canCopy}
          isCopying={isCopyingImage}
          copied={copied}
          showPaste={canModify}
          isPasting={isPasting}
          onCopy={handleCopy}
          onPaste={handlePaste}
          avoidElement={canModify ? saveButtonElement : null}
        />
      )}

      <SpacePasswordDialog
        open={requiresPassword}
        spaceName={decodeURIComponent(name)}
        onSubmit={handleUnlock}
        error={unlockError}
        loading={unlockSpace.isPending}
      />

      <SetPasswordDialog
        open={passwordDialogOpen}
        mode={passwordDialogMode}
        onSubmit={handleSetPassword}
        onCancel={() => setPasswordDialogOpen(false)}
        loading={setVisibility.isPending}
      />

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent showCloseButton={false} className="sm:max-w-3xl max-h-[85dvh] flex flex-col">
          <div className="flex items-center justify-between gap-4">
            <DialogTitle>{space?.name ?? decodeURIComponent(name)}</DialogTitle>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadMd}
                className="flex cursor-pointer items-center gap-1.5 rounded-md bg-surface-container px-3 py-1.5 text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-surface-container-low hover:text-foreground"
              >
                <Download className="size-3" />
                .md
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="flex cursor-pointer items-center gap-1.5 rounded-md bg-surface-container px-3 py-1.5 text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-surface-container-low hover:text-foreground"
              >
                <Download className="size-3" />
                .pdf
              </button>
              <DialogClose
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-container hover:text-foreground"
              >
                <X className="size-4" />
              </DialogClose>
            </div>
          </div>
          <div id="md-preview-print" className="flex-1 overflow-y-auto pr-2">
            {previewOpen && (
              <motion.div
                variants={fadeIn}
                initial="hidden"
                animate="visible"
                transition={{ duration: DURATION.base, delay: 0.05 }}
              >
                <Suspense fallback={
                  <div className="space-y-3 py-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-5/6" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="h-8 w-full mt-4" />
                    <Skeleton className="h-3 w-4/5" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                }>
                  <MarkdownRenderer content={content} />
                </Suspense>
              </motion.div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirmEmptyDelete}
        onOpenChange={(open) => !deleteSpace.isPending && setConfirmEmptyDelete(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete space</AlertDialogTitle>
            <AlertDialogDescription>
              This space has no notes or files. Saving will delete it. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteSpace.isPending}>Cancel</AlertDialogCancel>
            <button
              type="button"
              onClick={handleDeleteEmptySpace}
              disabled={deleteSpace.isPending}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-destructive px-4 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
            >
              {deleteSpace.isPending && <Loader2 className="size-3.5 animate-spin" />}
              {deleteSpace.isPending ? "Deleting..." : "Delete space"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
