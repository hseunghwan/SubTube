<p align="center">
  <a href="https://subtube.cycle1223.com">
    <img src="public/icons/logo-mark.svg" alt="SubTube logo" width="120">
  </a>
</p>

<h1 align="center">SubTube</h1>

<p align="center">
  <b>A YouTube subscription feed with only the channels you pick.</b><br>
  Keep your subscriptions. Skip the noise. No second account.<br>
  Open source (Apache 2.0) and self-hostable.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue" alt="License: Apache 2.0"></a>
  <a href="https://github.com/hseunghwan/subtube/stargazers"><img src="https://img.shields.io/github/stars/hseunghwan/subtube?style=flat" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://subtube.cycle1223.com"><b>Website</b></a> ·
  <a href="docs/self-hosting.md"><b>Docs</b></a> ·
  <a href="https://subtube.cycle1223.com"><b>Live demo</b></a> ·
  <a href="android/README.md"><b>Android app</b></a> ·
  <a href="https://github.com/hseunghwan/subtube/issues"><b>Issues</b></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.ko.md">한국어</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="docs/screenshots/feed-dark.png" alt="SubTube feed (dark theme)" width="900">
</p>

## Why SubTube?

The YouTube subscriptions feed mixes everything you ever subscribed to. Sometimes you only want the handful of channels
you actually learn from, without unsubscribing from the rest or making a separate Google account just for them.

SubTube signs in with your Google account, reads your subscription list, and lets you tick the channels that belong in
your feed. You get a familiar YouTube-style grid of their latest videos, and your real subscriptions stay exactly as they are.

The interface is measured from YouTube's own web layout (spacing, sizes, colors), so it feels like home.
The UI follows your device language: Korean, English, Japanese, Traditional and Simplified Chinese, Portuguese (Brazil), Spanish (Latin America), Indonesian, German, French, Vietnamese, and Thai. Other languages fall back to English, and you can pick a language at the bottom of the menu. Strings live in `src/messages/<locale>.json`.

## Features

- **Pick channels from your subscriptions.** Imports your list (`subscriptions.list mine=true`, 50 per page) with search,
  "selected only", and select/clear all. You can also add channels you don't subscribe to by channel ID, URL, or `@handle`.
- **A focused feed.** Latest videos from the picked channels in time order, with thumbnail, title, channel, upload time,
  length, and views. Infinite scroll, filter chips, per-channel view from the sidebar, search inside the feed,
  and live badges. The default Videos tab leaves out Shorts; they have their own tab.
- **YouTube-style watching.** A `/watch?v=` page with the official embedded player, description, pinned comment, and an
  up-next list. Muted inline preview in the feed, and a mini player that keeps playing when you go back.
  "Open in YouTube" and an option to always play in a new tab.
- **Actions only when you press them.** Like or dislike, save to one of your playlists, Watch later (a private playlist,
  since YouTube's own Watch later can't be written through the API), and share.
- **Looks right everywhere.** Dark, light, or system theme, a mobile layout with a drawer, and recent searches.
- **Installable PWA** with a manifest, icons, and a service worker that serves a cached shell and an offline page.
- **Android app** that wraps the site and keeps playing in picture-in-picture when you leave the app.
- **Mock mode.** Without Google keys you get fake channels and videos, so you can try the UI in a minute.
- **Multi-user and private by design.** Per-user data files, signed session cookies, an allow-list of accounts,
  per-user rate limits, and one-click "Disconnect and delete data".

| Watch page | Picking channels | Light theme, mobile |
| --- | --- | --- |
| ![Watch page](docs/screenshots/watch-dark.png) | ![Channel picker](docs/screenshots/channels-dark.png) | ![Mobile, light theme](docs/screenshots/feed-mobile-light.png) |

Side-by-side comparisons with youtube.com are in [docs/compare](docs/compare), and the measured values are in
[docs/design-notes.md](docs/design-notes.md).

## Quick start (self-hosting)

You need **Node.js 20+**.

### 1. Run it

```bash
git clone https://github.com/hseunghwan/subtube.git
cd subtube
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3417
```

