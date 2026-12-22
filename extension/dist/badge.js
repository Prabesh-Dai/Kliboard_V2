import { getSync } from "./storage.js";
const FLASH_MS = 3000;
const OK_COLOR = "#aacfbc";
const ERROR_COLOR = "#d45555";
function paint(text, color) {
    chrome.action.setBadgeBackgroundColor({ color });
    chrome.action.setBadgeText({ text });
}
export async function showSyncBadge() {
    const { enabled, problem } = await getSync();
    paint(enabled && problem ? "!" : "", ERROR_COLOR);
}
export function flashBadge(ok) {
    paint(ok ? "\u2713" : "!", ok ? OK_COLOR : ERROR_COLOR);
    setTimeout(showSyncBadge, FLASH_MS);
}
