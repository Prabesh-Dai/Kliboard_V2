import { sendToSpace } from "./send.js";
import { LINKED_SPACE_STORAGE_KEY, getLinkedSpace, setNotice } from "./storage.js";
import type { OffscreenRequest } from "./types.js";

const MENU_ID = "send-selection";
const BADGE_MS = 3000;
const BADGE_OK_COLOR = "#aacfbc";
const BADGE_ERROR_COLOR = "#d45555";

async function ensureOffscreenDocument() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: [chrome.offscreen.Reason.CLIPBOARD],
    justification: "Read the clipboard when the send shortcut is pressed",
  });
}

async function readClipboard(): Promise<string> {
  await ensureOffscreenDocument();
  const request: OffscreenRequest = { target: "offscreen", type: "read-clipboard" };
  const response = await chrome.runtime.sendMessage(request);
  return typeof response?.text === "string" ? response.text : "";
}

function flashBadge(ok: boolean) {
  chrome.action.setBadgeBackgroundColor({ color: ok ? BADGE_OK_COLOR : BADGE_ERROR_COLOR });
  chrome.action.setBadgeText({ text: ok ? "\u2713" : "!" });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), BADGE_MS);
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
