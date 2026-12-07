# English Mentor Pro
Local personal learning application. Gemini Developer API is governed by docs/AI_PROVIDERS.md. Keep storage local; send only necessary anonymized educational context after explicit in-app consent. Never send secrets, confidential documents or infrastructure details. Keep Ollama opt-in and on loopback. Never start Ollama automatically. Gemini remains Free Only. Keep Grok billing disabled unless the owner explicitly enables it on the server and in Settings. Permanent API keys stay server-side in Keychain or a restricted gitignored file, never SQLite, browser responses, logs or backups.
Keep assessment and adaptation in src/lib, not React. Never infer overall CEFR from grammar alone.
All evidence must reference an actual attempt; repeated identical items are not independent evidence.
Do not label untested integrations or AI-authored content as human-validated.
Run npm run typecheck, npm test, npm run build and relevant Playwright checks.
Preserve learner SQLite files and audio. Use migrations and transactional idempotent operations.
Vocabulary Mastery: 100% requires every selected expression in all control task types without help. Uncertain AI judgements must not lower FSRS. Typed replies never prove speaking or pronunciation. Test with EMP_DATA_DIR in a disposable directory, never synthetic attempts in the learner database.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
