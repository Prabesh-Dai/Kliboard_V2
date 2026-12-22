import type { OffscreenRequest } from "./types.js";

let creating: Promise<void> | null = null;

async function ensureOffscreenDocument() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: "offscreen.html",
      reasons: [chrome.offscreen.Reason.CLIPBOARD],
      justification: "Read and write the clipboard for sending and syncing",
    })
    .finally(() => {
      creating = null;
    });
  await creating;
}

export async function askOffscreen<T>(request: OffscreenRequest): Promise<T> {
  await ensureOffscreenDocument();
  return chrome.runtime.sendMessage(request) as Promise<T>;
}

export async function closeOffscreenDocument() {
  if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
}
