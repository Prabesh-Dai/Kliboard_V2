export interface Space {
  id: string;
  name: string;
  content: string;
  is_private: boolean;
  is_locked: boolean;
  duration: number;
  expires_at: string;
  updated_at: string;
  owner_id: string | null;
  file_count?: number;
  is_owner?: boolean;
}

export interface OwnedSpace {
  id: string;
  name: string;
  preview: string;
  is_private: boolean;
  file_count: number;
  updated_at: string;
}

export interface Clip {
  id: string;
  text: string;
  at: number;
  source: "sent" | "received";
}

export interface SyncState {
  enabled: boolean;
  deviceId: string | null;
  problem: "logged-out" | "error" | null;
  message: string;
}

export interface SyncedClip {
  content: string;
  updated_at: string;
  age_seconds: number;
  own: boolean;
}

export type OffscreenRequest =
  | { target: "offscreen"; type: "read-clipboard" }
  | { target: "offscreen"; type: "write-clipboard"; text: string }
  | { target: "offscreen"; type: "apply-remote"; text: string }
  | { target: "offscreen"; type: "watch-start" };

export type BackgroundRequest =
  | { target: "background"; type: "clipboard-changed"; text: string }
  | { target: "background"; type: "set-sync"; enabled: boolean }
  | { target: "background"; type: "copy-latest"; text: string };

export type BackgroundResponse =
  | { ok: true }
  | { ok: false; message: string; loggedOut: boolean };

export type SendOutcome =
  | { ok: true }
  | { ok: false; message: string };
