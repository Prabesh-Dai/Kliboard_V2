let creating = null;
async function ensureOffscreenDocument() {
    if (await chrome.offscreen.hasDocument())
        return;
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
export async function askOffscreen(request) {
    await ensureOffscreenDocument();
    return chrome.runtime.sendMessage(request);
}
export async function closeOffscreenDocument() {
    if (await chrome.offscreen.hasDocument())
        await chrome.offscreen.closeDocument();
}
