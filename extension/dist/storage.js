const SPACE_KEY = "spaceName";
const CLIPS_KEY = "clips";
const NOTICE_KEY = "notice";
const SYNC_KEY = "sync";
const MAX_CLIPS = 10;
export const SYNC_OFF = { enabled: false, deviceId: null, problem: null, message: "" };
export async function getLinkedSpace() {
    const stored = await chrome.storage.local.get(SPACE_KEY);
    const name = stored[SPACE_KEY];
    return typeof name === "string" && name ? name : null;
}
export async function setLinkedSpace(name) {
    if (name) {
        await chrome.storage.local.set({ [SPACE_KEY]: name, [CLIPS_KEY]: [] });
    }
    else {
        await chrome.storage.local.remove([SPACE_KEY, CLIPS_KEY]);
    }
}
export async function getClips() {
    const stored = await chrome.storage.local.get(CLIPS_KEY);
    const clips = stored[CLIPS_KEY];
    return Array.isArray(clips) ? clips : [];
}
export async function addClip(text, source, at = Date.now()) {
    const clips = await getClips();
    if (!text || clips[0]?.text === text)
        return clips;
    const next = [{ id: crypto.randomUUID(), text, at, source }, ...clips].slice(0, MAX_CLIPS);
    await chrome.storage.local.set({ [CLIPS_KEY]: next });
    return next;
}
export async function setNotice(message) {
    await chrome.storage.local.set({ [NOTICE_KEY]: message });
}
export async function takeNotice() {
    const stored = await chrome.storage.local.get(NOTICE_KEY);
    const message = stored[NOTICE_KEY];
    if (typeof message !== "string" || !message)
        return null;
    await chrome.storage.local.remove(NOTICE_KEY);
    return message;
}
export async function getSync() {
    const stored = await chrome.storage.local.get(SYNC_KEY);
    return { ...SYNC_OFF, ...stored[SYNC_KEY] };
}
export async function setSync(sync) {
    await chrome.storage.local.set({ [SYNC_KEY]: sync });
}
export const LINKED_SPACE_STORAGE_KEY = SPACE_KEY;
export const SYNC_STORAGE_KEY = SYNC_KEY;
