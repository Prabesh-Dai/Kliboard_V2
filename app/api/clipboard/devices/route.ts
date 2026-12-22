import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deviceIdSchema, registerDeviceSchema } from "@/lib/schemas/clipboard.schema";
import { clipboardReadRateLimiter } from "@/lib/rate-limit";
import { getPushKeys } from "@/lib/push";
import { CLIPBOARD_UNAVAILABLE, MAX_CLIPBOARD_DEVICES } from "@/lib/constants";

async function authorize() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      denied: NextResponse.json(
        { error: "Log in to Kliboard to sync your clipboard" },
        { status: 401 }
      ),
    };
  }

  const { success } = await clipboardReadRateLimiter.limit(user.id);
  if (!success) {
    return { denied: NextResponse.json({ error: "Too many requests" }, { status: 429 }) };
  }

  return { userId: user.id };
}

export async function GET() {
  const { denied } = await authorize();
  if (denied) return denied;

  const keys = getPushKeys();
  if (!keys) {
    console.error("VAPID keys are not configured; clipboard sync can't be turned on");
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 503 });
  }

  return NextResponse.json({ public_key: keys.publicKey });
}

export async function POST(request: Request) {
  const { denied, userId } = await authorize();
  if (denied) return denied;

  const parsed = registerDeviceSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { endpoint, keys } = parsed.data;
  const admin = createAdminClient();

  const { data: device, error } = await admin
    .from("clipboard_devices")
    .upsert(
      { user_id: userId, endpoint, ...keys, updated_at: new Date().toISOString() },
      { onConflict: "endpoint" }
    )
    .select("id")
    .single();

  if (error) {
    console.error("Failed to register clipboard device", error);
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
  }

  const { data: surplus } = await admin
    .from("clipboard_devices")
    .select("id")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .range(MAX_CLIPBOARD_DEVICES, MAX_CLIPBOARD_DEVICES * 2);

  if (surplus?.length) {
    const { error: trimError } = await admin
      .from("clipboard_devices")
      .delete()
      .in("id", surplus.map((d) => d.id));
    if (trimError) console.error("Failed to remove old clipboard devices", trimError);
  }

  return NextResponse.json({ id: device.id });
}

export async function DELETE(request: Request) {
  const { denied, userId } = await authorize();
  if (denied) return denied;

  const id = deviceIdSchema.safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return NextResponse.json({ error: "Validation failed" }, { status: 400 });

  const { error } = await createAdminClient()
    .from("clipboard_devices")
    .delete()
    .eq("id", id.data)
    .eq("user_id", userId);

  if (error) {
    console.error("Failed to remove clipboard device", error);
    return NextResponse.json({ error: CLIPBOARD_UNAVAILABLE }, { status: 500 });
  }

  return NextResponse.json({ removed: true });
}
