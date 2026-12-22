import type { Clip, SyncState } from "./types.js";

const SPACE_KEY = "spaceName";
const CLIPS_KEY = "clips";
const NOTICE_KEY = "notice";
const SYNC_KEY = "sync";
const MAX_CLIPS = 10;

export const SYNC_OFF: SyncState = { enabled: false, deviceId: null, problem: null, message: "" };

export async function getLinkedSpace(): Promise<string | null> {
  const stored = await chrome.storage.local.get(SPACE_KEY);
  const name = stored[SPACE_KEY];
  return typeof name === "string" && name ? name : null;
}

export async function setLinkedSpace(name: string | null) {
  if (name) {
    await chrome.storage.local.set({ [SPACE_KEY]: name, [CLIPS_KEY]: [] });
  } else {
    await chrome.storage.local.remove([SPACE_KEY, CLIPS_KEY]);
  }
}

export async function getClips(): Promise<Clip[]> {
  const stored = await chrome.storage.local.get(CLIPS_KEY);
  const clips = stored[CLIPS_KEY];
  return Array.isArray(clips) ? (clips as Clip[]) : [];
}

export async function addClip(text: string, source: Clip["source"], at = Date.now()): Promise<Clip[]> {
  const clips = await getClips();
  if (!text || clips[0]?.text === text) return clips;
  const next = [{ id: crypto.randomUUID(), text, at, source }, ...clips].slice(0, MAX_CLIPS);
  await chrome.storage.local.set({ [CLIPS_KEY]: next });
  return next;
}

export async function setNotice(message: string) {
  await chrome.storage.local.set({ [NOTICE_KEY]: message });
}

export async function takeNotice(): Promise<string | null> {
  const stored = await chrome.storage.local.get(NOTICE_KEY);
  const message = stored[NOTICE_KEY];
  if (typeof message !== "string" || !message) return null;
  await chrome.storage.local.remove(NOTICE_KEY);
  return message;
}

export async function getSync(): Promise<SyncState> {
  const stored = await chrome.storage.local.get(SYNC_KEY);
  return { ...SYNC_OFF, ...(stored[SYNC_KEY] as Partial<SyncState> | undefined) };
}

export async function setSync(sync: SyncState) {
  await chrome.storage.local.set({ [SYNC_KEY]: sync });
}

export const LINKED_SPACE_STORAGE_KEY = SPACE_KEY;
export const SYNC_STORAGE_KEY = SYNC_KEY;
