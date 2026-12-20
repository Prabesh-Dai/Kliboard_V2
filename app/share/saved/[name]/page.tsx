import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { DURATION_OPTIONS } from "@/lib/constants";
import { ShareSavedActions } from "@/components/share/share-saved-actions";

export const metadata: Metadata = {
  title: "Saved",
  robots: { index: false, follow: false },
};

export default async function ShareSavedPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const [{ name }, supabase] = await Promise.all([params, createClient()]);

  const { data: space } = await supabase
    .from("spaces")
    .select("name, content, duration")
    .eq("name", name.toLowerCase())
    .eq("is_private", false)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (!space) notFound();

  const durationLabel =
    DURATION_OPTIONS.find((option) => option.value === space.duration)?.label ?? "a while";

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 pb-16 pt-16 text-center sm:pt-24">
      <span className="animate-enter animate-enter-1 flex size-16 items-center justify-center rounded-full bg-primary/15 text-primary">
        <Check className="size-7" />
      </span>
      <h1 className="animate-enter animate-enter-2 mt-6 font-heading text-2xl font-medium tracking-tight">
        Saved for {durationLabel}
      </h1>
      <p className="animate-enter animate-enter-2 mt-1.5 break-all font-heading text-lg font-medium text-primary">
        {space.name}
      </p>
      <div className="animate-enter animate-enter-3 mt-7 w-full">
        <div className="rounded-lg bg-surface-container p-4 text-left ring-1 ring-panel-edge">
          <p className="line-clamp-4 whitespace-pre-wrap break-words font-heading text-sm">
            {space.content}
          </p>
        </div>
        <ShareSavedActions name={space.name} />
      </div>
    </div>
  );
}
