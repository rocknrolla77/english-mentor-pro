# Grok integration

The server sends JSON to `https://api.x.ai/v1/responses`. It supplies a bounded input and output budget, requests `store: false`, and uses JSON Schema when the feature expects structured output. Local Zod validation remains authoritative. The adapter records the returned model and token counts when supplied. It does not log the key, request content, or raw upstream error bodies. The app permits one in-flight Grok request per database and does not automatically retry a billable call. [Responses API](https://docs.grok.com/developers/rest-api-reference/inference/responses) · [Structured outputs](https://docs.grok.com/developers/model-capabilities/text/structured-outputs)

1. Check the model and access in your xAI API console. The initial model field is `grok-4.7`, subject to team availability. Check current rates and use an API-side spending cap if available. A Grok subscription and developer API billing are separate. [API pricing](https://docs.grok.com/developers/pricing)
2. Set a server-only `XAI_API_KEY` and `EMP_ALLOW_GROK_BILLING=1` in a private environment. Restart.
3. In Settings, allow sending learner text, choose Grok, enable its separate consent, and set a model and daily request limit. Try a fictional question. Choose an alternate provider only if you want fallback.
4. Inspect the model shown in chat and the provider request log. The daily limit counts attempts in UTC and is scoped to the local database.

The adapter supports optional lesson practice, contextual vocabulary tasks, text conversations, speaking scenarios, and pedagogical feedback. Deterministic assessment still runs locally. Tests use a synthetic Responses API fixture; real account availability and paid inference remain to be verified. Real-time Grok voice is a separate exploration. [Speech to Speech](https://docs.grok.com/developers/model-capabilities/audio/speech-to-speech)
