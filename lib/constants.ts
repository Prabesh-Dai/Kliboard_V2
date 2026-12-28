export const DURATION_OPTIONS = [
  { label: "5 minutes", short: "5m", value: 5 },
  { label: "1 hour", short: "1h", value: 60 },
  { label: "10 hours", short: "10h", value: 600 },
  { label: "1 day", short: "1d", value: 1440 },
  { label: "10 days", short: "10d", value: 14400 },
] as const;

export const ADMIN_DURATION_OPTIONS = [
  ...DURATION_OPTIONS,
  { label: "Unlimited", short: "\u221e", value: 0 },
] as const;

export const DURATION_VALUES: readonly number[] = [
  ...DURATION_OPTIONS.map((d) => d.value),
  0,
];

// Spaces live at the site root, so a space with one of these names would clash with a page or pass for an official one
export const RESERVED_NAMES = [
  "about", "admin", "api", "auth", "dashboard", "icons", "login", "offline", "opengraph-image",
  "register", "share", "space", "spaces", "splash",
  "account", "app", "blog", "changelog", "contact", "docs", "download", "extension", "faq", "feedback",
  "help", "home", "legal", "logout", "new", "pricing", "privacy", "profile", "search", "settings",
  "signin", "sign-in", "signup", "sign-up", "status", "terms", "www",
  "abuse", "billing", "checkout", "kliboard", "official", "password", "payment", "payments",
  "security", "support", "verification", "verify",
];

// These spaces stay at /name: the subdomain is taken or looks like part of the service
export const PATH_ONLY_NAMES = ["assets", "cdn", "email", "ftp", "mail", "secure", "smtp", "stackd", "static"];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_SPACE_STORAGE_BYTES = 50 * 1024 * 1024;
export const MAX_FILES_PER_SPACE = 5;
export const MAX_CONTENT_LENGTH = 50000;
export const SPACE_NAME_MIN = 3;
export const SPACE_NAME_MAX = 24;

export const MAX_ANON_DURATION_MINUTES = 1440;
export const GLOBAL_ANON_SPACE_CAP = 1000;
export const SIGNED_URL_TTL_SECONDS = 3600;
export const ORPHAN_GRACE_MS = 60 * 60 * 1000;

export const MIN_SPACE_PASSWORD_LENGTH = 6;
export const MAX_SPACE_PASSWORD_LENGTH = 128;
export const SPACE_ACCESS_TTL_SECONDS = 12 * 60 * 60;
export const PRIVATE_SPACES_UNAVAILABLE = "Private spaces are unavailable right now. Try again later.";

export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
];

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

export const AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "audio/ogg",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
];

export const VOLUME_STORAGE_KEY = "kliboard-volume";

export const CLIPBOARD_BAR_STORAGE_KEY = "kliboard-clipboard-bar";

export const SHARE_SPACE_DURATION_MINUTES = 60;
export const SHARE_CLAIM_COOKIE = "kliboard-share-claim";

export const MAX_RECORDING_SECONDS = 300;
export const AUDIO_BITRATE_BPS = 64_000;
