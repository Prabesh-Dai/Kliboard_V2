import { ApiError, createSpace, getClip, getMySpaces, getSpace, loginUrl, spaceUrl } from "./api.js";
import { icon } from "./icon.js";
import { describeSendError, sendToSpace } from "./send.js";
import { SYNC_OFF, SYNC_STORAGE_KEY, addClip, getClips, getLinkedSpace, getSync, setLinkedSpace, takeNotice, } from "./storage.js";
const NAME_PATTERN = /^[a-z][a-z-]*[a-z]$/;
const NAME_MIN = 3;
const NAME_MAX = 24;
const VISIBLE_CLIPS = 5;
const LABEL = "text-[10px] uppercase tracking-[0.2em] text-muted-foreground";
const PRIMARY_BUTTON = "flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-sm bg-linear-to-br from-primary to-primary-container px-4 text-xs font-medium uppercase tracking-widest text-primary-foreground shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const ICON_BUTTON = "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-container-high hover:text-foreground";
const ROW = "flex items-center gap-2.5 rounded-md bg-surface-container ring-1 ring-panel-edge";
const state = {
    view: "loading",
    linked: null,
    space: null,
    loggedIn: null,
    mySpaces: [],
    clips: [],
    nameDraft: "",
    pendingCreate: null,
    busy: false,
    message: "",
    copiedId: null,
    sync: SYNC_OFF,
    syncBusy: false,
    syncError: "",
    syncNeedsLogin: false,
    latest: null,
    latestLoading: false,
    latestCopied: false,
};
const app = document.getElementById("app");
function escapeHtml(value) {
    const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    };
    return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}
