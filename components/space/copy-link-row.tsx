"use client";

import { Check, Link } from "lucide-react";
import { ROOT_DOMAIN, hasOwnSubdomain } from "@/lib/subdomain";

interface CopyLinkRowProps {
  name: string;
  isSaved: boolean;
  copied: boolean;
  onCopy: () => void;
  className?: string;
}

function siteHost(): string {
  return typeof window === "undefined" ? "" : window.location.host.replace(/^www\./, "");
}

const LABEL_CLASS =
  "col-start-1 row-start-1 flex items-center justify-center gap-1.5 transition-opacity duration-200";

export function CopyLinkRow({ name, isSaved, copied, onCopy, className = "" }: CopyLinkRowProps) {
  return (
    <button
      type="button"
      onClick={onCopy}
      disabled={!isSaved}
      className={`group flex h-10.5 min-w-0 cursor-pointer items-center gap-3 rounded-lg bg-surface-container pr-1.5 pl-3.5 text-left ring-1 ring-panel-edge transition-colors hover:bg-surface-container-high active:bg-surface-container-high disabled:cursor-not-allowed ${className}`}
    >
      <span className="flex min-w-0 flex-1 font-heading text-sm">
        {hasOwnSubdomain(name) ? (
          <>
            <span className="min-w-0 truncate">{name.toLowerCase()}</span>
            <span className="min-w-0 shrink-999 truncate text-muted-foreground">.{ROOT_DOMAIN}</span>
          </>
        ) : (
          <>
            <span className="min-w-0 shrink-999 truncate text-muted-foreground">{siteHost()}/</span>
            <span className="min-w-0 truncate">{name}</span>
          </>
        )}
      </span>
      <span className="grid h-7.5 shrink-0 items-center rounded-md bg-surface-container-high px-3 text-[10px] font-medium uppercase tracking-wider transition-[background-color,opacity] group-active:bg-primary/25 group-active:duration-0 group-disabled:opacity-40 dark:bg-surface-bright">
        <span className={`${LABEL_CLASS} ${copied ? "opacity-0" : ""}`} aria-hidden={copied}>
          <Link className="size-3 text-primary" />
          Copy link
        </span>
        <span className={`${LABEL_CLASS} ${copied ? "" : "opacity-0"}`} aria-hidden={!copied}>
          <Check className="size-3 text-primary" />
          Copied
        </span>
      </span>
    </button>
  );
}
