# Kliboard v2

Temporary text clipboard web app. Users create named "spaces," paste text, share via space name. Spaces auto-delete after a chosen duration. No login required for basic features.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript 5.x (strict, entire stack)
- **React:** 19.x (Server Components)
- **Server state:** TanStack Query 5.x (caching, optimistic updates)
- **Client state:** Zustand 5.x (theme, notifications)
- **Styling:** Tailwind CSS 4.x (CSS-native config via `@theme` in `globals.css`, no `tailwind.config.ts`)
- **Components:** shadcn/ui (Luma style) built on Radix UI + Tailwind
- **Validation:** Zod 4.x (shared between client and server)
- **Database:** Supabase (PostgreSQL) with JS client v2.x
- **Auth:** Supabase Auth (email/password + OAuth)
- **File storage:** Supabase Storage (direct client uploads)
- **Rate limiting:** Upstash Redis + @upstash/ratelimit
- **Date handling:** date-fns 3.x+
- **Icons:** Lucide React
- **Animation:** Motion (`motion/react`) — for state transitions, exit, and interaction. Above-the-fold entry animations use CSS (see animation rules). Variants in `lib/animations.ts`
- **Deployment:** Vercel (free tier)

## Project Structure

```
app/                  # Next.js App Router pages and API routes
  api/                # Route Handlers (spaces CRUD, files, account clipboard, cron cleanup)
  space/[name]/       # Dynamic space view/edit page
  share/              # Android share target (POST route) + saved/failed screens
  login/              # Auth pages
  register/
  dashboard/          # Authenticated user's space list
components/
  ui/                 # shadcn/ui components
  space/              # Space-specific components (editor, viewer, file upload, etc.)
  layout/             # Navbar, footer, theme toggle
  shared/             # Link detector, recent spaces grid
hooks/                # TanStack Query hooks (use-space, use-auth, use-file-upload)
stores/               # Zustand stores (theme, notifications)
lib/
  brand/              # Icon tile, wordmark, splash device list, vendored brand fonts (next/og)
  supabase/           # Browser + server Supabase clients, middleware helper
  schemas/            # Zod validation schemas (shared client + server)
  types/              # Auto-generated Supabase database types
  rate-limit.ts       # Upstash rate limiter setup
  push.ts             # Web Push signals for clipboard sync
  constants.ts        # Duration options, reserved names, limits
  utils.ts            # Shared utilities
extension/            # Browser extension (popup, background worker, offscreen clipboard page)
supabase/
  migrations/         # SQL migration files
middleware.ts         # Next.js middleware (auth session refresh)
```

## Code Rules

### Never Commit Automatically
Never create git commits unless the user explicitly asks. No auto-commits, no committing as part of tool initialization, no committing after completing a task.

### Minimal Comments
Do not write comments in code unless absolutely necessary. No routine inline comments, no block comments describing obvious logic, no JSDoc on every function, no TODO comments. Only add a comment when the logic is genuinely non-obvious and cannot be clarified through better naming or structure.

### No Empty Catch Blocks
Every `catch` block must handle the error. Options include: logging, rethrowing, returning an error response, or setting error state. An empty `catch {}` or `catch (e) {}` is never acceptable.

### Show Plan Before Implementation
Always present an implementation plan to the user and get approval before making code changes. This applies to new features, refactors, bug fixes, and any non-trivial modifications. The plan should outline which files will be created/modified and what changes will be made.

### Keep CLAUDE.md Current
Treat this file as living documentation. When the user shares a notable rule, convention, anti-pattern, or decision during a session, add it here (or update/remove an outdated entry) so future sessions inherit the lesson. Keep additions terse and in the existing bullet style. Don't only append — prune contradicted or stale rules so this file doesn't enforce old habits.

## Conventions

