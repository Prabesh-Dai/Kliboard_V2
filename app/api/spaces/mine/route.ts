import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { readRateLimiter } from "@/lib/rate-limit";

const MAX_SPACES = 20;
const PREVIEW_LENGTH = 80;

export async function GET() {
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for") ?? "anonymous";
  const { success } = await readRateLimiter.limit(ip);

  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Log in to see your spaces" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("spaces")
    .select("id, name, content, is_private, updated_at, files(count)")
    .eq("owner_id", user.id)
    .gt("expires_at", new Date().toISOString())
    .order("updated_at", { ascending: false })
    .limit(MAX_SPACES);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    data.map(({ files, content, ...space }) => ({
      ...space,
      preview: space.is_private ? "" : content.trim().split("\n")[0].slice(0, PREVIEW_LENGTH),
      file_count: files[0]?.count ?? 0,
    }))
  );
}
