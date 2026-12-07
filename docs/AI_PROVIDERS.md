# AI providers

Open Settings to choose a text provider. Gemini has per-task model routes and separate controls for Live. Ollama and Grok take a configurable text model name. They return buffered replies in the chat, and the displayed model is the actual response model.

- **Gemini.** Use the in-app credential flow or a server variable. Follow the in-app regional, audio, text, and Free Only requirements. Model verification is separate from catalogue access.
- **Ollama.** Install a model on your own machine. Run Ollama on loopback with `OLLAMA_NO_CLOUD=1`, then set `EMP_OLLAMA_LOCAL_ONLY=1` for English Mentor Pro. The app checks installed tags and skips remote tags. The operator is responsible for the daemon's cloud setting. [Ollama documentation](https://docs.ollama.com/faq)
- **Grok.** Review pricing first, then follow the [Grok guide](GROK_INTEGRATION.md). Grok can never be selected as an automatic cross-provider fallback.

On availability failures the text router can try a user-selected Ollama or Gemini fallback. Gemini still requires its own cloud permission and model and quota checks. Authorization and privacy denials are surfaced directly. The selected text adapter reuses each learning feature's response validation. The Live transcript analysis remains on its existing Gemini route.

Use **Block all cloud requests** in Settings to block Gemini and Grok. This overrides provider-specific switches, persists across reload, and leaves local Ollama available if selected. Allowing Grok requires its own opt-in, learner-text permission and an explicit server-side billing flag. Existing Live sessions are closed locally when global, Gemini, or audio permission is revoked. See [Security](../SECURITY.md) for expiry limits.
