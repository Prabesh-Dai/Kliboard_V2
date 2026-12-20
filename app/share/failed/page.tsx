import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert } from "lucide-react";

export const metadata: Metadata = {
  title: "Couldn't save",
  robots: { index: false, follow: false },
};

const MESSAGES: Record<string, string> = {
  rate: "Too many spaces were created from this network in the last hour. Try again a little later.",
  limit: "Guests can save up to 5 spaces a day. Sign in to save more.",
  capacity: "Kliboard is at capacity for guest spaces. Sign in or try again later.",
  empty: "There was no text or link to save.",
  error: "Something went wrong while saving. Nothing was created.",
};

export default async function ShareFailedPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const message = MESSAGES[reason ?? ""] ?? MESSAGES.error;
  const canSignIn = reason === "limit" || reason === "capacity";

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 pb-16 pt-16 text-center sm:pt-24">
      <span className="animate-enter animate-enter-1 flex size-16 items-center justify-center rounded-full bg-destructive/15 text-destructive">
        <CircleAlert className="size-7" />
      </span>
      <h1 className="animate-enter animate-enter-2 mt-6 font-heading text-2xl font-medium tracking-tight">
        Couldn&apos;t save that
      </h1>
      <p className="animate-enter animate-enter-2 mt-2 text-sm leading-relaxed text-muted-foreground">
        {message}
      </p>
      <div className="animate-enter animate-enter-3 mt-7 flex w-full gap-2">
        <Link
          href="/"
          className="flex h-10 flex-1 items-center justify-center rounded-sm bg-surface-container-high text-xs font-medium uppercase tracking-widest text-foreground transition-colors hover:bg-surface-container dark:hover:bg-surface-bright"
        >
          Back to Kliboard
        </Link>
        {canSignIn && (
          <Link
            href="/login"
            className="flex h-10 flex-1 items-center justify-center rounded-sm bg-linear-to-br from-primary to-primary-container text-xs font-medium uppercase tracking-widest text-primary-foreground shadow-md transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
        )}
      </div>
    </div>
  );
}
