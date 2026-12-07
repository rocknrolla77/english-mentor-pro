# English Mentor Pro

**An AI-powered adaptive English learning platform with personalized lessons, intelligent conversation practice, and local and cloud AI support.**

English Mentor Pro helps adults practise English for work, travel, and everyday conversation. Your answers shape the next lesson, vocabulary review, and conversation practice. The knowledge map distinguishes recognising a phrase from recalling it independently and shows which work supports each assessment.

Study with prepared offline exercises, a local Ollama model, Gemini, or the optional Grok adapter. To open the English demo with synthetic data, run `npm ci`, `npm run build`, and `npm run demo`. Open [http://127.0.0.1:3200](http://127.0.0.1:3200).

![English demo dashboard with synthetic learner data](docs/screenshots/dashboard.webp)

[Adaptive assessment](docs/screenshots/diagnosis.webp) · [Personalized plan](docs/screenshots/plan.webp) · [Conversation Club](docs/screenshots/speaking.webp) · [Vocabulary Mastery](docs/screenshots/vocabulary.webp) · [Progress and Knowledge Map](docs/screenshots/progress.webp) · [Grok settings](docs/screenshots/providers.webp)

The English demo covers these seven screens and uses the existing assessment and planning logic. Vocabulary and conversation are previews. Switch to Russian to open the regular controls inside the isolated demo. Cloud calls are disabled throughout the demo.

## How learning adapts

- **Assessment and daily plans.** Diagnostic answers guide task selection and the seven-day plan. Unreviewed alternatives and missing evidence stay uncertain. One grammar result does not establish an overall CEFR level.
- **Knowledge map and personal errors.** Inspect the attempts behind an assessment, see whether help was used, and track recurring errors and later independent success.
- **Vocabulary Mastery.** Study expressions in context, retrieve them independently, put them into new writing or spoken practice, and complete control tasks. FSRS schedules review. Recognition and unassisted production carry different evidential weight.
- **Conversation Club.** Choose a role-play grounded in the knowledge profile or start a free conversation. Gemini Live supports spoken turns, interruption, transcription, recovery from dropped connections, and local conversation history. Text chat can use the selected text provider.
- **Reading, grammar, and writing.** Prepared exercises work offline. Providers can generate supplemental lesson practice and examples or propose writing feedback. The application validates structured responses and checks quoted evidence before using it.

## AI providers

| Provider | What it does | How it is enabled |
| --- | --- | --- |
| Offline | Prepared exercises, planning, knowledge map, scheduling, and local role-plays | Available on a fresh install |
| Gemini | Free-tier text routing, structured feedback, and the existing Live voice path | Server credential, in-app consent, and model admission |
| Ollama | Optional text inference using an installed model on loopback | Run the daemon manually with cloud disabled and opt in |
| Grok | Optional text chat and schema-validated supplemental lessons, vocabulary tasks, reviews, and scenarios | Server credential, explicit billing permission, in-app opt-in, and a daily request cap |

**Grok Responses API adapter implemented.** Automated integration tests passed using mocked API responses. Live xAI API validation is pending authorization. See [AI Providers](docs/AI_PROVIDERS.md) and [Grok Integration](docs/GROK_INTEGRATION.md).

## Quick start

Install Node.js 26 and npm. On Ubuntu or Debian, run `sudo apt install espeak-ng` to enable offline listening exercises. Then run the following from the project root.

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The first run creates an empty SQLite database and applies migrations. For a separate synthetic database, stop at the build step and run `npm run demo`, then open [http://127.0.0.1:3200](http://127.0.0.1:3200).

The local instance is designed for one learner on a trusted computer. Keep the server on loopback. Configuration, platform notes, and optional audio dependencies are in [Installation](docs/INSTALLATION.md).

## Architecture and privacy

Next.js, React, and TypeScript provide the UI and local API. SQLite stores learning evidence, settings, and session state. Zod validates request and provider contracts. FSRS schedules retrieval practice. Local speech recognition uses FFmpeg and an optional Whisper installation, and offline speech synthesis uses macOS voices or eSpeak NG on Linux.

The local database, recorded audio, backups, and credentials stay outside the public release. Optional cloud use sends the context needed for the selected task. Text, document, and audio permissions are separate. Review the [architecture](docs/ARCHITECTURE.md) and [security model](SECURITY.md) before enabling providers.

## Testing

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The browser runner gives each spec its own SQLite database. On macOS it defaults to installed Chrome. Set `EMP_TEST_BROWSER=chromium` to use Playwright Chromium. Provider fixtures avoid live keys and paid calls. See [Contributing](CONTRIBUTING.md) for the test policy and [Roadmap](ROADMAP.md) for planned work.

## License

The project's original source and materials are licensed under [GNU AGPL v3.0 only](LICENSE). Copyright © 2026 Andriy Lazneviy and contributors. Third-party dependencies and materials retain their own terms. See [License and dependency notes](docs/LICENSE_OPTIONS.md).
