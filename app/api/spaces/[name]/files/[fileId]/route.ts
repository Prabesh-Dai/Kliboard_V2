import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin";
import { hasSpaceAccess, SPACE_SECURITY_COLUMNS } from "@/lib/space-authz";
import { isInSpaceFolder, removeObjects } from "@/lib/space-files";
import { withThumbnails } from "@/lib/thumbnails";
import { renameRateLimiter } from "@/lib/rate-limit";
import { MAX_FILENAME_LENGTH } from "@/lib/constants";
import { withBaseName } from "@/lib/filename";
import { renameFileSchema } from "@/lib/schemas/file.schema";

interface RouteContext {
  params: Promise<{ name: string; fileId: string }>;
}

async function getSignedInUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

function signInRequired() {
  return NextResponse.json(
    { error: "Sign in to change files", requires_sign_in: true },
    { status: 401 }
  );
}

async function findEditableFile(fileId: string, userId: string) {
  const admin = createAdminClient();
  const { data: file } = await admin
    .from("files")
    .select("id, filename, storage_path, space_id")
    .eq("id", fileId)
    .single();

  if (!file) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const { data: space } = await admin
    .from("spaces")
    .select(SPACE_SECURITY_COLUMNS)
    .eq("id", file.space_id)
    .single();

  if (!space) {
    return NextResponse.json({ error: "Space not found" }, { status: 404 });
  }

  if (!(await hasSpaceAccess(space, userId))) {
    return NextResponse.json(
      { error: "Password required", requires_password: true },
      { status: 403 }
    );
  }

  const isOwner = space.owner_id === userId;
  if (space.is_locked && !isOwner && !(await isAdmin(userId))) {
    return NextResponse.json({ error: "Space is locked" }, { status: 403 });
  }

  return { admin, file, space };
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const [{ fileId }, body, user] = await Promise.all([params, request.json(), getSignedInUser()]);
  if (!user) return signInRequired();

  const { success } = await renameRateLimiter.limit(user.id);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const parsed = renameFileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const found = await findEditableFile(fileId, user.id);
  if (found instanceof NextResponse) return found;
  const { admin, file } = found;

  const filename = withBaseName(file.filename, parsed.data.name);
  if (filename.length > MAX_FILENAME_LENGTH) {
    return NextResponse.json({ error: "This name is too long" }, { status: 400 });
  }

  const { data: renamed, error } = await admin
    .from("files")
    .update({ filename })
    .eq("id", file.id)
    .select("id, filename")
    .single();

  if (error || !renamed) {
    console.error("Failed to rename file", { fileId: file.id, error });
    return NextResponse.json({ error: "Couldn't rename the file" }, { status: 500 });
  }

  return NextResponse.json(renamed);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const [{ fileId }, user] = await Promise.all([params, getSignedInUser()]);
  if (!user) return signInRequired();

  const found = await findEditableFile(fileId, user.id);
  if (found instanceof NextResponse) return found;
  const { admin, file, space } = found;

  const { data: deleted, error } = await admin
    .from("files")
    .delete()
    .eq("id", file.id)
    .select()
    .single();

  if (error || !deleted) {
    return NextResponse.json({ error: "Failed to delete file" }, { status: 500 });
  }

  if (isInSpaceFolder(space.name, file.storage_path)) {
    await removeObjects(admin, withThumbnails([file.storage_path]), "file DELETE");
  }

  return NextResponse.json({ deleted: true });
}
