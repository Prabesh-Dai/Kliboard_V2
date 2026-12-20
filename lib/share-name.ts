import { MAX_CONTENT_LENGTH, SPACE_NAME_MAX, SPACE_NAME_MIN } from "@/lib/constants";

export interface SharedPayload {
  title: string;
  text: string;
  url: string;
}

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/i;
const SUFFIX_LENGTH = 4;
const BASE_MAX_LENGTH = SPACE_NAME_MAX - SUFFIX_LENGTH - 1;
const FALLBACK_BASE = "shared";

function findHostname({ title, text, url }: SharedPayload): string | null {
  const candidate =
    url.trim() || text.match(URL_PATTERN)?.[0] || title.match(URL_PATTERN)?.[0];
  if (!candidate) return null;
  try {
    return new URL(candidate).hostname.replace(/^www\./, "");
  } catch (err) {
    console.warn("Shared link could not be parsed", err);
    return null;
  }
}

function slugify(value: string): string {
  const segments = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((segment) => segment.length > 1);

  let slug = "";
  for (const segment of segments) {
    const next = slug ? `${slug}-${segment}` : segment;
    if (next.length > BASE_MAX_LENGTH) break;
    slug = next;
  }

  if (!slug && segments[0]) slug = segments[0].slice(0, BASE_MAX_LENGTH);
  return slug;
}

function randomLetters(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => String.fromCharCode(97 + (byte % 26))).join("");
}

export function buildShareSpaceName(payload: SharedPayload): string {
  const hostname = findHostname(payload);
  const withoutLinks = (value: string) => value.replace(new RegExp(URL_PATTERN, "gi"), " ");
  const base =
    [hostname ?? "", withoutLinks(payload.title), withoutLinks(payload.text)]
      .map(slugify)
      .find((slug) => slug.length >= SPACE_NAME_MIN) ?? FALLBACK_BASE;
  return `${base}-${randomLetters(SUFFIX_LENGTH)}`;
}

export function buildShareContent({ title, text, url }: SharedPayload): string {
  const parts: string[] = [];
  for (const part of [title, text, url]) {
    const value = part.trim();
    if (!value) continue;
    if (parts.some((existing) => existing.includes(value))) continue;
    parts.push(value);
  }
  return parts.join("\n").slice(0, MAX_CONTENT_LENGTH);
}
