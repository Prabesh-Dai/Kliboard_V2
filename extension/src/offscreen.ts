import type { OffscreenRequest } from "./types.js";

const buffer = document.getElementById("buffer") as HTMLTextAreaElement;

function readClipboard(): string {
  buffer.value = "";
  buffer.focus();
  document.execCommand("paste");
  return buffer.value;
}

function writeClipboard(text: string): boolean {
  buffer.value = text;
  buffer.select();
  return document.execCommand("copy");
}

chrome.runtime.onMessage.addListener((message: OffscreenRequest, _sender, sendResponse) => {
  if (message?.target !== "offscreen") return;
  if (message.type === "read-clipboard") {
    sendResponse({ text: readClipboard() });
  } else if (message.type === "write-clipboard") {
    sendResponse({ ok: writeClipboard(message.text) });
  }
});
