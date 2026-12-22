import { NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deviceIdSchema, saveClipSchema } from "@/lib/schemas/clipboard.schema";
import {
  clipboardDailyRateLimiter,
  clipboardReadRateLimiter,
  clipboardSaveRateLimiter,
} from "@/lib/rate-limit";
import { decryptContent, encryptContent, isContentEncryptionConfigured } from "@/lib/content-crypto";
import { signalClipChanged } from "@/lib/push";
import { CLIPBOARD_TTL_MS, CLIPBOARD_UNAVAILABLE } from "@/lib/constants";

const LOG_IN = "Log in to Kliboard to sync your clipboard";
const NOT_LINKED = "This computer isn't linked to this account";

async function getUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function GET(request: Request) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: LOG_IN }, { status: 401 });

  const { success } = await clipboardReadRateLimiter.limit(userId);
  if (!success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const requestedDevice = new URL(request.url).searchParams.get("device");
  const device = deviceIdSchema.nullable().safeParse(requestedDevice);
  if (!device.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  const deviceId = device.data;

  const admin = createAdminClient();

  if (deviceId) {
    const { data, error } = await admin
      .from("clipboard_devices")
      .select("id")
      .eq("id", deviceId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      console.error("Failed to check clipboard device", error);
      return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
    }
    if (!data) return NextResponse.json({ error: NOT_LINKED }, { status: 409 });
  }

  const { data: clip, error } = await admin
    .from("clipboards")
    .select("content, updated_at, updated_by")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("Failed to read clipboard", error);
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
  }
  if (!clip) return NextResponse.json({ clip: null });

  const ageMs = Date.now() - new Date(clip.updated_at).getTime();
  if (ageMs > CLIPBOARD_TTL_MS) {
    const { error: deleteError } = await admin
      .from("clipboards")
      .delete()
      .eq("user_id", userId)
      .eq("updated_at", clip.updated_at);
    if (deleteError) console.error("Failed to wipe old clipboard", deleteError);
    return NextResponse.json({ clip: null });
  }

  let content: string;
  try {
    content = decryptContent(clip.content);
  } catch (err) {
    console.error("Failed to decrypt clipboard", err);
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
  }

  return NextResponse.json({
    clip: {
      content,
      updated_at: clip.updated_at,
      age_seconds: Math.max(0, Math.round(ageMs / 1000)),
      own: deviceId !== null && clip.updated_by === deviceId,
    },
  });
}

export async function PUT(request: Request) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: LOG_IN }, { status: 401 });

  const hourly = await clipboardSaveRateLimiter.limit(userId);
  const daily = hourly.success ? await clipboardDailyRateLimiter.limit(userId) : hourly;
  if (!daily.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const parsed = saveClipSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (!isContentEncryptionConfigured()) {
    console.error("SPACE_CONTENT_KEY is not configured; refusing to save the clipboard");
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 503 });
  }

  const { content, device_id: deviceId } = parsed.data;
  const admin = createAdminClient();

  const { data: devices, error: devicesError } = await admin
    .from("clipboard_devices")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);

  if (devicesError) {
    console.error("Failed to list clipboard devices", devicesError);
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
  }
  if (deviceId && !devices.some((d) => d.id === deviceId)) {
    return NextResponse.json({ error: NOT_LINKED }, { status: 409 });
  }

  const updatedAt = new Date().toISOString();
  const { error } = await admin.from("clipboards").upsert({
    user_id: userId,
    content: encryptContent(content),
    updated_by: deviceId ?? null,
    updated_at: updatedAt,
  });

  if (error) {
    console.error("Failed to save clipboard", error);
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
  }

  after(() => signalClipChanged(devices.filter((d) => d.id !== deviceId)));

  return NextResponse.json({ updated_at: updatedAt });
}
