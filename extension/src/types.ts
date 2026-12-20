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

export type OffscreenRequest =
  | { target: "offscreen"; type: "read-clipboard" }
  | { target: "offscreen"; type: "write-clipboard"; text: string };

export type SendOutcome =
  | { ok: true }
  | { ok: false; message: string };
