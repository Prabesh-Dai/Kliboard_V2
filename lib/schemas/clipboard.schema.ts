import { z } from "zod";
import { MAX_CONTENT_LENGTH } from "@/lib/constants";

// The server sends requests to whatever endpoint is stored here, so only real push services pass.
const PUSH_SERVICE_HOSTS = /^(fcm\.googleapis\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export const deviceIdSchema = z.uuid();

export const saveClipSchema = z.object({
  content: z.string().min(1).max(MAX_CONTENT_LENGTH, "Content too long"),
  device_id: deviceIdSchema.optional(),
});

export const registerDeviceSchema = z.object({
  endpoint: z.url({ protocol: /^https$/, hostname: PUSH_SERVICE_HOSTS }).max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});
