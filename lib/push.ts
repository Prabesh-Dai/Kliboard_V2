import "server-only";
import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { CLIPBOARD_PUSH_TTL_SECONDS } from "@/lib/constants";

const VAPID_SUBJECT = "https://www.kliboard.online";
const SEND_TIMEOUT_MS = 5000;
const GONE_STATUS_CODES = [404, 410];

export interface PushDevice {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function getPushKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

export async function signalClipChanged(devices: PushDevice[]) {
  const keys = getPushKeys();
  if (!keys || devices.length === 0) return;

  const gone: string[] = [];
  await Promise.all(
    devices.map(async ({ id, endpoint, p256dh, auth }) => {
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, "clip", {
          TTL: CLIPBOARD_PUSH_TTL_SECONDS,
          urgency: "high",
          topic: "clipboard",
          timeout: SEND_TIMEOUT_MS,
          vapidDetails: { subject: VAPID_SUBJECT, ...keys },
        });
      } catch (err) {
        const status = err instanceof webpush.WebPushError ? err.statusCode : null;
        if (status !== null && GONE_STATUS_CODES.includes(status)) gone.push(id);
        else console.error("Push failed", { device: id, status, reason: (err as Error).message });
      }
    })
  );

  if (gone.length === 0) return;
  const { error } = await createAdminClient().from("clipboard_devices").delete().in("id", gone);
  if (error) console.error("Failed to remove dead push devices", { gone, error });
}
