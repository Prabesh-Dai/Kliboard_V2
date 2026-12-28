import { NextResponse, type NextRequest } from "next/server";
import { MAIN_ORIGIN, getSubdomain, hasOwnSubdomain, spaceUrl } from "@/lib/subdomain";
import { updateSession } from "@/lib/supabase/middleware";

const SERVED_ON_EVERY_HOST = /^\/(api\/|_next\/|__next)|\./;

export async function middleware(request: NextRequest) {
  const subdomain = getSubdomain(request.headers.get("host"));
  if (subdomain === null) return updateSession(request);

  const { pathname, search } = request.nextUrl;
  const toMainSite = () => NextResponse.redirect(`${MAIN_ORIGIN}${pathname}${search}`);

  if (!hasOwnSubdomain(subdomain)) return toMainSite();
  if (SERVED_ON_EVERY_HOST.test(pathname)) return updateSession(request);
  if (pathname === "/") {
    return updateSession(request, new URL(`/${subdomain}${search}`, request.url));
  }
  if (pathname.toLowerCase() === `/${subdomain}`) {
    return NextResponse.redirect(`${spaceUrl(subdomain, "")}/${search}`);
  }
  return toMainSite();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|splash/|opengraph-image).*)"],
};
