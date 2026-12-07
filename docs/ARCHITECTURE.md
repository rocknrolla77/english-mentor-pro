# System architecture

```mermaid
flowchart LR
    UI[Next.js and React UI] --> API[Loopback route handlers]
    API --> Learning[Assessment, adaptation and FSRS]
    Learning --> DB[(SQLite evidence and settings)]
    API --> Router[Text AI Router and Zod validators]
    Router --> Gemini[Gemini Free Only]
    Router --> Grok[Grok Responses API]
    Router --> Ollama[Local Ollama]
    API --> LocalVoice[FFmpeg, Whisper and macOS say]
    API --> Token[Ephemeral Gemini Live token]
    Token --> UI
    UI <-->|Audio and transcription| Live[Gemini Live]
    API --> DB
```

The learner profile is a projection of stored evidence. Rules classify answers, select activities, and schedule review. Optional AI describes scenarios and proposes feedback. Evidence validation stays in the application. Local data and secrets live in separate stores.

The text router preserves Gemini task admission and quotas. Additional adapters are chosen by server-side configuration with explicit trust boundaries. A text provider selection does not alter Live token issuance, browser audio, reconnect, or transcription persistence.

This is a single-process local service with a synchronous SQLite writer. It is suited to a local learner. Hosted multi-user operation would need authentication, session isolation, tenant boundaries, and a separate review.
