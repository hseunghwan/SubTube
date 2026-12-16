# Security policy

## Reporting a vulnerability

Please **do not open a public GitHub issue** for security problems.

Email **hyunsh.cycle@gmail.com** with:

- what you found and where (file, route, or URL),
- steps to reproduce or a proof of concept,
- the impact you expect (for example, reading another user's data or tokens).

You will get a reply within a few days. Please give us a reasonable time to fix the issue before you disclose it.
Reports may be written in English or Korean.

## Scope

- This repository: the Next.js web app, the server and API routes under `src/server`, and the Android app under `android/`.
- The public instance at https://subtube.cycle1223.com.

Out of scope: denial-of-service and volume testing against the public instance, social engineering, and issues in
Google or YouTube services themselves.

## Supported versions

Only the latest commit on `main` is supported. The public instance runs `main`.

## Handling secrets in your own deployment

- Keep `GOOGLE_CLIENT_SECRET`, `SUBTUBE_SESSION_SECRET`, and the data folder (`data/` by default, which holds OAuth tokens)
  out of git. `.env*` and `data/` are already in `.gitignore`.
- If a client secret leaks, rotate it in the Google Cloud Console (Credentials → your OAuth client → reset secret).
- If the session secret leaks, change it (or delete `data/.session-secret`); every session is then signed out.
