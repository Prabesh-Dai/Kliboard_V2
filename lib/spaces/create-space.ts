import { addMinutes } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { anonCreateRateLimiter } from "@/lib/rate-limit";
import { generateClaimToken, hashClaimToken } from "@/lib/claim-token";
import { hashSpacePassword, isSpaceAccessConfigured } from "@/lib/space-access";
import { isContentEncryptionConfigured, storedContent } from "@/lib/content-crypto";
import {
  GLOBAL_ANON_SPACE_CAP,
  MAX_ANON_DURATION_MINUTES,
  MAX_SPACE_STORAGE_BYTES,
  PRIVATE_SPACES_UNAVAILABLE,
} from "@/lib/constants";
import { isInSpaceFolder, removeObjects, removeSpaceStorage } from "@/lib/space-files";
import { withThumbnails } from "@/lib/thumbnails";
import type { CreateSpaceInput } from "@/lib/schemas/space.schema";
import type { Database } from "@/lib/types/database.types";

type SpaceRow = Database["public"]["Tables"]["spaces"]["Row"];
type SafeSpace = Omit<SpaceRow, "claim_token_hash" | "password_hash">;
type FileMetadata = NonNullable<CreateSpaceInput["files"]>;

export type CreateSpaceResult =
  | { ok: true; space: SafeSpace; claimToken: string | null }
  | { ok: false; status: number; error: string; requiresSignIn?: boolean };

const NAME_TAKEN: CreateSpaceResult = {
  ok: false,
  status: 409,
  error: "A space with this name already exists",
};

async function removeStorage(paths: string[]) {
  await removeObjects(createAdminClient(), withThumbnails(paths), "create space");
}

async function insertFiles(spaceId: string, files: FileMetadata) {
  const totalSize = files.reduce((sum, f) => sum + f.size_bytes, 0);
  if (totalSize > MAX_SPACE_STORAGE_BYTES) {
    await removeStorage(files.map((f) => f.storage_path));
    return;
  }

  const admin = createAdminClient();
  const { error } = await admin.from("files").insert(
    files.map((f) => ({
      space_id: spaceId,
      filename: f.filename,
      storage_path: f.storage_path,
      mime_type: f.mime_type,
      size_bytes: f.size_bytes,
    }))
  );

  if (error) {
    await removeStorage(files.map((f) => f.storage_path));
    throw new Error(error.message);
  }
}

function toResult(row: SpaceRow, claimToken: string | null): CreateSpaceResult {
  const { claim_token_hash: _hash, password_hash: _password, ...space } = row;
  return { ok: true, space, claimToken };
}

export async function createSpaceRecord(
  input: CreateSpaceInput,
  ip: string
): Promise<CreateSpaceResult> {
  const { name, content, duration, files, is_private, password } = input;
  const normalizedName = name.toLowerCase();

  if (files?.some((f) => !isInSpaceFolder(normalizedName, f.storage_path))) {
    return { ok: false, status: 400, error: "Invalid file path" };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && is_private) {
    return { ok: false, status: 403, error: "Sign in to create a private space", requiresSignIn: true };
  }

  if (is_private && (!isSpaceAccessConfigured() || !isContentEncryptionConfigured())) {
    console.error(
      "SPACE_ACCESS_SECRET or SPACE_CONTENT_KEY is not configured; refusing to create private space"
    );
    return { ok: false, status: 503, error: PRIVATE_SPACES_UNAVAILABLE };
  }

  if (!user && duration > MAX_ANON_DURATION_MINUTES) {
    return { ok: false, status: 403, error: "Sign in to keep spaces longer than 1 day", requiresSignIn: true };
  }

  if (!user) {
    const { success: anonOk } = await anonCreateRateLimiter.limit(ip);
    if (!anonOk) {
      return {
        ok: false,
        status: 429,
        error:
          "Guests can save up to 5 spaces a day. Sign in to save more.",
        requiresSignIn: true,
      };
    }

    const admin = createAdminClient();
    const { count } = await admin
      .from("spaces")
      .select("id", { count: "exact", head: true })
      .is("owner_id", null)
      .gt("expires_at", new Date().toISOString());

    if ((count ?? 0) >= GLOBAL_ANON_SPACE_CAP) {
      return {
        ok: false,
        status: 503,
        error: "Kliboard is at capacity for guest spaces. Sign in or try again later.",
        requiresSignIn: true,
      };
    }
  }

  const claimToken = user ? null : generateClaimToken();
  const claimTokenHash = claimToken ? hashClaimToken(claimToken) : null;

  const expiresAt = addMinutes(new Date(), duration).toISOString();

  const insertPayload = {
    name: normalizedName,
    content: storedContent(content, is_private),
    duration,
    expires_at: expiresAt,
    is_locked: true,
    owner_id: user?.id ?? null,
    claim_token_hash: claimTokenHash,
    is_private,
    password_hash: is_private && password ? await hashSpacePassword(password) : null,
  };

  const { data, error } = await supabase
    .from("spaces")
    .insert(insertPayload)
    .select()
    .single();

  if (error) {
    if (error.code !== "23505") {
      return { ok: false, status: 500, error: error.message };
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("spaces")
      .select("id")
      .eq("name", normalizedName)
      .lt("expires_at", new Date().toISOString())
      .single();

    if (!existing) return NAME_TAKEN;

    await removeSpaceStorage(admin, [existing.id], "replace expired space");

    const { error: deleteError } = await admin
      .from("spaces")
      .delete()
      .eq("id", existing.id);

    if (deleteError) return NAME_TAKEN;

    const { data: retryData, error: retryError } = await supabase
      .from("spaces")
      .insert(insertPayload)
      .select()
      .single();

    if (retryError || !retryData) return NAME_TAKEN;

    if (files?.length) {
      await insertFiles(retryData.id, files);
    }

    return toResult({ ...retryData, content }, claimToken);
  }

  if (files?.length && data) {
    await insertFiles(data.id, files);
  }

  return toResult({ ...data, content }, claimToken);
}
