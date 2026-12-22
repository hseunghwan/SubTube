# Self-hosting SubTube

This guide takes you from a fresh clone to a running SubTube that reads your own YouTube subscriptions.
You need Node.js 20 or later and a Google account. The app's UI is in Korean.

- [1. Run it in mock mode](#1-run-it-in-mock-mode)
- [2. Create a Google Cloud OAuth client](#2-create-a-google-cloud-oauth-client)
- [3. Configure `.env.local`](#3-configure-envlocal)
- [4. Sign in and pick channels](#4-sign-in-and-pick-channels)
- [5. Put it on the internet (optional)](#5-put-it-on-the-internet-optional)
- [Environment variables](#environment-variables)
- [Where data is stored](#where-data-is-stored)
- [Security model](#security-model)
- [Troubleshooting](#troubleshooting)

## 1. Run it in mock mode

```bash
git clone https://github.com/hseunghwan/subtube.git
cd subtube
npm install
cp .env.example .env.local
npm run dev            # http://localhost:3417
```

With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` left empty, SubTube runs in **mock mode**: fake channels and videos,
so you can look at every screen without a Google project. Set `SUBTUBE_MOCK=1` to force mock mode even when keys are set.

The dev and production servers listen on **`127.0.0.1:3417`** only. Open **`http://localhost:3417`**, not
`http://127.0.0.1:3417`: the OAuth redirect URI and the page must use the same host, or the login state cookie will not match.

## 2. Create a Google Cloud OAuth client

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project (for example `subtube`).
2. **APIs & Services → Library**: search for **YouTube Data API v3** and click **Enable**.
3. **APIs & Services → OAuth consent screen** (called *Google Auth Platform* in the new console):
   - User type **External**. App name and support email are enough to start.
   - **Data access (scopes)**: add `https://www.googleapis.com/auth/youtube.force-ssl`.
     `openid` and `email` are default scopes.
   - **Audience (test users)**: add the Google account(s) you use YouTube with. Leaving the app in **Testing** is fine.
4. **Credentials → Create credentials → OAuth client ID**:
   - Application type **Web application**
   - **Authorized redirect URIs**: `http://localhost:3417/api/auth/callback`
     (add `https://<your-domain>/api/auth/callback` too if you deploy publicly)
5. Copy the client ID and client secret.

Why `youtube.force-ssl` and not `youtube.readonly`? SubTube reads subscriptions and videos, and also loads pinned comments
(`commentThreads.list` refuses the read-only scope), rates videos and saves them to playlists when you press those buttons.
`youtube.force-ssl` is the narrowest scope that covers all of that. Google classifies it as *sensitive* (not *restricted*).
SubTube never changes your subscriptions.

## 3. Configure `.env.local`

```bash
GOOGLE_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxx
SUBTUBE_ALLOWED_EMAILS=you@gmail.com
```

`SUBTUBE_ALLOWED_EMAILS` is required to sign in: if it is empty, nobody can log in. Use a comma-separated list, or `*` for
anyone with a verified Google account. Restart `npm run dev` after editing the file.

`.env*` files (except `.env.example`) and `data/` are in `.gitignore`, so secrets and tokens are never committed.

## 4. Sign in and pick channels

1. Click **Sign in with Google**. While the consent screen is in Testing, Google shows "Google hasn't verified this app":
   choose *Advanced → Go to (app name)* and allow.
2. Open **Channels** (채널 선택), tick the channels you want, and go back to the feed.

Notes:

- Refresh tokens of an app in **Testing** expire after **7 days**. SubTube then shows the sign-in screen again.
  Publishing the consent screen to *Production* removes the expiry, but `youtube.force-ssl` is a sensitive scope,
  so the "unverified app" warning stays until Google verifies the app.
- To use a different host or port, change `SUBTUBE_BASE_URL` **and** the redirect URI in the Google console together.

## 5. Put it on the internet (optional)

Android Chrome and iOS Safari need an HTTPS address to install the PWA or to sign in from a phone. Any HTTPS reverse proxy
works, for example Cloudflare Tunnel or `tailscale serve`. Keep the app bound to `127.0.0.1` and let the proxy reach it.

```bash
# .env.production.local
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
SUBTUBE_BASE_URL=https://subtube.example.com   # https adds the Secure flag to cookies
SUBTUBE_ALLOWED_EMAILS=*                       # or a list of accounts
SUBTUBE_DATA_DIR=data
```

```bash
npm ci
npm run build
npm start              # node dist/server.mjs (127.0.0.1:3417, reads .env.production.local)
```

Add `https://subtube.example.com/api/auth/callback` to the OAuth client's redirect URIs.

On macOS you can keep it running with launchd. `deploy/com.cycle.subtube.plist` is a template;
`./deploy/install-launchd.sh` fills in your paths, installs it to `~/Library/LaunchAgents/`, and loads it.
After that, `./deploy/deploy.sh` rebuilds and restarts the service. It expects `.env.production.local` and Node from nvm
(edit the `PATH` line in the script if your Node lives elsewhere).

On Linux (systemd), `deploy/linux/` has a bootstrap script, systemd units for the app and a Cloudflare Tunnel, and a daily
backup timer; [deploy/linux/README.md](../deploy/linux/README.md) walks through it (in Korean).

## Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | (empty) | OAuth client ID. Empty means mock mode. |
| `GOOGLE_CLIENT_SECRET` | (empty) | OAuth client secret. Empty means mock mode. |
| `SUBTUBE_BASE_URL` | `http://localhost:3417` | Public address. The redirect URI is this plus `/api/auth/callback`. `https://` turns on Secure cookies. |
| `SUBTUBE_ALLOWED_EMAILS` | (empty: nobody) | Comma-separated Google accounts allowed to sign in, or `*` for anyone. |
| `SUBTUBE_DATA_DIR` | `data` | Where per-user files and the session key are stored. |
| `SUBTUBE_SESSION_SECRET` | (empty) | Key for signing session cookies. If empty, a random key is generated in `<data dir>/.session-secret`. |
| `SUBTUBE_TOKEN_KEY` | (empty) | 32-byte key (base64 or hex, e.g. `openssl rand -base64 32`) that encrypts OAuth tokens in user files with AES-256-GCM. If empty, a random key is generated in `<data dir>/.token-key`. Losing the key signs every user out. |
| `SUBTUBE_MOCK` | (unset) | `1` forces mock mode. |
| `SUBTUBE_QUOTA_DAILY_LIMIT` | `10000` | Daily YouTube Data API quota of your Google Cloud project. Search backfill stops when the whole project has used 80% of it. |
| `SUBTUBE_SEARCH_BACKFILL_UNITS` | 30% of the daily limit | Units per day that the search backfill may spend. See [Search](#search). |
| `SUBTUBE_SEARCH_CHANNEL_CAP` | `2000` | Newest videos kept per channel and kind (videos, Shorts, live) in the search index. |
| `NEXT_PUBLIC_SENTRY_DSN` | (empty: off) | Sentry DSN for error reports from the browser and the server. Read at build time. Always off in `npm run dev`. |
| `SENTRY_AUTH_TOKEN` | (empty) | Build only: Sentry org auth token for uploading source maps. Keep it in `.env*.local`; without it the build skips the upload. Client source maps are deleted from `.next/static` after upload. |
| `SENTRY_ORG` / `SENTRY_PROJECT` | `cycle1223` / `subtube-web` | Build only: where source maps are uploaded. |

## Where data is stored

Everything lives in `SUBTUBE_DATA_DIR` (default `./data`):

- `users/<google-sub>.json`: one file per user with OAuth tokens (encrypted, see below), the cached subscription list, picked channels,
  channels added by hand, settings, recent searches, and the playlist used as "Watch later".
- `.session-secret`: the auto-generated session signing key.
- `.token-key`: the auto-generated token encryption key, only when `SUBTUBE_TOKEN_KEY` is not set.

OAuth tokens are stored encrypted (AES-256-GCM, field `tokensEnc`, bound to the user's file name). Files written by
older versions keep plaintext `tokens`; the server encrypts all of them when it starts, and any plaintext file it still
meets later is rewritten encrypted on first read. Set `SUBTUBE_TOKEN_KEY` in the env file and keep a copy outside
the data folder, so a copy or backup of `data/` alone does not expose the tokens.

Keep the folder private (for example `chmod 700 data` and `600` for the files). Back it up if you care about the picks.

## Search

The search box searches every upload of the picked channels by title, channel name and description, not only the loaded feed.
The server keeps an index in `<data dir>/cache/search.db` (SQLite through Node's built-in `node:sqlite`, no extra dependency):

- **Backfill.** When a user opens the feed, their channels are added to the index. A background job reads each channel's
  upload playlists (`playlistItems.list`, 50 videos per unit; the automatic UULF/UUSH/UULV playlists, so the index knows
  videos, Shorts and live streams apart) one page every 5 seconds. A channel is read once no matter how many users picked it.
  New videos come in from RSS (no quota) when someone searches.
- **Quota.** The backfill spends at most `SUBTUBE_SEARCH_BACKFILL_UNITS` per Pacific-time day (3,000 by default, enough
  for 150,000 videos) and pauses when the project has used 80% of `SUBTUBE_QUOTA_DAILY_LIMIT`, keeping the rest for
  users. It keeps only the newest `SUBTUBE_SEARCH_CHANNEL_CAP` videos per channel and kind (2,000 = 40 units), so a news
  channel with tens of thousands of uploads cannot eat the budget. Whatever is left continues the next day from the saved page.
  Views and duration are filled with `videos.list` only for the results on screen (at most 1 unit per page, cached).
- **Retention.** YouTube API data may not be kept for more than 30 days, so every channel is read again from the start
  every 25 days. Videos that did not show up again (deleted, made private, pushed past the cap) are removed when that pass
  ends, and anything not refreshed within 30 days is dropped. Channels nobody has used for 30 days are removed.
- **Cost.** A typical channel (500 videos, 200 Shorts, a few streams) costs about 15 units to backfill and the same every
  25 days to refresh. 300 such channels take about 4,500 units the first time (two days at the default budget) and about
  180 units a day after that.
- **Privacy.** Search terms are not written to logs, and the browser no longer puts them in the page address (which GA and
  Sentry would record). Sentry also filters `q=` from URLs.

`node scripts/search-bench.mjs` builds a synthetic index and prints its size, memory use and search times.

## Security model

- Only Google accounts with a verified email that match `SUBTUBE_ALLOWED_EMAILS` can sign in. For any other account the
  callback revokes the token right away and refuses the login.
- Sessions are HMAC-signed cookies (HttpOnly, SameSite=Lax, Secure on https) that last 180 days. Every data API needs a
  session and only reads that user's file. State-changing requests check the `Origin` header.
- To protect the shared YouTube API quota, data APIs accept up to 300 requests per user per 5 minutes (in process memory,
  HTTP 429 beyond that).
- Signing out ends the session on that device only. **Disconnect and delete data** in the account menu
  (`DELETE /api/account`) revokes the Google token and deletes the user's file.
- If a user revokes access from their Google Account instead, the server notices within about 12 hours (it refreshes every
  stored token twice a day), signs the user out, and deletes the file after 3 more days unless they sign in again. Only
  Google's `invalid_grant` answer counts; network and server errors never delete anything.
- `deploy/linux/backup.sh` keeps backups for at most 6 days so that deleted accounts are gone from every copy within the
  7 days the YouTube API policy allows. If you make backups another way, apply the same limit.
- The server binds to `127.0.0.1`, so it is reachable from outside only through your reverse proxy.

## Troubleshooting

- **Login loops back to the sign-in page**: open the site with the same host as `SUBTUBE_BASE_URL`
  (`localhost`, not `127.0.0.1`), and check that the redirect URI in the Google console matches exactly.
- **"이 Google 계정으로는 로그인할 수 없습니다"** (this account can't sign in): add the account to `SUBTUBE_ALLOWED_EMAILS`, or use `*`.
- **"YouTube 권한을 다시 승인해야 합니다"** (approve YouTube permission again): tokens created before the app moved to `youtube.force-ssl`
  lack the write scope. Sign in again and approve.
- **Quota errors**: the YouTube Data API has a daily quota per Google Cloud project. Each user of your instance shares it.
