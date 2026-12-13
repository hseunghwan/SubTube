# Contributing to subtube

Thanks for your interest. Bug reports, small fixes, and ideas are all welcome.

## Before you start

- For anything bigger than a small fix, please open an issue first so we can agree on the direction.
- Security problems go to email, not issues. See [SECURITY.md](SECURITY.md).

## Development setup

```bash
git clone https://github.com/hseunghwan/subtube.git
cd subtube
npm install
cp .env.example .env.local   # leave the Google keys empty for mock mode
npm run dev                  # http://localhost:3417
```

Mock mode shows fake channels and videos, so most UI work needs no Google project.
To work against real YouTube data, create an OAuth client as described in [docs/self-hosting.md](docs/self-hosting.md).

Useful commands:

```bash
npm run lint
npm run build
```

The Android app lives in [`android/`](android/README.md) and builds with Gradle (`./gradlew assembleDebug`).

## Project notes

- Next.js 16 (App Router) with React 19 and TypeScript. This Next.js version has breaking changes compared with older
  releases. Read the guides in `node_modules/next/dist/docs/` before changing framework-level code (see `AGENTS.md`).
- The UI copies the layout, spacing, and colors of YouTube's web app on purpose. Measurements are in
  [docs/design-notes.md](docs/design-notes.md). Do not add YouTube's logo or asset files.
- The UI text is Korean. Code comments are mostly Korean too; English is fine in new code.
- YouTube Data API quota is shared by every user of an instance. Prefer RSS or cached data over extra API calls.
- Never commit secrets, `.env*` files (except `.env.example`), or anything under `data/`.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep the change focused. Update docs when behavior or setup changes.
3. Run `npm run lint` and `npm run build`.
4. For UI changes, attach before/after screenshots. Use mock mode or blur your account details (email, profile picture).
5. Open the pull request and describe what changed and why.

## License of contributions

subtube is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE).
By submitting a contribution, you agree that it is distributed under the same license as the rest of the project.
