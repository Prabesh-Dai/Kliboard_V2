import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createSpaceSchema } from "@/lib/schemas/space.schema";
import { writeRateLimiter } from "@/lib/rate-limit";
import { createSpaceRecord } from "@/lib/spaces/create-space";

export async function POST(request: Request) {
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for") ?? "anonymous";
  const { success } = await writeRateLimiter.limit(ip);

  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await request.json();
  const parsed = createSpaceSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const result = await createSpaceRecord(parsed.data, ip);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, requires_sign_in: result.requiresSignIn },
      { status: result.status }
    );
  }

  return NextResponse.json(
    result.claimToken ? { ...result.space, claim_token: result.claimToken } : result.space,
    { status: 201 }
  );
}
