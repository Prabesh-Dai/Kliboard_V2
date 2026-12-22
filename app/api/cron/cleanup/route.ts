import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ORPHAN_GRACE_MS } from "@/lib/constants";
import { removeObjects, removeSpaceStorage } from "@/lib/space-files";
import { withThumbnails } from "@/lib/thumbnails";

const PAGE_SIZE = 1000;

// One query returns at most PAGE_SIZE rows, and any record missed here gets its file deleted
async function referencedPaths(supabase: ReturnType<typeof createAdminClient>) {
  const paths: string[] = [];
  let lastId: string | null = null;

  while (true) {
    let query = supabase.from("files").select("id, storage_path").order("id").limit(PAGE_SIZE);
    if (lastId) query = query.gt("id", lastId);

    const { data, error } = await query;
    if (error) throw new Error(`Could not read file records: ${error.message}`);
    if (!data.length) return new Set(withThumbnails(paths));

    paths.push(...data.map((f) => f.storage_path));
    lastId = data[data.length - 1].id;
  }
}

async function listAll(supabase: ReturnType<typeof createAdminClient>, folder: string) {
  const bucket = supabase.storage.from("space-files");
  const entries = [];

  while (true) {
    const { data, error } = await bucket.list(folder, { limit: PAGE_SIZE, offset: entries.length });
    if (error) {
      console.error("storage.list failed (orphan sweep)", { folder, error });
      return entries;
    }
    if (!data.length) return entries;
    entries.push(...data);
  }
}

async function sweepOrphans(supabase: ReturnType<typeof createAdminClient>) {
  const referenced = await referencedPaths(supabase);

  const orphans: string[] = [];
  const cutoff = Date.now() - ORPHAN_GRACE_MS;

  for (const dir of await listAll(supabase, "")) {
    if (!dir.name) continue;

    for (const entry of await listAll(supabase, dir.name)) {
      if (!entry.name) continue;
      const path = `${dir.name}/${entry.name}`;
      if (referenced.has(path)) continue;
      const createdAt = entry.created_at
        ? new Date(entry.created_at).getTime()
        : Date.now();
      if (createdAt < cutoff) {
        orphans.push(path);
      }
    }
  }

  await removeObjects(supabase, orphans, "orphan sweep");

  return orphans.length;
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: expired, error: fetchError } = await supabase
    .from("spaces")
    .select("id")
    .neq("duration", 0)
    .lt("expires_at", new Date().toISOString());

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  let cleaned = 0;
  if (expired?.length) {
    const ids = expired.map((s) => s.id);

    await removeSpaceStorage(supabase, ids, "cron expired");

    const { error: deleteError } = await supabase
      .from("spaces")
      .delete()
      .in("id", ids);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    cleaned = ids.length;
  }

  let orphans: number;
  try {
    orphans = await sweepOrphans(supabase);
  } catch (err) {
    console.error("Orphan sweep skipped", err);
    return NextResponse.json({ cleaned, error: "Orphan sweep skipped" }, { status: 500 });
  }

  return NextResponse.json({ cleaned, orphans });
}
