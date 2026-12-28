import { PATH_ONLY_NAMES } from "@/lib/constants";
import { spaceNameSchema } from "@/lib/schemas/space.schema";

export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.toLowerCase() ?? "";

const IS_LOCAL = ROOT_DOMAIN.startsWith("localhost");
const PROTOCOL = IS_LOCAL ? "http" : "https";

export const MAIN_ORIGIN = `${PROTOCOL}://${IS_LOCAL ? "" : "www."}${ROOT_DOMAIN}`;

// The separate cookie name stops an older cookie tied to www from shadowing the shared one
export const AUTH_COOKIE_OPTIONS =
  ROOT_DOMAIN && !IS_LOCAL
    ? { name: "kliboard-auth", domain: `.${ROOT_DOMAIN}` }
    : undefined;

export function getSubdomain(host: string | null): string | null {
  if (!ROOT_DOMAIN || !host) return null;
  const suffix = `.${ROOT_DOMAIN}`;
  const value = host.toLowerCase();
  if (!value.endsWith(suffix)) return null;
  const label = value.slice(0, -suffix.length);
  return label === "www" ? null : label;
}

export function hasOwnSubdomain(name: string): boolean {
  const label = name.toLowerCase();
  return (
    Boolean(ROOT_DOMAIN) &&
    !label.startsWith("xn--") &&
    !PATH_ONLY_NAMES.includes(label) &&
    spaceNameSchema.safeParse(label).success
  );
}

export function spaceUrl(name: string, origin: string): string {
  return hasOwnSubdomain(name)
    ? `${PROTOCOL}://${name.toLowerCase()}.${ROOT_DOMAIN}`
    : `${origin}/${name}`;
}