- **No custom CSS files.** All styling via Tailwind utility classes
- **Dark mode first.** Use Tailwind `dark:` variant, system detection as default
- **Design system:** "The Architectural Shadow" — see `design/DESIGN.md` for full spec. Key rules: no 1px borders for sectioning (use tonal background shifts), no #FFFFFF, no glow/scanline effects, minimum `sm` (0.125rem) border-radius, ambient shadows only
- **Fonts:** Space Grotesk for headings (`font-heading`), Inter for body/UI (`font-sans`), JetBrains Mono for space content textarea (`font-mono`)
- **Brand assets are code, not PNGs.** Icons (`/icons/*`), iOS splash screens (`/splash/*`) and `opengraph-image.tsx` render at build via `next/og` from `lib/brand/`. Brand identity (Gloock wordmark, Nunito Sans tagline, cream `#FEFED5` + teal `#35D0BA` on charcoal; source `design/brand.png`) is for these assets only — the app UI keeps its sage palette and fonts
- **Icon shadows use `filter: blur()` layers, not stacked glyph copies.** Satori clips blurred layers to the tile; `textShadow` leaks outside it, and stacking hundreds of copies cost ~100s of build time
- **On large `next/og` canvases, pre-render filtered elements on their own small canvas** and embed them as a PNG `<img>`. Satori/resvg applies `blur()`/`boxShadow` across the full canvas, not the element: the iPad splash tile took ~4s per image and broke Vercel's 60s static-generation timeout (see `app/splash/[file]/route.tsx`)
- **Lucide in `next/og`:** lucide-react components call hooks Satori can't run. Import `__iconNode` from `lucide-react/dist/esm/icons/<name>.js` and render it with `LucideIcon` from `lib/brand/lucide-icon.tsx`
- **Bump `VERSION` in `public/sw.js`** when precached assets (icons, offline page, manifest) change, or installed PWAs keep the old ones
- **Stale `globals.css` in dev.** If new theme tokens don't apply (e.g. `ring-panel-edge` renders white), the running Turbopack dev server is serving an old stylesheet: make a real edit to `app/globals.css` or restart it
- **Copy reads human, not AI.** No em dashes anywhere user-facing (UI, toasts, metadata/OG). Short plain sentences, sentence case, no marketing triplets ("no signup, no tracking"), no "instantly"/"seamlessly"
- **Dialogs: one obvious next step.** Minimal text, single primary action, close via X/Esc. Inputs inside dialogs need `bg-surface-container-low` (dialog surface is `-high`, same as the default input). Password fields use `PasswordInput` (show/hide toggle, no confirm field)
- **Never show `res.statusText` to users.** It's empty over HTTP/2 (Vercel), which made failures silent. Build fetch errors with `toSpaceError(res, fallback)` from `hooks/use-space.ts`
- **Toast notifications:** Use Sonner (shadcn/ui integration), not custom components
- **Icons:** Use Lucide React, not hand-rolled SVGs
- **Loading states:** Use shadcn/ui Skeleton components, not "Loading..." text
- **Async feedback is mandatory.** Every user-triggered async action (save, upload, delete, fetch-to-update) must show progress: a determinate progress bar when measurable (uploads, batch ops), an inline spinner or disabled button state otherwise. No silent in-flight operations
- **Size follows importance.** Save/Update is the primary action on the space page; secondary actions (Copy, Paste) stay visibly smaller and tonal, never taller than the primary
- **Space header alignment.** Below `sm` the access label gets its own row and the time box is a single line the same height as the space name (no caption, smaller clock icon). From `sm` up the time box keeps its two-line height and is bottom-aligned with the space name
- **No dot/pip decorators in front of labels** (status labels, banners, badges)
- **No tinted pill badges** (e.g. a faded "Last used" chip). Use a plain uppercase section label above the element, like "recently visited"
- **Cards navigate on tap anywhere.** No separate arrow/open button inside a clickable card; use a stretched `absolute inset-0` link and put inner buttons in a `relative` wrapper
- **One card look on every page.** Panels and cards are `bg-surface-container ring-1 ring-panel-edge` (hover `bg-surface-container-high`); don't restyle per page. Only exception: the desktop drag-and-drop upload area keeps `bg-surface-container-low` with its dashed border
- **Copy/Paste placement.** Below `md` they live in the pinned bottom pill (`ClipboardBar`); from `md` up they are text buttons in the note header, never a floating pill. The pill uses a brighter surface with a faint sage ring and grey icons (coloured icons were too much), has no scrim, and hides itself while it would sit over the Save/Update button. Paste replaces the note and saves with an Undo toast; on an unsaved new space it only fills the note. Paste and Undo show the same `animate-wash` highlight as a refresh. Where the viewer can't edit, Paste stays visible but dimmed with a lock icon, and tapping it shows a toast ("Log in to paste into this space" with a Log in action, or "This space is locked by its owner"). Copy copies the note text; only when a space has no text does it copy the first image instead (`copyImageToClipboard`, always as PNG). Each image file also has "Copy image" in its menu. Never put text and an image on the clipboard together: the receiving app picks one unpredictably
- **No polling.** Space content refetches when the tab/app becomes visible again (at most every 10s, see `useSpace`) and via the manual Sync button; no `refetchInterval`. Never overwrite unsaved edits: show "Newer clip available" with Load / Keep mine
- **Last-used card is phone only.** It shows on home below `md` and is hidden from `md` up (it looked wrong on desktop). The space is remembered per device in localStorage (`stores/last-space-store.ts`); a pre-paint script in `app/layout.tsx` sets `has-last-space` on `<html>` so the card's slot is reserved before hydration
- **Browser extension** lives in `extension/` (Chrome and Edge; no Safari, Firefox later). TypeScript compiled with plain `tsc`, no bundler, so imports end in `.js`; styles are Tailwind through PostCSS and import `app/globals.css`, so popup markup uses the app's utility classes and tokens. `extension/build.mjs` writes `extension/dist` (load that folder unpacked) and generates `src/generated/` (Lucide icon markup, base URL). The folder is excluded from the root `tsconfig.json`
- **Extension clipboard access in the background** goes through the offscreen document with `document.execCommand("paste" / "copy")`. The async Clipboard API fails there ("Document is not focused"); it only works in the popup
- **The extension has no login of its own.** It calls the site's API with `credentials: "include"` and a host permission, so it acts as whoever is logged in to Kliboard in that browser. `/api/spaces/mine` lists that person's spaces (never private text); `is_owner` on the space response tells it when it may renew the expiry
- **Account clipboard.** One latest clip per user (`/api/clipboard`), no history, encrypted with `SPACE_CONTENT_KEY`, wiped after 1 day (on read and by the daily cron). Push subscriptions live in `clipboard_devices`. The extension sends its device id on every clip call and the server answers 409 if it isn't that user's, so sync can't follow a different login. Text only for now
- **Extension clipboard sync** is off until the user turns it on. The offscreen page checks the local clipboard every second; that is not server polling, the server is never polled. Never send what was already on the clipboard when watching starts, and never let a synced clip replace a newer local copy. Sync runs only while a Chrome window is open: don't add the `background` permission
- **Web Push** needs `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` in `.env.local` and Vercel. The extension fetches the public key from the server. A push carries no clip text, only a signal; the receiver downloads the latest
- **New tables need explicit grants** (`grant ... to service_role`). Supabase no longer exposes new public tables to its API automatically
- **Android share target.** `app/share/route.ts` (POST) creates a public 1-hour space through `createSpaceRecord` (`lib/spaces/create-space.ts`, shared with `/api/spaces`) and redirects to `/share/saved/[name]`; names come from `lib/share-name.ts`
- **Lazy deletion** as primary expiration strategy, Vercel Cron as backup
- **File uploads** go directly from client to Supabase Storage (bypasses Vercel 4.5MB limit)
- **Auth is optional.** All space CRUD works without login
- **Two independent gates per space.** `is_private` gates *reading*, `is_locked` gates *writing*. Don't conflate them
- **Private spaces** are password-shared: owner sets a password (bcrypt in `password_hash`), readers POST it to `/api/spaces/[name]/access` and get an HttpOnly access-grant cookie. The grant HMAC is bound to `password_hash`, so rotating or clearing the password revokes every outstanding grant. Requires `SPACE_ACCESS_SECRET` (≥32 chars) in every Vercel environment, not just `.env.local`; routes check `isSpaceAccessConfigured()` and refuse to unlock or make spaces private without it
- **Private space text is encrypted at rest** (AES-256-GCM, `lib/content-crypto.ts`, `v1:` prefix). Encrypt on write with `storedContent()`, decrypt with `readableContent()` in every route that returns a space row, and never read private `content` straight from Supabase in the browser. Requires `SPACE_CONTENT_KEY` (base64, 32 bytes), identical in `.env.local` and every Vercel env because they share one database; losing it makes private text unrecoverable. Files are not encrypted (they upload straight to Storage). Legacy plaintext private content is read as-is and encrypted on next save
- **No superadmin bypass on private spaces.** Only the owner or a password-holder can read/write; superadmins can still delete (DELETE route, admin bulk delete) but never see private content (admin list blanks it) and can't change visibility
- **A 403 with `requires_password` from any space call invalidates the space query** so an open tab drops to the password gate after a password change
- **Authorize private spaces in the route, not via RLS.** Password-holders aren't authenticated as the owner, so RLS can't see them — routes read the space with the admin client and call `hasSpaceAccess()` from `lib/space-authz.ts`. Gate every read/write path that touches space content or files
- **Never return `password_hash` or `claim_token_hash`** in an API response; destructure them out
- **Space names:** letters and hyphens, 3-24 chars, start/end with letter, lowercase on server
- **Duration values in minutes:** 5, 60, 600, 1440, 14400
- **Supabase publishable key** (not legacy anon key): `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- **Animation rules:**
  - Use `motion/react` (`AnimatePresence` + `motion.*`) for state changes, exit animations, list reorder, layout morphs, and gestures. Use CSS for hover/focus and for one-shot entry/mount animations on above-the-fold (LCP) content — never gate the first paint on JS. Motion's `initial="hidden"` SSRs `opacity:0`, which delays LCP until hydration; a CSS entry animation plays at first paint instead. Reuse `.animate-enter` (+ `animate-enter-1/2/3` stagger) from `globals.css`.
  - Shared variants and timing live in `lib/animations.ts` — import them, don't redefine. Default duration 150–250ms, ease `[0.22, 1, 0.36, 1]`
  - Always wrap dynamic lists in `<AnimatePresence>` so removals animate
  - `layout` prop only for genuine position morphs (e.g. file pending↔stored, list reorder). Avoid blanket use — perf cost
  - Always honor `useReducedMotion()` (disable `layout`, skip non-essential motion)
  - Don't animate: theme toggle, Radix/Base UI components (already animated), skeletons. Content that changes on refresh gets only the `animate-wash` highlight on the lines that changed (`ChangeWash`)

## What NOT to Use

- Prisma (cold start overhead in serverless)
- Socket.IO / WebSockets (incompatible with serverless)
- Separate backend (Express, Hono)
- Monorepo / Turborepo
- Docker Compose for local dev (use Supabase CLI)
- SCSS or custom CSS files
- Manual fetch + useState patterns (use TanStack Query)
- Custom notification components (use Sonner)

## Commands

```bash
npm run dev          # Start dev server (Turbopack, port 3000)
npm run build        # Production build
npm run lint         # ESLint
npm run dev:extension    # Build the browser extension against localhost into extension/dist
npm run build:extension  # Build the browser extension against production
npx tsc --noEmit     # Type-check
supabase start       # Local Supabase stack
supabase db push     # Apply migrations
supabase gen types typescript --local > lib/types/database.types.ts  # Regen types
npx shadcn@latest add <component>  # Add shadcn/ui component
```
