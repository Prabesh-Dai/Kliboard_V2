import type { BackgroundRequest, OffscreenRequest } from "./types.js";

const WATCH_INTERVAL_MS = 1000;
const buffer = document.getElementById("buffer") as HTMLTextAreaElement;

let pastedFileNames: string[] = [];
let watchTimer: number | undefined;
let lastSeen = "";

document.addEventListener("paste", (event) => {
  pastedFileNames = Array.from(event.clipboardData?.files ?? [], (file) => file.name);
});

function readClipboard(): string | null {
  pastedFileNames = [];
  buffer.value = "";
  buffer.focus();
  return document.execCommand("paste") ? buffer.value : null;
}

// Copying a file also puts its name on the clipboard as text, which is not a text copy.
function readCopiedText(): string | null {
  const text = readClipboard();
  if (text === null || pastedFileNames.length === 0) return text;
  return text.split("\n").every((line) => pastedFileNames.includes(line)) ? "" : text;
}

function checkForNewCopy(): boolean {
  const text = readCopiedText();
  if (text === null || text === lastSeen) return false;
  lastSeen = text;
  if (text.trim()) {
    const message: BackgroundRequest = { target: "background", type: "clipboard-changed", text };
    chrome.runtime.sendMessage(message).catch((err: unknown) => console.error("Couldn't report a copy", err));
  }
  return true;
}

// Whatever is on the clipboard when watching starts is never sent.
function startWatching() {
  if (watchTimer !== undefined) return;
  lastSeen = readCopiedText() ?? "";
  watchTimer = window.setInterval(checkForNewCopy, WATCH_INTERVAL_MS);
}

function writeClipboard(text: string): boolean {
  buffer.value = text;
  buffer.select();
  const written = document.execCommand("copy");
  if (written) lastSeen = buffer.value;
  return written;
}

// Something copied here since the last check is newer than the synced copy, so it wins.
function applyRemoteCopy(text: string): boolean {
  if (checkForNewCopy()) return false;
  if (readClipboard() === text.replace(/\r\n?/g, "\n")) return true;
  return writeClipboard(text);
}

chrome.runtime.onMessage.addListener((message: OffscreenRequest, _sender, sendResponse) => {
  if (message?.target !== "offscreen") return;
  if (message.type === "read-clipboard") {
    sendResponse({ text: readClipboard() ?? "" });
  } else if (message.type === "write-clipboard") {
    sendResponse({ ok: writeClipboard(message.text) });
  } else if (message.type === "apply-remote") {
    sendResponse({ ok: applyRemoteCopy(message.text) });
  } else if (message.type === "watch-start") {
    startWatching();
    sendResponse({ ok: true });
  }
});
