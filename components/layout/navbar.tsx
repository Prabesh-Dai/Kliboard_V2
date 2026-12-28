"use client";

import { useState } from "react";
import { MainLink } from "@/components/shared/main-link";
import { useRouter } from "next/navigation";
import { LayoutGrid, Shield, LogOut } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function Navbar() {
  const { user, loading } = useAuth();
  const { data: isAdmin } = useQuery({
    queryKey: ["admin-status"],
    queryFn: async () => {
      const res = await fetch("/api/auth/admin");
      const data = await res.json();
      return data.isAdmin as boolean;
    },
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  });
  const router = useRouter();
  const [logoutOpen, setLogoutOpen] = useState(false);

  async function handleLogout() {
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Logout failed:", error.message);
      return;
    }
    setLogoutOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 w-full bg-surface-dim pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        <MainLink
          href="/"
          className="font-heading text-base font-medium tracking-tight text-foreground transition-colors hover:text-primary"
        >
          kliboard 2.0
        </MainLink>

        {!loading && user && (
          <div className="hidden items-center gap-5 sm:flex">
            <MainLink
              href="/dashboard"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              my spaces
            </MainLink>
            {isAdmin && (
              <MainLink
                href="/admin"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                admin
              </MainLink>
            )}
            <span className="h-3.5 w-px bg-muted-foreground/25" />
            <button
              type="button"
              onClick={() => setLogoutOpen(true)}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              logout
            </button>
            <ThemeToggle />
          </div>
        )}

        {!loading && !user && (
          <div className="flex items-center gap-5">
            <MainLink
              href="/login"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              sign in
            </MainLink>
            <ThemeToggle />
          </div>
        )}

        {!loading && user && (
          <div className="flex items-center gap-3 sm:hidden">
            <Tooltip>
              <TooltipTrigger
                render={<MainLink href="/dashboard" />}
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                aria-label="My spaces"
              >
                <LayoutGrid className="size-4" />
              </TooltipTrigger>
              <TooltipContent>my spaces</TooltipContent>
            </Tooltip>
            {isAdmin && (
              <Tooltip>
                <TooltipTrigger
                  render={<MainLink href="/admin" />}
                  className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Admin"
                >
                  <Shield className="size-4" />
                </TooltipTrigger>
                <TooltipContent>admin</TooltipContent>
              </Tooltip>
            )}
            <span className="h-3.5 w-px bg-muted-foreground/25" />
            <Tooltip>
              <TooltipTrigger
                onClick={() => setLogoutOpen(true)}
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Logout"
              >
                <LogOut className="size-4" />
              </TooltipTrigger>
              <TooltipContent>logout</TooltipContent>
            </Tooltip>
            <ThemeToggle />
          </div>
        )}
      </div>

      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Log out?</AlertDialogTitle>
            <AlertDialogDescription>
              You&apos;ll need to sign in again to manage your spaces.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleLogout}>
              Log out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
}
