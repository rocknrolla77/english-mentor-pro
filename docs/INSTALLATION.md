# Installation

Use Node.js 26 and its bundled npm. Run `npm ci`, `npm run build`, and `npm start` from the application root. Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Use `npm run dev` for development. Use `npm run demo` after a build for synthetic data on port 3200.

The production application and setup were checked on macOS. The core Node/SQLite path is designed to run on Linux and Windows using the npm commands. GitHub Actions runs the test suite on Ubuntu with eSpeak NG installed. Windows has not completed release testing. Shell launchers and Keychain helpers are macOS-oriented.

## Optional speech

- **Gemini Live:** Requires a permitted Gemini project, a browser that supports microphone input and AudioWorklet, and explicit audio consent.
- **Whisper:** Install FFmpeg and `whisper-cli` on PATH. Place the separately obtained English Whisper model at `models/ggml-base.en.bin`. Your system handles transcription without a cloud request.
- **Local synthesis:** macOS uses the built-in `/usr/bin/say`. On Ubuntu or Debian, run `sudo apt update && sudo apt install espeak-ng`. On other Linux distributions, install the `espeak-ng` package and ensure the executable is on PATH. The app uses eSpeak NG English voices for the existing voice selections on Linux and applies the same speed setting. Both engines generate and cache WAV files locally.

Optional configuration can go in an ignored `.env.local`. For a fresh run specify a separate `EMP_DATA_DIR` and `EMP_SECRET_DIR`; the app creates and migrates the SQLite schema at startup. Never point test runners at a learner database. Host installation code and external models have their own licenses.

An existing local instance that used customized source defaults can preserve them in a private `profile-defaults.json` inside its data directory. A saved profile takes precedence. New installations can leave this file absent.

The isolated English demo reuses the assessment, planner, vocabulary, recommendation and progress APIs. Some screens are previews, and cloud providers stay disabled. The language switch changes this disposable profile only.