function timeAgo(timestamp) {
    const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
    if (seconds < 45)
        return "just now";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60)
        return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24)
        return `${hours} h ago`;
    return `${Math.round(hours / 24)} d ago`;
}
function validateName(value) {
    if (value.length < NAME_MIN)
        return `Name must be at least ${NAME_MIN} characters`;
    if (value.length > NAME_MAX)
        return `Name must be at most ${NAME_MAX} characters`;
    if (!NAME_PATTERN.test(value))
        return "Only letters and hyphens allowed";
    return "";
}
function header() {
    const actions = state.linked
        ? `<button type="button" data-action="open-space" title="Open the space" class="${ICON_BUTTON}">${icon("external-link")}</button>
       <button type="button" data-action="switch-space" title="Switch space" class="${ICON_BUTTON}">${icon("arrow-left-right")}</button>`
        : "";
    return `
    <div class="flex items-center justify-between px-3.5 pb-1.5 pt-3">
      <span class="flex items-center gap-2 font-heading text-sm font-medium tracking-tight">
        <img src="icons/icon-32.png" alt="" class="size-[18px] rounded-sm" />kliboard
      </span>
      <span class="flex gap-0.5">${actions}</span>
    </div>`;
}
function messageLine() {
    return state.message
        ? `<p class="text-xs leading-relaxed text-warning">${escapeHtml(state.message)}</p>`
        : "";
}
function latestCopy() {
    if (state.latestLoading) {
        return `<div class="mt-2.5 h-10 animate-pulse rounded-md bg-surface-container-high"></div>`;
    }
    const clip = state.latest;
    if (!clip)
        return "";
    return `
    <p class="${LABEL} mb-1.5 mt-2.5">latest copy</p>
    <div class="flex items-center gap-2.5 rounded-md bg-surface-container-high py-1.5 pl-3 pr-1.5">
      <span class="min-w-0 flex-1 truncate font-heading text-[13px]">${escapeHtml(clip.content.slice(0, 200).replace(/\s+/g, " "))}</span>
      <span class="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground/60">${timeAgo(new Date(clip.updated_at).getTime())}</span>
      <button type="button" data-action="copy-latest" title="Copy" class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground">
        ${state.latestCopied ? icon("check", "size-3.5 text-primary") : icon("copy")}
      </button>
    </div>`;
}
function syncSection() {
    const { enabled, problem, message } = state.sync;
    const warning = state.syncError || message;
    const needsLogin = state.syncNeedsLogin || (enabled && problem === "logged-out");
    return `
    <div class="mx-3.5 mb-2 mt-1 rounded-md bg-surface-container px-3 py-2.5 ring-1 ring-panel-edge">
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="font-heading text-[13px] font-medium">Sync clipboard</p>
          <p class="text-[11px] leading-snug text-muted-foreground">Sends what you copy to your other computers, passwords too.</p>
        </div>
        <button type="button" role="switch" aria-checked="${enabled}" aria-label="Sync clipboard" data-action="toggle-sync" ${state.syncBusy ? "disabled" : ""} class="flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:cursor-wait ${enabled ? "bg-primary" : "bg-surface-container-high dark:bg-surface-bright"}">
          <span class="flex size-4 items-center justify-center rounded-full transition-transform ${enabled ? "translate-x-4 bg-primary-foreground text-primary" : "bg-muted-foreground text-background"}">
            ${state.syncBusy ? icon("loader-circle", "size-3 animate-spin") : ""}
          </span>
        </button>
      </div>
      ${warning ? `<p class="mt-2 text-xs leading-relaxed text-warning">${escapeHtml(warning)}</p>` : ""}
      ${needsLogin ? `<button type="button" data-action="log-in" class="mt-1.5 cursor-pointer text-[10px] uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground">Log in</button>` : ""}
      ${enabled ? latestCopy() : ""}
    </div>`;
}
function loadingView() {
    return `
    ${header()}
    <div class="flex flex-col gap-3 px-3.5 pb-3.5 pt-1.5">
      <div class="h-14 animate-pulse rounded-md bg-surface-container-high"></div>
      <div class="h-6 w-32 animate-pulse rounded-md bg-surface-container-high"></div>
      <div class="h-9 animate-pulse rounded-sm bg-surface-container-high"></div>
      <div class="h-11 animate-pulse rounded-md bg-surface-container-high"></div>
    </div>`;
}
function ownedSpaceRow(space) {
    const iconName = space.is_private ? "key-round" : space.file_count > 0 ? "folder-open" : "file-text";
    const detail = space.is_private
        ? "Private"
        : space.preview || (space.file_count > 0 ? `${space.file_count} files` : "Empty space");
    return `
    <button type="button" data-action="link-owned" data-name="${escapeHtml(space.name)}" class="${ROW} w-full cursor-pointer px-3 py-2.5 text-left transition-colors hover:bg-surface-container-high">
      ${icon(iconName, "size-3.5 text-muted-foreground")}
      <span class="min-w-0 flex-1">
        <span class="block truncate font-heading text-[13px] font-medium">${escapeHtml(space.name)}</span>
        <span class="block truncate text-[11px] text-muted-foreground">${escapeHtml(detail)}</span>
      </span>
      ${icon("chevron-right", "size-3.5 text-muted-foreground")}
    </button>`;
}
function linkView() {
    const creating = state.pendingCreate !== null && state.pendingCreate === state.nameDraft;
    const spaces = state.loggedIn && state.mySpaces.length > 0
        ? `<div>
           <p class="${LABEL} mb-2">your spaces</p>
           <div class="flex max-h-48 flex-col gap-1.5 overflow-y-auto p-px">${state.mySpaces.map(ownedSpaceRow).join("")}</div>
         </div>`
        : "";
    const loginHint = state.loggedIn === false
        ? `<button type="button" data-action="log-in" class="cursor-pointer text-left text-[10px] uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground">Log in to see your spaces</button>`
        : "";
    return `
    ${header()}
    ${syncSection()}
    <div class="flex flex-col gap-3 px-3.5 pb-3.5 pt-1.5">
      <div>
        <p class="font-heading text-lg font-medium tracking-tight">Link a space</p>
        <p class="mt-1 text-xs text-muted-foreground">Use the same name on your phone.</p>
      </div>
      <form data-form="link" class="flex items-center gap-2 rounded-lg bg-surface-container-high p-1.5 pl-3 ring-1 ring-ghost-border focus-within:ring-primary/30">
        <input name="name" value="${escapeHtml(state.nameDraft)}" placeholder="Space name…" autocomplete="off" spellcheck="false" class="h-8 min-w-0 flex-1 bg-transparent font-heading text-sm outline-none placeholder:text-muted-foreground" />
        <button type="submit" ${state.busy ? "disabled" : ""} class="${PRIMARY_BUTTON} h-8 rounded-md">
          ${state.busy ? icon("loader-circle", "size-3.5 animate-spin") : ""}${creating ? "Create and link" : "Link"}
        </button>
      </form>
      ${creating ? `<p class="text-xs text-muted-foreground">No space with this name yet. It will be created for you.</p>` : ""}
      ${messageLine()}
      ${spaces}
      ${loginHint}
    </div>`;
}
function clipRow(clip) {
    const copied = state.copiedId === clip.id;
    return `
    <div class="${ROW} py-1.5 pl-3 pr-1.5">
      <span class="min-w-0 flex-1 truncate font-heading text-[13px]">${escapeHtml(clip.text.replace(/\s+/g, " "))}</span>
      <span class="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground/60">${timeAgo(clip.at)}</span>
      <button type="button" data-action="copy-clip" data-id="${clip.id}" title="Copy" class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-surface-container-high text-muted-foreground transition-colors hover:text-foreground dark:bg-surface-bright">
        ${copied ? icon("check", "size-3.5 text-primary") : icon("copy")}
      </button>
    </div>`;
}
function mainView() {
    const space = state.space;
    const updated = space ? timeAgo(new Date(space.updated_at).getTime()) : "";
    const locked = state.loggedIn === false;
    const sendButton = `
    <button type="button" data-action="send" ${state.busy ? "disabled" : ""} class="${PRIMARY_BUTTON} w-full ${locked ? "opacity-50" : ""}">
      ${state.busy ? icon("loader-circle", "size-3.5 animate-spin") : icon(locked ? "lock" : "clipboard-paste")}
      Send clipboard
    </button>`;
    const clips = state.clips.slice(0, VISIBLE_CLIPS);
    return `
    ${header()}
    ${syncSection()}
    <div class="flex flex-col gap-3 px-3.5 pb-3.5 pt-1.5">
      <div class="flex items-end justify-between gap-2.5">
        <div class="min-w-0">
          <p class="${LABEL} flex items-center gap-1.5">${space?.is_private ? `${icon("key-round", "size-2.5")}private space` : "linked space"}</p>
          <p class="truncate font-heading text-xl font-medium tracking-tight">${escapeHtml(state.linked ?? "")}</p>
        </div>
        <span class="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground/60">${updated}</span>
      </div>
      <div>
        ${sendButton}
        ${locked ? `<p class="mt-2 text-xs text-muted-foreground">Log in to Kliboard to send from this computer.</p>` : ""}
      </div>
      ${messageLine()}
      <div>
        <p class="${LABEL} mb-2">recent clips</p>
        ${clips.length > 0
        ? `<div class="flex flex-col gap-1.5 p-px">${clips.map(clipRow).join("")}</div>`
        : `<p class="text-xs text-muted-foreground">Nothing yet. Clips you send or receive show up here.</p>`}
      </div>
    </div>`;
}
function render() {
    app.innerHTML = state.view === "loading" ? loadingView() : state.view === "link" ? linkView() : mainView();
    if (state.view === "link") {
        const input = app.querySelector("input[name='name']");
        input?.focus();
        input?.setSelectionRange(input.value.length, input.value.length);
    }
}
async function openMain(name) {
    state.linked = name;
    state.view = "loading";
    render();
    try {
        state.space = await getSpace(name);
    }
    catch (err) {
        if (err instanceof ApiError && err.status === 404) {
            if (state.loggedIn) {
                try {
                    state.space = await createSpace(name);
                }
                catch (createError) {
                    state.message = describeSendError(createError);
                }
            }
            else {
                await setLinkedSpace(null);
                state.linked = null;
                state.view = "link";
                state.nameDraft = name;
                state.message = "That space has expired. Link another one";
                render();
                return;
            }
        }
        else {
            state.message = describeSendError(err);
        }
    }
    if (state.space?.content) {
        await addClip(state.space.content, "received", new Date(state.space.updated_at).getTime());
    }
    state.clips = await getClips();
    state.view = "main";
    render();
}
async function linkSpace(name) {
    await setLinkedSpace(name);
    state.message = "";
    state.pendingCreate = null;
    await openMain(name);
}
async function handleLinkSubmit(rawName) {
    const name = rawName.trim().toLowerCase();
    state.nameDraft = name;
    state.message = validateName(name);
    if (state.message) {
        render();
        return;
    }
    state.busy = true;
    render();
    try {
        if (state.pendingCreate === name) {
            await createSpace(name);
            state.busy = false;
            await linkSpace(name);
            return;
        }
        await getSpace(name);
        state.busy = false;
        await linkSpace(name);
    }
    catch (err) {
        state.busy = false;
        if (err instanceof ApiError && err.status === 404) {
            if (state.loggedIn)
                state.pendingCreate = name;
            else
                state.message = "No space with this name yet. Log in to create it";
        }
        else if (err instanceof ApiError && err.requiresPassword) {
            await linkSpace(name);
            return;
        }
        else {
            state.message = describeSendError(err);
        }
        render();
    }
}
async function handleSend() {
    if (!state.linked || state.busy)
        return;
    if (state.loggedIn === false) {
        chrome.tabs.create({ url: loginUrl() });
        return;
    }
    let text;
    try {
        text = await navigator.clipboard.readText();
    }
    catch (err) {
        console.error("Clipboard read failed", err);
        state.message = "Couldn't read the clipboard";
        render();
        return;
    }
    state.busy = true;
    state.message = "";
    render();
    const outcome = await sendToSpace(state.linked, text, state.space ?? undefined);
    state.busy = false;
    if (outcome.ok) {
        state.space = outcome.space ?? state.space;
        state.clips = await getClips();
    }
    else {
        state.message = outcome.message;
    }
    render();
}
async function handleCopy(id) {
    const clip = state.clips.find((item) => item.id === id);
    if (!clip)
        return;
    try {
        await navigator.clipboard.writeText(clip.text);
        state.copiedId = id;
        render();
        setTimeout(() => {
            if (state.copiedId === id) {
                state.copiedId = null;
                render();
            }
        }, 1500);
    }
    catch (err) {
        console.error("Clipboard write failed", err);
        state.message = "Couldn't copy that clip";
        render();
    }
}
function askBackground(request) {
    return chrome.runtime.sendMessage(request);
}
async function loadLatest() {
    const { enabled, deviceId } = state.sync;
    if (!enabled || !deviceId) {
        state.latest = null;
        render();
        return;
    }
    state.latestLoading = true;
    render();
    try {
        state.latest = (await getClip(deviceId)).clip;
    }
    catch (err) {
        console.warn("Couldn't load the latest copy", err);
        state.latest = null;
        state.syncNeedsLogin = err instanceof ApiError && err.status === 401;
        state.syncError = state.syncNeedsLogin
            ? "Log in to Kliboard to keep syncing"
            : err instanceof ApiError
                ? err.message
                : "Couldn't get your latest copy";
    }
    state.latestLoading = false;
    render();
}
async function handleToggleSync() {
    if (state.syncBusy)
        return;
    state.syncBusy = true;
    state.syncError = "";
    state.syncNeedsLogin = false;
    render();
    try {
        const response = await askBackground({
            target: "background",
            type: "set-sync",
            enabled: !state.sync.enabled,
        });
        if (!response.ok) {
            state.syncNeedsLogin = response.loggedOut;
            state.syncError = response.loggedOut ? "Log in to Kliboard to turn on sync" : response.message;
        }
    }
    catch (err) {
        console.error("Couldn't change sync", err);
        state.syncError = "Couldn't change sync. Try again";
    }
    state.sync = await getSync();
    state.syncBusy = false;
    await loadLatest();
}
async function handleCopyLatest() {
    if (!state.latest)
        return;
    try {
        const response = await askBackground({
            target: "background",
            type: "copy-latest",
            text: state.latest.content,
        });
        if (!response.ok)
            throw new Error(response.message);
        state.latestCopied = true;
        render();
        setTimeout(() => {
            state.latestCopied = false;
            render();
        }, 1500);
    }
    catch (err) {
        console.error("Clipboard write failed", err);
        state.syncError = "Couldn't copy that";
        render();
    }
}
app.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target)
        return;
    const action = target.dataset.action;
    if (action === "send")
        handleSend();
    else if (action === "toggle-sync")
        handleToggleSync();
    else if (action === "copy-latest")
        handleCopyLatest();
    else if (action === "copy-clip" && target.dataset.id)
        handleCopy(target.dataset.id);
    else if (action === "link-owned" && target.dataset.name)
        linkSpace(target.dataset.name);
    else if (action === "log-in")
        chrome.tabs.create({ url: loginUrl() });
    else if (action === "open-space" && state.linked)
        chrome.tabs.create({ url: spaceUrl(state.linked) });
    else if (action === "switch-space") {
        state.view = "link";
        state.nameDraft = "";
        state.message = "";
        state.pendingCreate = null;
        render();
    }
});
app.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    if (form.dataset.form !== "link")
        return;
    handleLinkSubmit(String(new FormData(form).get("name") ?? ""));
});
app.addEventListener("input", (event) => {
    const input = event.target;
    if (input.name !== "name")
        return;
    const hadCreateHint = state.pendingCreate !== null;
    state.nameDraft = input.value;
    if (hadCreateHint && state.pendingCreate !== input.value.trim().toLowerCase()) {
        state.pendingCreate = null;
        render();
    }
});
async function start() {
    document.documentElement.classList.toggle("dark", !window.matchMedia("(prefers-color-scheme: light)").matches);
    render();
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local" || !(SYNC_STORAGE_KEY in changes))
            return;
        state.sync = { ...SYNC_OFF, ...changes[SYNC_STORAGE_KEY].newValue };
        render();
    });
    const [linked, notice, sync, mySpaces] = await Promise.all([
        getLinkedSpace(),
        takeNotice(),
        getSync(),
        getMySpaces().then((spaces) => ({ loggedIn: true, spaces }), (err) => ({
            loggedIn: err instanceof ApiError && err.status === 401 ? false : null,
            spaces: [],
        })),
    ]);
    state.loggedIn = mySpaces.loggedIn;
    state.mySpaces = mySpaces.spaces;
    state.message = notice ?? "";
    state.sync = sync;
    loadLatest();
    if (linked) {
        await openMain(linked);
    }
    else {
        state.view = "link";
        render();
    }
}
start();
