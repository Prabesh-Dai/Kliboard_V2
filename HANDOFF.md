# Handoff: clipboard sync

Branch: `feat/extension`. Delete this file once the steps below are done.

## What this branch adds

The browser extension can keep the clipboard in step between computers that are logged in to the same Kliboard account. Text only.

- With **Sync clipboard** on, a computer saves what you copy to your account. The other computers get a push and put it on their clipboard.
- Everything you copy is sent, passwords included.
- Only the latest clip is kept, encrypted, for one day.
- Sync runs only while a Chrome window is open.

Server side: two new tables (migration `00016`), `/api/clipboard`, `/api/clipboard/devices` and Web Push.

## Status

Tested on one Mac with a local Supabase and real Chrome: saving, receiving, encryption, log out, account switch, access checks and expiry. Type check and production build pass.

Not tested: two real computers, Windows, Edge, the live site, rate limits, and closing every Chrome window then opening one again.

## Steps

### 1. Update the database

```bash
supabase db push
```

It should list only [`00016_create_clipboards.sql`](supabase/migrations/00016_create_clipboards.sql). If it lists more, stop and check why.

A 403 means the CLI is logged in to an account without access to this project. Either run `SUPABASE_DB_PASSWORD='your database password' supabase db push`, or `supabase login` with the account that owns it.

### 2. Add two variables in Vercel

Project Settings → Environment Variables, for Production:

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`

The values are in `.env.local` on the computer where they were made. That file is not in git. If you don't have it, make a new pair with `npx web-push generate-vapid-keys` and put the same pair in `.env.local` and Vercel.

Do this before step 3, so the new deployment picks them up.

### 3. Deploy

Open a pull request from `feat/extension` into `main` and merge it. Vercel deploys `main`.

`main` already has the image viewer from PR #3, which this branch doesn't. No files overlap. Don't deploy this branch with `vercel --prod`, or the viewer disappears from the live site.

### 4. Check the live site

Log in at https://www.kliboard.online, then open these:

| Address | Expected | If it shows an error |
| --- | --- | --- |
| https://www.kliboard.online/api/clipboard | `{"clip":null}` | Check step 1 |
| https://www.kliboard.online/api/clipboard/devices | `{"public_key":"..."}` | Check step 2 |

### 5. Install the extension

On each computer:

```bash
npm install
npm run build:extension
```

Open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `extension/dist`. If it's already loaded, press reload instead. A computer without the repo can use a copy of `extension/dist`.

### 6. Turn it on

On each computer, log in at kliboard.online with the same account, open the extension and switch on **Sync clipboard**.

### 7. Test

- [ ] Copy on one computer, paste on the other.
- [ ] The other way round.
- [ ] Close every Chrome window, open one, copy again.

If nothing arrives, or the switch has turned itself off, note what the popup says.

## Good to know

- A local server can't save clips without `SPACE_CONTENT_KEY` (it returns 503). Don't make a new key: local and production share one database.
- `npm run dev:extension` overwrites `extension/dist` with a build for `localhost`. Run `npm run build:extension` again for real use.
- `extension/extension.zip` is an old `localhost` build. Don't share it.

## Later

- Phone view: the latest clip with one-tap Copy and Paste, and Android share to clipboard.
- Images, replacing the previous one each time.
- Remove `extension/extension.zip` from the repo.
