const THUMBNAIL_SOURCE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MIN_SOURCE_BYTES = 100 * 1024;
const COVER_WIDTH = 480;
const COVER_HEIGHT = 360;
const MAX_SIDE = 1600;
const QUALITY = 0.8;

export function thumbnailPath(storagePath: string): string {
  return `${storagePath}.thumb`;
}

export function withThumbnails(storagePaths: string[]): string[] {
  return storagePaths.flatMap((path) => [path, thumbnailPath(path)]);
}

export async function makeThumbnail(file: File): Promise<Blob | null> {
  if (!THUMBNAIL_SOURCE_TYPES.includes(file.type) || file.size < MIN_SOURCE_BYTES) {
    return null;
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(
      1,
      Math.max(COVER_WIDTH / bitmap.width, COVER_HEIGHT / bitmap.height),
      MAX_SIDE / Math.max(bitmap.width, bitmap.height)
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // Safari can't encode WebP and returns PNG instead, which is too big for photos
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, QUALITY)
    );
    return blob && blob.size < file.size ? blob : null;
  } finally {
    bitmap.close();
  }
}
