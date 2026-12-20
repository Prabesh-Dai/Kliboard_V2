import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createSpaceSchema } from "@/lib/schemas/space.schema";
import { writeRateLimiter } from "@/lib/rate-limit";
import { createSpaceRecord } from "@/lib/spaces/create-space";
import { buildShareContent, buildShareSpaceName } from "@/lib/share-name";
import { SHARE_CLAIM_COOKIE, SHARE_SPACE_DURATION_MINUTES } from "@/lib/constants";

const MAX_NAME_ATTEMPTS = 3;
const CLAIM_COOKIE_MAX_AGE_SECONDS = 300;

type FailureReason = "rate" | "limit" | "capacity" | "empty" | "error";

function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, request.url), { status: 303 });
}

function fail(request: Request, reason: FailureReason) {
  return redirectTo(request, `/share/failed?reason=${reason}`);
}

function reasonForStatus(status: number): FailureReason {
  if (status === 429) return "limit";
  if (status === 503) return "capacity";
  return "error";
}

function readField(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export function GET(request: Request) {
  return redirectTo(request, "/");
}

export async function POST(request: Request) {
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for") ?? "anonymous";
  const { success } = await writeRateLimiter.limit(ip);

  if (!success) return fail(request, "rate");

  let form: FormData;
  try {
    form = await request.formData();
  } catch (err) {
    console.error("Share target sent an unreadable body", err);
    return fail(request, "empty");
  }

  const shared = {
    title: readField(form, "title"),
    text: readField(form, "text"),
    url: readField(form, "url"),
  };
  const content = buildShareContent(shared);

  if (!content) return fail(request, "empty");

  for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt++) {
    const parsed = createSpaceSchema.safeParse({
      name: buildShareSpaceName(shared),
      content,
      duration: SHARE_SPACE_DURATION_MINUTES,
    });

    if (!parsed.success) {
      console.error("Share target produced an invalid space", parsed.error.issues);
      return fail(request, "error");
    }

    const result = await createSpaceRecord(parsed.data, ip);

    if (result.ok) {
      const response = redirectTo(request, `/share/saved/${result.space.name}`);
      if (result.claimToken) {
        response.cookies.set(
          SHARE_CLAIM_COOKIE,
          JSON.stringify({ name: result.space.name, token: result.claimToken }),
          {
            path: "/share",
            maxAge: CLAIM_COOKIE_MAX_AGE_SECONDS,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
          }
        );
      }
      return response;
    }

    if (result.status !== 409) {
      console.error("Share target could not create a space", result.error);
      return fail(request, reasonForStatus(result.status));
    }
  }

  return fail(request, "error");
}
