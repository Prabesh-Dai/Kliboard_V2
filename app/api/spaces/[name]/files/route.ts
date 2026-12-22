import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin";
import { hasSpaceAccess, SPACE_SECURITY_COLUMNS } from "@/lib/space-authz";
import { readRateLimiter, uploadRateLimiter } from "@/lib/rate-limit";
import { isInSpaceFolder } from "@/lib/space-files";
import { thumbnailPath } from "@/lib/thumbnails";
import {
  ALLOWED_MIME_TYPES,
  IMAGE_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_SPACE,
  MAX_SPACE_STORAGE_BYTES,
  SIGNED_URL_TTL_SECONDS,
} from "@/lib/constants";

const STORAGE_LIST_LIMIT = 1000;

const fileMetadataSchema = z.object({
  filename: z.string().min(1).max(255),
  storage_path: z.string().min(1),
  mime_type: z
    .string()
    .refine((v) => ALLOWED_MIME_TYPES.includes(v), "File type not allowed"),
  size_bytes: z
    .number()
    .positive()
    .max(MAX_FILE_SIZE_BYTES, "File too large (max 10MB)"),
  space_id: z.uuid(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for") ?? "anonymous";
  const { success } = await uploadRateLimiter.limit(ip);

  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const [{ name }, body] = await Promise.all([params, request.json()]);
  const parsed = fileMetadataSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: space } = await admin
    .from("spaces")
    .select(SPACE_SECURITY_COLUMNS)
    .eq("name", name.toLowerCase())
    .single();

  if (!space) {
    return NextResponse.json({ error: "Space not found" }, { status: 404 });
  }

  if (!(await hasSpaceAccess(space, user.id))) {
    return NextResponse.json(
      { error: "Password required", requires_password: true },
      { status: 403 }
    );
  }

  if (!isInSpaceFolder(space.name, parsed.data.storage_path)) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  const isOwner = space.owner_id === user.id;
  if (space.is_locked && !isOwner && !(await isAdmin(user.id))) {
    return NextResponse.json({ error: "Space is locked" }, { status: 403 });
  }

  const { data: existingFiles } = await admin
    .from("files")
    .select("size_bytes")
    .eq("space_id", space.id);

  const fileCount = existingFiles?.length ?? 0;
  if (fileCount >= MAX_FILES_PER_SPACE) {
    return NextResponse.json(
      { error: `File limit reached (max ${MAX_FILES_PER_SPACE} files per space)` },
      { status: 413 }
    );
  }

  const currentTotal = existingFiles?.reduce((sum, f) => sum + f.size_bytes, 0) ?? 0;
  if (currentTotal + parsed.data.size_bytes > MAX_SPACE_STORAGE_BYTES) {
    return NextResponse.json(
      { error: "Space storage limit exceeded (max 50MB total)" },
      { status: 413 }
    );
  }

  const { data, error } = await admin
    .from("files")
    .insert({
      space_id: space.id,
      filename: parsed.data.filename,
      storage_path: parsed.data.storage_path,
      mime_type: parsed.data.mime_type,
      size_bytes: parsed.data.size_bytes,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for") ?? "anonymous";
  const { success } = await readRateLimiter.limit(ip);

  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const [{ name }, supabase] = await Promise.all([params, createClient()]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();
  const { data: space } = await admin
    .from("spaces")
    .select(SPACE_SECURITY_COLUMNS)
    .eq("name", name.toLowerCase())
    .single();

  if (!space) {
    return NextResponse.json({ error: "Space not found" }, { status: 404 });
  }

  if (!(await hasSpaceAccess(space, user?.id ?? null))) {
    return NextResponse.json(
      { error: "Password required", requires_password: true },
      { status: 403 }
    );
  }

  const { data: records, error } = await admin
    .from("files")
    .select("*")
    .eq("space_id", space.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const files = records.filter((f) => isInSpaceFolder(space.name, f.storage_path));
  if (files.length < records.length) {
    console.warn("Ignoring file records outside the space folder", { space: space.name });
  }

  if (!files.length) {
    return NextResponse.json([]);
  }

  const thumbnailPaths = files
    .filter((f) => IMAGE_MIME_TYPES.includes(f.mime_type))
    .map((f) => thumbnailPath(f.storage_path));

  const bucket = admin.storage.from("space-files");
  const [{ data: signed }, { data: stored, error: listError }] = await Promise.all([
    bucket.createSignedUrls(
      [...files.map((f) => f.storage_path), ...thumbnailPaths],
      SIGNED_URL_TTL_SECONDS
    ),
    bucket.list(space.name, { limit: STORAGE_LIST_LIMIT }),
  ]);
  if (listError) console.error("storage.list failed (file GET)", { space: space.name, listError });

  const storedAt = new Map(
    (stored ?? []).map((o) => [`${space.name}/${o.name}`, Date.parse(o.created_at ?? "")])
  );

  const urlByPath = new Map<string, string>();
  for (const entry of signed ?? []) {
    if (entry.signedUrl && entry.path) {
      urlByPath.set(entry.path, entry.signedUrl);
    }
  }

  const withUrls = files.map((f) => {
    const thumbnail = thumbnailPath(f.storage_path);
    // Anyone can upload into the bucket: only trust a thumbnail stored before its file was added
    const trusted = (storedAt.get(thumbnail) ?? Infinity) <= Date.parse(f.created_at);
    return {
      ...f,
      signed_url: urlByPath.get(f.storage_path) ?? null,
      thumbnail_url: trusted ? urlByPath.get(thumbnail) ?? null : null,
    };
  });

  return NextResponse.json(withUrls);
}
