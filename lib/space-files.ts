import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { withThumbnails } from "@/lib/thumbnails";

type AdminClient = ReturnType<typeof createAdminClient>;

const REMOVE_BATCH_SIZE = 1000;

// A file record can name any object, so check this before signing or deleting one with the admin client
export function isInSpaceFolder(spaceName: string, storagePath: string): boolean {
  const prefix = `${spaceName}/`;
  if (!storagePath.startsWith(prefix)) return false;
  const objectName = storagePath.slice(prefix.length);
  return objectName !== "" && !objectName.includes("/");
}

export async function removeObjects(admin: AdminClient, paths: string[], context: string) {
  for (let i = 0; i < paths.length; i += REMOVE_BATCH_SIZE) {
    const batch = paths.slice(i, i + REMOVE_BATCH_SIZE);
    const { error } = await admin.storage.from("space-files").remove(batch);
    if (error) {
      console.error(`storage.remove failed (${context})`, { paths: batch, error });
    }
  }
}

export async function removeSpaceStorage(admin: AdminClient, spaceIds: string[], context: string) {
  const { data, error } = await admin
    .from("files")
    .select("storage_path, spaces!inner(name)")
    .in("space_id", spaceIds);

  if (error) {
    console.error(`file lookup failed (${context})`, { spaceIds, error });
    return;
  }

  const paths = data
    .filter((file) => isInSpaceFolder(file.spaces.name, file.storage_path))
    .map((file) => file.storage_path);
  await removeObjects(admin, withThumbnails(paths), context);
}
