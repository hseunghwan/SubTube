<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 사용자에게 보이는 문구는 codex 검수를 거친다

앱 UI 문구(`src/messages/*.json` 12개 언어, `android/app/src/main/res/values*/strings.xml`), Play 스토어 이미지 문구와
짧은·자세한 설명(`store/locales/*.json`, `docs/store/play-listing.md`), README 같은 문구를 새로 쓰거나 크게 바꾸면
반영하기 전에 codex 에이전트에게 실제 화면을 보여 주고 검수를 받는다. 검수자는 제안만 하고, 고치는 일은 그 문구를 맡은 작업자가 한다.
절차와 보고서 형식은 [copy-review 스킬](.agents/skills/copy-review/SKILL.md)에 있다.
