export type ClipboardReadFailure = "unsupported" | "blocked" | "empty";

export type ClipboardReadResult =
  | { ok: true; text: string }
  | { ok: false; reason: ClipboardReadFailure };

export const CLIPBOARD_READ_MESSAGES: Record<ClipboardReadFailure, string> = {
  unsupported: "This browser can't read the clipboard. Paste into the note instead",
  blocked: "Clipboard access was blocked. Allow it for this site, or paste into the note",
  empty: "There's no text on the clipboard",
};

export async function readClipboardText(): Promise<ClipboardReadResult> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
    return { ok: false, reason: "unsupported" };
  }
  try {
    const text = await navigator.clipboard.readText();
    return text ? { ok: true, text } : { ok: false, reason: "empty" };
  } catch (err) {
    console.warn("Clipboard read failed", err);
    return { ok: false, reason: "blocked" };
  }
}

export type ImageCopyFailure = "unsupported" | "download" | "blocked";

export type ImageCopyResult = { ok: true } | { ok: false; reason: ImageCopyFailure };

export const IMAGE_COPY_MESSAGES: Record<ImageCopyFailure, string> = {
  unsupported: "This browser can't copy images. Download it instead",
  download: "Couldn't load the image to copy it",
  blocked: "The browser blocked copying the image",
};

async function loadAsPng(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Image request failed (${res.status})`);
  const blob = await res.blob();
  if (blob.type === "image/png") return blob;

  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (png) => (png ? resolve(png) : reject(new Error("PNG conversion failed"))),
      "image/png"
    );
  });
}

// Must be called synchronously from the click handler: Safari only allows a
// clipboard write that starts inside the user gesture, so the image is handed
// over as a promise instead of being awaited first.
export async function copyImageToClipboard(url: string): Promise<ImageCopyResult> {
  if (
    typeof navigator === "undefined" ||
    typeof ClipboardItem === "undefined" ||
    !navigator.clipboard?.write
  ) {
    return { ok: false, reason: "unsupported" };
  }

  let downloadFailed = false;
  const png = loadAsPng(url).catch((err) => {
    downloadFailed = true;
    throw err;
  });

  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return { ok: true };
  } catch (err) {
    console.warn("Image copy failed", err);
    return { ok: false, reason: downloadFailed ? "download" : "blocked" };
  }
}