With empty Google keys this starts in mock mode. Open **`http://localhost:3417`** (not `127.0.0.1`): the OAuth redirect
URI and the page host must match for the login cookie to work. The server binds to `127.0.0.1` only.

### 2. Create a Google Cloud OAuth client

1. Create a project in the [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **YouTube Data API v3** (APIs & Services → Library).
3. Set up the **OAuth consent screen**: user type External, add the scope
   `https://www.googleapis.com/auth/youtube.force-ssl`, and add your Google account as a test user.
4. Create an **OAuth client ID** of type **Web application** with the redirect URI
   `http://localhost:3417/api/auth/callback`.

### 3. Configure and sign in

```bash
# .env.local
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
SUBTUBE_ALLOWED_EMAILS=you@gmail.com   # or * for anyone
```

Restart `npm run dev`, click **Sign in with Google**, then pick your channels.
For production builds use `npm run build && npm start`.

The full guide covers every environment variable, HTTPS deployment behind a reverse proxy, launchd on macOS, the
7-day token expiry of apps in Testing mode, and troubleshooting: **[docs/self-hosting.md](docs/self-hosting.md)**.

## Android app

[`android/`](android/README.md) wraps the site in a WebView and adds what a web page can't do on its own:

- **Picture-in-picture**: leave the app while a video plays and it keeps playing in a PiP window with play/pause.
- **Google sign-in through a Custom Tab** (Google blocks OAuth inside WebViews), handed back to the app with a one-time
  code and a PKCE-style verifier.
- Fullscreen landscape video, back navigation that folds the player into the mini player, external links in the browser.

Build it with `./gradlew assembleDebug` or `assembleRelease`. Setup, signing, and the login flow are in
[android/README.md](android/README.md).

## How it works

```
Browser / PWA / Android WebView
        │
        ▼
Node server (src/server, node:http, 127.0.0.1:3417)
  ├─ pages: static Next.js export (out/): feed · /watch · /channels · /privacy · /terms
  └─ /api/*: auth, channels, feed, selection, settings, rating, playlists, watch-later, account …
        │
        ├─ YouTube Data API v3   subscriptions, channels, videos, playlists, ratings, comments
        ├─ YouTube RSS feeds     latest uploads per channel (saves API quota)
        └─ data/users/<id>.json  tokens, picks, settings (one file per user)
```

The feed reads each channel's RSS first and continues from the channel's uploads playlist when you scroll further.
The Videos tab reads the channel's long-form uploads playlist instead of checking each video for Shorts.

### Tech stack

| Area | Tech |
| --- | --- |
| Web | [Next.js](https://nextjs.org/) 16 (App Router, static export), React 19, TypeScript, plain CSS |
| Server | Node.js `node:http` (one file built with esbuild, no framework at runtime) |
| Data | YouTube Data API v3, YouTube RSS ([fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser)) |
| Auth | Google OAuth 2.0 (`openid email youtube.force-ssl`), HMAC-signed session cookies |
| Storage | JSON files on disk, one per user |
| PWA | Web app manifest, service worker |
| Android | Kotlin, WebView, Custom Tabs, picture-in-picture (minSdk 26) |
| Hosting (public instance) | An Oracle Cloud VM with systemd and Cloudflare Tunnel |

### Project layout

```
src/app/          pages and API routes
src/components/   UI (feed, watch page, mini player, channel picker …)
src/lib/          Google OAuth, YouTube API and RSS, session, per-user store
public/           icons, service worker
android/          Android WebView app
deploy/           deploy scripts for a Linux VM and launchd
docs/             self-hosting guide, design notes, screenshots
```

## Privacy

SubTube stores your subscription list, picked channels, and settings only on the server you sign in to, per user.
It never changes your subscriptions. Likes, dislikes, and playlist saves happen only when you press the button.
You can revoke access from your Google Account at any time, and "Disconnect and delete data" removes your file right away.
Read the [privacy policy](https://subtube.cycle1223.com/privacy) of the public instance.

SubTube is not affiliated with or endorsed by YouTube or Google.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get set up.
Please report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

SubTube is open source under the [Apache License 2.0](LICENSE).
See [NOTICE](NOTICE) for the copyright notice.
