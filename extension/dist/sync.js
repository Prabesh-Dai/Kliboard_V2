import { ApiError, MAX_CONTENT_LENGTH, getClip, getPushKey, registerDevice, removeDevice, saveClip, } from "./api.js";
import { flashBadge, showSyncBadge } from "./badge.js";
import { askOffscreen, closeOffscreenDocument } from "./offscreen-client.js";
import { SYNC_OFF, getSync, setSync } from "./storage.js";
const ALARM_NAME = "clipboard-sync";
const FRESH_SECONDS = 120;
const { registration } = globalThis;
let queue = Promise.resolve();
let localCopies = 0;
// One thing at a time, so a slow download can't land on top of a newer copy.
function enqueue(task) {
    const result = queue.then(task);
    queue = result.catch((err) => console.warn("Clipboard sync task failed", err));
    return result;
}
async function report(problem, message = "") {
    const sync = await getSync();
    if (!sync.enabled || (sync.problem === problem && sync.message === message))
        return;
    await setSync({ ...sync, problem, message });
    await showSyncBadge();
}
async function turnOff(reason = "") {
    const { deviceId } = await getSync();
    await setSync({ ...SYNC_OFF, message: reason });
    await chrome.alarms.clear(ALARM_NAME);
    await closeOffscreenDocument();
    if (deviceId) {
        try {
            await removeDevice(deviceId);
        }
        catch (err) {
            console.warn("Couldn't remove this computer from sync", err);
        }
    }
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    if (reason)
        flashBadge(false);
    else
        await showSyncBadge();
}
async function handleFailure(err) {
    console.warn("Clipboard sync failed", err);
    const status = err instanceof ApiError ? err.status : null;
    if (status === 409)
        await turnOff("Sync was turned off because the account changed. Turn it on again");
    else if (status === 401)
        await report("logged-out", "Log in to Kliboard to keep syncing");
    else if (status === 429)
        await report("error", "Too many copies. Sync will work again later");
    else
        await report("error", err instanceof ApiError ? err.message : "Sync didn't work. Copy again to retry");
}
async function startWatcher() {
    await askOffscreen({ target: "offscreen", type: "watch-start" });
    if (!(await chrome.alarms.get(ALARM_NAME))) {
        await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
    }
}
function decodeKey(key) {
    const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}
async function subscribeDevice() {
    const { public_key } = await getPushKey();
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: false,
        applicationServerKey: decodeKey(public_key),
    });
    const { id } = await registerDevice(subscription.toJSON());
    return id;
}
async function renew() {
    try {
        const deviceId = await subscribeDevice();
        await setSync({ enabled: true, deviceId, problem: null, message: "" });
    }
    catch (err) {
        await handleFailure(err);
    }
}
export function enableSync() {
    return enqueue(async () => {
        const deviceId = await subscribeDevice();
        await setSync({ enabled: true, deviceId, problem: null, message: "" });
        await startWatcher();
        await showSyncBadge();
    });
}
export function disableSync() {
    return enqueue(() => turnOff());
}
export function restoreSync() {
    return enqueue(async () => {
        if (!(await getSync()).enabled)
            return;
        await startWatcher();
        if (!(await registration.pushManager.getSubscription()))
            await renew();
        await showSyncBadge();
    });
}
export function renewSubscription() {
    return enqueue(async () => {
        if ((await getSync()).enabled)
            await renew();
    });
}
export function syncLocalCopy(text) {
    const copy = ++localCopies;
    return enqueue(async () => {
        const { enabled, deviceId } = await getSync();
        if (!enabled || !deviceId || copy !== localCopies)
            return;
        if (text.length > MAX_CONTENT_LENGTH)
            return report("error", "That copy was too long to sync");
        try {
            await saveClip(text, deviceId);
            await report(null);
        }
        catch (err) {
            await handleFailure(err);
        }
    });
}
export function syncRemoteCopy() {
    return enqueue(async () => {
        const { enabled, deviceId } = await getSync();
        if (!enabled || !deviceId)
            return;
        const copiesBefore = localCopies;
        try {
            const { clip } = await getClip(deviceId);
            await report(null);
            if (!clip || clip.own || clip.age_seconds > FRESH_SECONDS || copiesBefore !== localCopies)
                return;
            await startWatcher();
            await askOffscreen({ target: "offscreen", type: "apply-remote", text: clip.content });
        }
        catch (err) {
            await handleFailure(err);
        }
    });
}
