import { ApiError } from "./api.js";
import { flashBadge } from "./badge.js";
import { askOffscreen } from "./offscreen-client.js";
import { sendToSpace } from "./send.js";
import { LINKED_SPACE_STORAGE_KEY, getLinkedSpace, setNotice } from "./storage.js";
import {
  disableSync,
  enableSync,
  renewSubscription,
  restoreSync,
  syncLocalCopy,
  syncRemoteCopy,
} from "./sync.js";
import type { BackgroundRequest, BackgroundResponse } from "./types.js";

const MENU_ID = "send-selection";

interface WaitableEvent extends Event {
  waitUntil(task: Promise<unknown>): void;
}

function onWorkerEvent(type: "push" | "pushsubscriptionchange", task: () => Promise<unknown>) {
  self.addEventListener(type, (event) => (event as WaitableEvent).waitUntil(task()));
}

async function readClipboard(): Promise<string> {
  const response = await askOffscreen<{ text?: string }>({ target: "offscreen", type: "read-clipboard" });
  return response?.text ?? "";
}

async function sendFromBackground(text: string) {
  const name = await getLinkedSpace();
  if (!name) {
    await setNotice("Link a space first, then send again");
    flashBadge(false);
    return;
  }
  const outcome = await sendToSpace(name, text);
  if (!outcome.ok) await setNotice(outcome.message);
  flashBadge(outcome.ok);
}

async function refreshContextMenu() {
  const name = await getLinkedSpace();
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: MENU_ID,
    title: name ? `Send to ${name}` : "Send to Kliboard",
    contexts: ["selection"],
  });
}

async function handleRequest(request: BackgroundRequest): Promise<BackgroundResponse> {
  if (request.type === "clipboard-changed") {
    await syncLocalCopy(request.text);
  } else if (request.type === "copy-latest") {
    const { ok } = await askOffscreen<{ ok: boolean }>({
      target: "offscreen",
      type: "write-clipboard",
      text: request.text,
    });
    if (!ok) return { ok: false, message: "Couldn't copy that", loggedOut: false };
  } else if (request.enabled) {
    await enableSync();
  } else {
    await disableSync();
  }
  return { ok: true };
}

chrome.runtime.onInstalled.addListener(refreshContextMenu);
chrome.runtime.onStartup.addListener(refreshContextMenu);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && LINKED_SPACE_STORAGE_KEY in changes) refreshContextMenu();
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;
  sendFromBackground(info.selectionText);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "send-clipboard") return;
  try {
    await sendFromBackground(await readClipboard());
  } catch (err) {
    console.error("Clipboard shortcut failed", err);
    await setNotice("Couldn't read the clipboard. Use the Send button instead");
    flashBadge(false);
  }
});

chrome.runtime.onMessage.addListener((request: BackgroundRequest, _sender, sendResponse) => {
  if (request?.target !== "background") return;
  handleRequest(request).then(sendResponse, (err: unknown) => {
    console.warn("Background request failed", request.type, err);
    sendResponse({
      ok: false,
      message: err instanceof ApiError ? err.message : "Couldn't turn on sync. Try again",
      loggedOut: err instanceof ApiError && err.status === 401,
    });
  });
  return true;
});

onWorkerEvent("push", syncRemoteCopy);
onWorkerEvent("pushsubscriptionchange", renewSubscription);
chrome.alarms.onAlarm.addListener(() => restoreSync());
restoreSync();
