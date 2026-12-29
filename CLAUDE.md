# Kliboard v2

Temporary text clipboard web app. Users create named "spaces," paste text, share via space name. Spaces auto-delete after a chosen duration. No login required for basic features.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Language:** TypeScript 5.x (strict, entire stack)
- **React:** 19.x (Server Components)
- **Server state:** TanStack Query 5.x (caching, polling every 5s, optimistic updates)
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
- **Note editor:** CodeMirror 6 with `@lezer/markdown` (loaded on demand, see `lib/note-editor/`)
- **Animation:** Motion (`motion/react`) — for state transitions, exit, and interaction. Above-the-fold entry animations use CSS (see animation rules). Variants in `lib/animations.ts`
- **Deployment:** Vercel (free tier)

## Project Structure

```
app/                  # Next.js App Router pages and API routes
  api/                # Route Handlers (spaces CRUD, files, cron cleanup)
  [name]/             # Space view/edit page, served at the site root (/masu)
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
  note-editor/        # Live markdown formatting and the table grid for CodeMirror
  rate-limit.ts       # Upstash rate limiter setup
  constants.ts        # Duration options, reserved names, limits
  utils.ts            # Shared utilities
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
- **A `@custom-variant` with a comma needs the block form** (`@media a, b { @slot; }`). The one-line `(...)` form splits on the comma and breaks the whole stylesheet, and type-check and lint don't notice
- **Copy reads human, not AI.** No em dashes anywhere user-facing (UI, toasts, metadata/OG). Short plain sentences, sentence case, no marketing triplets ("no signup, no tracking"), no "instantly"/"seamlessly"
- **Dialogs: one obvious next step.** Minimal text, single primary action, close via X/Esc. Inputs inside dialogs need `bg-surface-container-low` (dialog surface is `-high`, same as the default input). Password fields use `PasswordInput` (show/hide toggle, no confirm field)
- **Never show `res.statusText` to users.** It's empty over HTTP/2 (Vercel), which made failures silent. Build fetch errors with `toSpaceError(res, fallback)` from `hooks/use-space.ts`
- **Toast notifications:** Use Sonner (shadcn/ui integration), not custom components
- **Icons:** Use Lucide React, not hand-rolled SVGs
- **Loading states:** Use shadcn/ui Skeleton components, not "Loading..." text
- **Async feedback is mandatory.** Every user-triggered async action (save, upload, delete, fetch-to-update) must show progress: a determinate progress bar when measurable (uploads, batch ops), an inline spinner or disabled button state otherwise. No silent in-flight operations
- **Size follows importance.** Save/Update is the primary action on the space page; secondary actions (Copy, Paste) stay visibly smaller and tonal, never taller than the primary
- **Space header alignment.** Below `sm` the access label gets its own row and the time box is the same height as the space name. From `sm` up it is 52px, exactly the 16px label row plus the 36px name, so the label sits close to the name and both ends line up with the box
- **No dot/pip decorators in front of labels** (status labels, banners, badges)
- **No tinted pill badges** (e.g. a faded "Last used" chip). Use a plain uppercase section label above the element, like "recently visited"
- **Cards navigate on tap anywhere.** No separate arrow/open button inside a clickable card; use a stretched `absolute inset-0` link and put inner buttons in a `relative` wrapper
- **One card look on every page.** Panels and cards are `bg-surface-container ring-1 ring-panel-edge` (hover `bg-surface-container-high`); don't restyle per page. Only exception: the desktop drag-and-drop upload area keeps `bg-surface-container-low` with its dashed border
- **Copy/Paste placement.** Below `md` they live in the pinned bottom pill (`ClipboardBar`); from `md` up they are text buttons in the note header, never a floating pill. The pill floats (attaching it to the bottom edge was rejected) and has a handle between Copy and Paste: drag down or tap to fold it into just the handle, drag up or tap to open. The choice is remembered per device (`stores/clipboard-bar-store.ts`). On arrival it waits until the page has faded in, starts as the handle and expands, unless it was left folded. After 3s it folds and reopens once as a hint, on three visits at most and never again once the handle is used. It never stays folded by itself, because Copy must be one tap. It uses a brighter surface with no border or ring and grey icons (coloured icons were too much), has no scrim, and hides itself while it would sit over the Save/Update button. Paste replaces the note and saves with an Undo toast; on an unsaved new space it only fills the note. Paste and Undo show the same `animate-wash` highlight as a refresh, and Paste only appears where the viewer can edit. Copy copies the note text; only when a space has no text does it copy the first image instead (`copyImageToClipboard`, always as PNG). Each image file also has "Copy image" in its menu. Never put text and an image on the clipboard together: the receiving app picks one unpredictably
- **Live markdown editor.** Anyone who can edit gets `NoteEditor`; readers get `MarkdownRenderer`; the plain textarea is only for plain read-only notes or if the editor fails to load. The note is always the plain markdown string and formatting is decoration over it, so save, copy and sync never see anything else. Formatting is on only when `hasMarkdown` matches. Symbols are hidden except around the cursor, and slide open and shut in 90ms (160ms felt slow). Tables are always a grid edited cell by cell; "Raw text" in the note menu is the way to add or remove columns. There is no preview window, since the note is always formatted; the .md and .pdf downloads sit in the note menu. Don't add `@codemirror/lang-markdown`, it pulls in HTML, CSS and JS parsers (176 KB instead of 103 KB)
- **Save button.** `SaveButton` rests as a small dim cloud with a tick and opens into a grey pill with a word ("Update", "Save space") only when there is something to save. The icon is a plain cloud until the note is stored, then the cloud with a tick; an up arrow and a bare tick were both rejected. Saving and upload progress run as a ring around the icon, "Saved" shows for about a second, then it folds. The icon never moves, only the left edge does. Locked, claim and delete are states of the same button, never an overlay on top of it
- **Login prompts always link to `/login`.** Any text or toast that asks people to sign in must be tappable. With unsaved text on the page it opens in a new tab, so nothing is lost; the first tab picks up the login by itself. API errors that signing in would solve set `requires_sign_in`, and the toast then gets a "Sign in" action
- **Copy link and access menu on phones.** Below `md` the link is its own full-width row under the space name (`CopyLinkRow`), because nobody noticed the icon. New spaces show the row too, with the button disabled, so saving never shifts the page. Access menu rows are at least 44px with a short explanation each. From `md` up both keep the small desktop look
- **Duration box.** Closed, it is a small copy of the slider: the value in a grey knob and the clock beside it, in one dark groove. No caption or divider (a grey word next to the knob looked out of place). People who can't change it see plain text without knob or clock. Tapping it unfolds `DurationPanel` over the box itself (a popover, so nothing on the page moves) with a slider: dark groove, grey knob, green text, no coloured fill. The knob stays inside the groove and every gap is 16px. The end time stands alone on the right, without "Deletes". Until the slider is touched it shows the space's real expiry, after that now plus the choice. It stays open after a pick, and one tap on Update both closes it and saves. The title keeps the box's text until the slider is touched. Every part of the box travels to its own place in the panel and back: one value, `--fold` (1 closed, 0 open), drives them all, and `setFoldStart` (`lib/duration-fold.ts`) measures where they start. The panel never fades as a whole; its first and last frame look exactly like the box
- **Don't rotate small SVG parts with CSS.** Firefox rotates a tiny bitmap of them and the edges turn jagged (browser test screenshots don't show it). Move the coordinates instead, as `AnimatedClock` does; it follows the real seconds so every clock on the page points the same way. Its view is shifted so the ring, not the whole outline, sits in the middle
- **Buttons need an `active:` style.** Phones have no hover and the tap highlight is off, so a tap otherwise shows nothing. Copy confirms on the button itself ("Copied", via `useCopied`), not with a toast or header text
- **No polling.** Space content refetches when the tab/app becomes visible again (at most every 10s, see `useSpace`) and via the manual Sync button; no `refetchInterval`. Never overwrite unsaved edits: show "Newer clip available" with Load / Keep mine
- **No last-used card on home.** It was phone only and got removed on purpose, along with remembering the last opened space. Home shows the same "recently visited" grid on every device
- **Android share target.** `app/share/route.ts` (POST) creates a public 1-hour space through `createSpaceRecord` (`lib/spaces/create-space.ts`, shared with `/api/spaces`) and redirects to `/share/saved/[name]`; names come from `lib/share-name.ts`
- **Recording playback.** Never trust an audio file's stated length: it can be too long or missing, which left the bar frozen before the end. `useAudioPlayback` (`hooks/use-audio-playback.ts`, shared by card and viewer) uses the shorter of the stated and decoded length, fills the bar on `ended`, then rewinds bar and timer together. Only one clip plays at a time. `positionRef` decides where playback goes on, not the element's `currentTime`, because iPhones can lose it on pause. After a jump, playback waits for `seeked`, and a stalled or broken element is loaded again at the same spot. Decode with `OfflineAudioContext`, never with a live `AudioContext` per file. Safari guesses an Ogg file's timing from its size ([WebKit 293310](https://bugs.webkit.org/show_bug.cgi?id=293310), still open in 27.3), so clips ended at 0:02 of 0:03 and jumps landed late. There the decoded sound is written to a WAV in memory (`lib/wav.ts`, clips up to 10 minutes) and played instead. Test playback changes with an Ogg file too
- **One fullscreen viewer.** `MediaLightbox` holds images and audio in the order of the file list, so the arrows and the counter cover both. Never split it per type again, the arrows then skip files. The arrows sit at the screen edges, and on upright phones in the bottom row beside Download, because the deck leaves no room at the sides. They keep the same spot for images and audio, because a second tap there must not land on the background and close the viewer. A clip starts paused after an image, plays on after a playing clip, and carries over from its card
- **The viewer follows the theme.** Background, buttons, deck and image shadows are light in light mode, for images as well as audio, so stepping through files never flips the background. Only the record itself stays black. Don't put a fixed `dark` class or plain `black`/`white` colours there without a light counterpart
- **Audio in the viewer.** `RecordPlayer` is drawn as a DJ player: a small screen on top with name, time and waveform, the record in a grip ring, and round buttons in the corners (play, back to start, speed from 0.25x to 2x, one step per tap). The label shows the file name (no extension, 12 characters at most) and file size. Recordings made in the app show their date and time instead of `recording-…`. A ring of sound bars was dropped on purpose, only the disc moves. Grid cards don't seek, that happens in the viewer. Phones held sideways get a flat layout through the `player-short` variant, upright phones use `player-stack`. The whole deck is sized from one value, `--wheel`. The viewer has no blur behind it: Firefox recalculated it on every frame and the spinning disc dropped to about 35 fps
- **The record is turned like a DJ would.** Only movement around the centre counts (`useDiscScrub`), and a turn is worth a third of the clip, between 0.5 and 3 seconds. A fixed 5 seconds felt too fast, a 3 second clip was over in half a turn. The disc still spins at its own calm speed while playing. Each spin is a new `animate()` that is never paused or moved: touching the disc reads its angle, cancels the spin and turns it by hand. The disc jumped on an iPhone when a CSS animation was paused and moved instead (likely cause, never reproduced here), and turning it frame by frame dropped Firefox from 180 to 53 fps. Touching the record outside the label holds it at once, before the finger moves. The audio element pauses while the disc is held and `lib/scratch-deck.ts` plays the sound under the hand, reversed when turned back. The pitch leans only a little with the hand, about 2 semitones at double or half speed and 4 at most; full vinyl pitch was tried and sounded wrong. Clips over 10 minutes turn silently to save memory. The scratch sound's `AudioContext` stays on while the viewer is open: waking it for every touch made clips on an iPhone reset, stall or go silent. `keepPlaybackSession` (`lib/audio-session.ts`) also keeps the iPhone in one sound mode. Tapping the green label plays and pauses, also when the finger rolls a little. The grip ring turns with the record and can be grabbed too. The record doesn't tilt, images do
- **Recording volume.** Always visible: speaker and slider on cards (`VolumeControl`), a knob on the deck (`VolumeKnob`: drag to turn, click a mark to set, click the middle to mute). One level per device for every recording (`stores/volume-store.ts`). Cards too narrow for the slider show only the speaker. Hidden on touch devices, because iPhones ignore volume set by a page
- **Any real change can be saved.** A space with files is valid without text, so never tie Update to text or new files alone. Picking the current duration again renews it, and an unsaved duration stays visible in the time box. Toasts show the server's `expires_at`, not a guess
- **Image thumbnails.** Uploads store a small copy at `<storage_path>.thumb`, made in the browser by `makeThumbnail` (`lib/thumbnails.ts`). Grids show `thumbnail_url` and fall back to the original. Every storage `remove` and the cron orphan sweep must wrap paths in `withThumbnails`
- **Image tiles use a plain centre crop.** Guessing where the subject is from colour and detail was tried and rejected: it leaned to the top and cut faces off. Fitting the whole image with empty bars was rejected too
- **Renaming files.** "Rename" in the file menu, for whoever may delete the file. Only the `filename` column changes, the stored object keeps its path and links keep working. The server keeps the extension (`withBaseName` in `lib/filename.ts`). Card keys come from the storage path, not the name, or a rename would remount the card and stop a playing recording
- **File lists load through `hooks/use-file-list.ts`** (query key from `filesQueryKey`). It keeps signed URLs across refetches, because a new URL makes the browser download the file again
- **File records are untrusted.** A file must live at `<space-name>/<one segment>`. Check `isInSpaceFolder` (`lib/space-files.ts`) when a file is added and again before signing or deleting it with the admin client. Anyone can upload into the bucket, so a thumbnail is only served if it was stored before its file record
- **Only the server deletes attached files.** A restrictive storage policy (migration `00017`) blocks direct deletes of any object with a `files` record, thumbnails included. Client rollback can only remove uploads that never got attached
- **The orphan sweep deletes whatever it can't match to a record.** It must read every `files` row (one query returns at most 1000) and skip the sweep if a read fails
- **Functions run in `dub1`** (`vercel.json`), next to the Supabase database and Upstash primary in `eu-west-1`
- **Exit animations need `data-closed:fill-mode-forwards`.** Without it the layer snaps back to full opacity until it unmounts (black flash on dialog close)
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
- **Spaces live at the site root** (`/masu`). `/space/masu` redirects there for good (`next.config.ts`), so keep that redirect. Any new top-level page must be added to `RESERVED_NAMES` (`lib/constants.ts`), which also blocks official-sounding names. `app/[name]/layout.tsx` returns a 404 for names that aren't allowed and marks every space `noindex`, since `robots.ts` can no longer block them by path
- **Only `masu` has its own subdomain** (`masu.kliboard.online`). The allowed names are in `SUBDOMAIN_SPACES` (`lib/constants.ts`). Never open it to every space: anyone can create one, so a stranger could get `paypal.kliboard.online`. Other subdomains redirect to `www`. On only when `NEXT_PUBLIC_ROOT_DOMAIN` is set (Production only). `middleware.ts` rewrites `/` there to the space and sends other pages to `www`, so use `MainLink` / `useMainHref` for links on anything a space page renders. Share links come from `spaceUrl()` (`lib/subdomain.ts`). `/masu` on `www` must keep working: the installed app and localStorage live on that origin. Subdomains share the login cookie (`kliboard-auth`), but not localStorage or private-space grants.
- **Space names:** letters and hyphens, 3-24 chars, start/end with letter, lowercase on server
- **Duration values in minutes:** 5, 60, 600, 1440, 14400
- **Supabase publishable key** (not legacy anon key): `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- **Animation rules:**
  - Use `motion/react` (`AnimatePresence` + `motion.*`) for state changes, exit animations, list reorder, layout morphs, and gestures. Use CSS for hover/focus and for one-shot entry/mount animations on above-the-fold (LCP) content — never gate the first paint on JS. Motion's `initial="hidden"` SSRs `opacity:0`, which delays LCP until hydration; a CSS entry animation plays at first paint instead. Reuse `.animate-enter` (+ `animate-enter-1/2/3` stagger) from `globals.css`.
  - Shared variants and timing live in `lib/animations.ts` — import them, don't redefine. Default duration 150–250ms, ease `[0.22, 1, 0.36, 1]`. Whole-page reveals are slower (350ms, 400ms on phones) with `EASE_GENTLE`
  - Always wrap dynamic lists in `<AnimatePresence>` so removals animate
  - `layout` prop only for genuine position morphs (e.g. file pending↔stored, list reorder). Avoid blanket use — perf cost
  - Always honor `useReducedMotion()` (disable `layout`, skip non-essential motion)
  - **Smooth beats fast.** Nothing may jump or flash, even if that means showing a loaded page a little later. The space page waits for the note editor and file list (3s at most for files), mounts the content unseen, and `useReveal` shows it once frames are steady. Reveals start at 1% opacity, because browsers skip drawing fully transparent content and then stall when it appears
  - Placeholder to content is one crossfade: `<AnimatePresence mode="popLayout" initial={false}>` with `screenReveal` (`screenFade` for smaller swaps). No `mode="wait"` (it leaves a blank gap). The entry animation (`.animate-enter`) plays once per visit: on the placeholder, or on the content only if there was no placeholder (`startedLoading`). Playing it on both looks like a double flash. The one exception is the home cards, which come in one after another (`cardGrid`, `cardEnter`) every time, on phone and desktop. Don't fold them back into one fade: opening the installed app then looked like the cards popped in. Their placeholder fades with `screenReveal`, because a faster fade leaves a blank gap. The space page also waits for auth, so locks and editors don't flash
  - Placeholders match the real layout's size on phone and desktop, so most loads don't move at all. Only what can't be known early (note height, file rows) slides: mark the block `data-settle` and its placeholder `data-settle-from`, and `useSettle` runs it once with transform and clip-path. Don't use `layout` for this, it can re-measure while typing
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
npx tsc --noEmit     # Type-check
supabase start       # Local Supabase stack
supabase db push     # Apply migrations
supabase gen types typescript --local > lib/types/database.types.ts  # Regen types
npx shadcn@latest add <component>  # Add shadcn/ui component
```
