import { BASE_URL } from "./generated/env.js";
import type { OwnedSpace, Space, SyncedClip } from "./types.js";

export const MAX_CONTENT_LENGTH = 50_000;
const NEW_SPACE_DURATION_MINUTES = 14_400;
const REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly requiresPassword = false
  ) {
    super(message);
  }
}

async function request<T>(path: string, fallback: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      credentials: "include",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
    });
  } catch (err) {
    console.error("Kliboard request failed", path, err);
    throw new ApiError("Can't reach Kliboard. Check your connection", 0);
  }

  if (!res.ok) {
    const data = await res.json().catch((parseError: unknown) => {
      console.error("Non-JSON error response", res.status, parseError);
      return {};
    });
    throw new ApiError(
      typeof data.error === "string" && data.error ? data.error : fallback,
      res.status,
      Boolean(data.requires_password)
    );
  }

  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export function getSpace(name: string) {
  return request<Space>(`/api/spaces/${encodeURIComponent(name)}`, "Couldn't load this space");
}

export function createSpace(name: string) {
  return request<Space>(
    "/api/spaces",
    "Couldn't create this space",
    json("POST", { name, content: "", duration: NEW_SPACE_DURATION_MINUTES })
  );
}

export function sendText(space: Pick<Space, "name" | "duration" | "is_owner">, content: string) {
  const renewsExpiry = Boolean(space.is_owner) && space.duration > 0;
  return request<Space>(
    `/api/spaces/${encodeURIComponent(space.name)}`,
    "Couldn't send",
    json("PATCH", renewsExpiry ? { content, duration: space.duration } : { content })
  );
}

export function getMySpaces() {
  return request<OwnedSpace[]>("/api/spaces/mine", "Couldn't load your spaces");
}

export function getPushKey() {
  return request<{ public_key: string }>("/api/clipboard/devices", "Couldn't turn on sync");
}

export function registerDevice(subscription: PushSubscriptionJSON) {
  return request<{ id: string }>(
    "/api/clipboard/devices",
    "Couldn't turn on sync",
    json("POST", subscription)
  );
}

export function removeDevice(deviceId: string) {
  return request<{ removed: boolean }>(
    `/api/clipboard/devices?id=${encodeURIComponent(deviceId)}`,
    "Couldn't remove this computer",
    { method: "DELETE" }
  );
}

export function saveClip(content: string, deviceId: string) {
  return request<{ updated_at: string }>(
    "/api/clipboard",
    "Couldn't sync that copy",
    json("PUT", { content, device_id: deviceId })
  );
}

export function getClip(deviceId: string) {
  return request<{ clip: SyncedClip | null }>(
    `/api/clipboard?device=${encodeURIComponent(deviceId)}`,
    "Couldn't get your latest copy"
  );
}

export const spaceUrl = (name: string) => `${BASE_URL}/space/${encodeURIComponent(name)}`;
export const loginUrl = () => `${BASE_URL}/login`;
