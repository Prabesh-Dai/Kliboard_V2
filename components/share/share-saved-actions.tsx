"use client";

import { useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Link as LinkIcon } from "lucide-react";
import { addAnonClaim } from "@/lib/anon-claims";
import { useLastSpaceStore } from "@/stores/last-space-store";
import { SHARE_CLAIM_COOKIE } from "@/lib/constants";

function takeShareClaim(spaceName: string): string | null {
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${SHARE_CLAIM_COOKIE}=`));
  if (!entry) return null;
  document.cookie = `${SHARE_CLAIM_COOKIE}=; path=/share; max-age=0`;
  try {
    const parsed = JSON.parse(decodeURIComponent(entry.slice(SHARE_CLAIM_COOKIE.length + 1)));
    return parsed?.name === spaceName && typeof parsed.token === "string" ? parsed.token : null;
  } catch (err) {
    console.warn("Share claim cookie could not be read", err);
    return null;
  }
}

export function ShareSavedActions({ name }: { name: string }) {
  const setLastSpace = useLastSpaceStore((state) => state.setLastSpace);

  useEffect(() => {
    const token = takeShareClaim(name);
    if (token) addAnonClaim(name, token);
    setLastSpace(name);
  }, [name, setLastSpace]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/space/${name}`);
      toast.success("Link copied to clipboard");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Copy failed";
      toast.error(msg);
    }
  }

  return (
    <div className="mt-3.5 flex w-full gap-2">
      <button
        type="button"
        onClick={handleCopyLink}
        className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm bg-surface-container-high text-xs font-medium uppercase tracking-widest text-foreground transition-colors hover:bg-surface-container dark:hover:bg-surface-bright"
      >
        <LinkIcon className="size-3.5 text-muted-foreground" />
        Copy link
      </button>
      <Link
        href={`/space/${name}`}
        className="flex h-10 flex-1 items-center justify-center rounded-sm bg-linear-to-br from-primary to-primary-container text-xs font-medium uppercase tracking-widest text-primary-foreground shadow-md transition-opacity hover:opacity-90"
      >
        {"Open space \u2192"}
      </Link>
    </div>
  );
}
