# Heimdall — Design Notes

**Status:** Early concept / pre-design  
**Siblings:** Muninn (AI vault indexing — beta-workable), Huginn (AI assistant — pre-alpha)  
**Role:** Speech services for Obsidian — local-first STT (Whisper-class) and TTS (Kokoro-class), exposed to sibling plugins as a shared service

---

## 1. Purpose

Heimdall is the listener. Where Muninn remembers the vault and Huginn thinks and speaks, Heimdall owns the audio boundary: microphone in, speakers out, nothing else. It does not chat, does not index, does not call LLMs. It converts sound to text and text to sound, using **local models/services exclusively**, and offers that capability to other plugins through a small public API.

### Goals

- Configurable local STT via Whisper-family backends (whisper.cpp server, faster-whisper server, anything OpenAI-`/v1/audio/transcriptions`-compatible)
- Configurable local TTS via Kokoro-family backends (and Piper as the lean fallback), again largely covered by OpenAI-`/v1/audio/speech`-compatible adapters
- Push-to-talk first; VAD-gated continuous listening and (optionally) wake word later
- Barge-in: speaking during TTS playback stops playback
- Hardware profiles so the RTX 4070 desktop and the Latitude 5400 both get sane defaults
- Public API consumed by Huginn (and anyone else) — Heimdall never assumes who its caller is

### Non-Goals (v1)

- No cloud STT/TTS. Out of scope philosophically; local-first is the point
- No LLM logic, no prompts, no retrieval — that's Huginn/Muninn territory
- No wake word requirement. Optional later milestone via openWakeWord; not a launch blocker
- No cross-device sync of audio. Text leaves the plugin; audio does not

---

## 2. Architectural Principle

**Own the speech, expose the service.** Heimdall is architected as three layers with hard boundaries:

```
┌─────────────────────────────────────────────────┐
│ 3. Integration API  (public plugin surface)    │
│    onTranscription() · speak() · state events   │
├─────────────────────────────────────────────────┤
│ 2. Engine Abstraction  (adapter registry)       │
│    stt: { transcribe(audio) → text }           │
│    tts: { synthesize(text) → audio, streaming } │
├─────────────────────────────────────────────────┤
│ 1. Audio I/O  (capture · VAD · playback · PTT)  │
└─────────────────────────────────────────────────┘
```

Layers communicate only downward. The integration API never touches a microphone; the audio layer never knows a URL. Everything in between is pluggable config.

Why this shape: Electron gives us Chromium's `getUserMedia`/WebAudio in-process, so capture/playback live in the plugin. Everything model-shaped stays behind local HTTP services, so swapping engines is a settings change, not a code change.

---

## 3. Module Design

```
heimdall/
├── capture/          # AudioWorklet capture, 16 kHz mono PCM
│   ├── hotkey.ts     # push-to-talk binding (Mod+Shift+H default?)
│   ├── vad.ts        # Silero VAD gating, speech-boundary segmentation
│   └── wake.ts       # (later) openWakeWord hook — stubbed now
├── playback/
│   ├── queue.ts      # ordered TTS playback, sentence-chunk granularity
│   └── bargein.ts    # VAD monitors during playback → kill switch
├── stt/
│   ├── types.ts      # SttEngine interface
│   ├── openai.ts     # /v1/audio/transcriptions-compatible adapter ← build first
│   └── whispercpp.ts # dedicated whisper.cpp server adapter (model swap, params)
├── tts/
│   ├── types.ts      # TtsEngine interface (+ supportsStreaming())
│   ├── openai.ts     # /v1/audio/speech-compatible adapter ← covers Kokoro servers
│   └── piper.ts      # minimal HTTP wrapper for a local Piper server
├── text/
│   └── sanitize.ts   # Markdown → spoken text (wikilinks, emphasis, symbols)
├── api.ts            # public API surface for sibling plugins
├── settings.ts       # profiles, engines, models, voices
└── main.ts
```

### 3.1 Capture

- **AudioWorklet** to a ring buffer; resample to 16 kHz mono at source — that's Whisper-native and never think about it again
- **Push-to-talk** is the v1 interaction. A hotkey toggles recording; key-up flushes the buffer to STT. Dead simple, zero false triggers, usable day one
- **VAD is non-negotiable even in PTT mode.** Silero VAD trims leading/trailing silence and rejects pure-noise recordings. Whisper *will* hallucinate confidently on silence — the famous "Thank you for watching" phantom — and VAD is the vaccine
- Continuous mode (later): VAD-driven segmentation, 2–5 s chunks sent on speech boundaries, partial transcription display

### 3.2 STT Engines

| Adapter | Target | Notes |
|---|---|---|
| `openai.ts` | any server speaking `/v1/audio/transcriptions` | One adapter covers whisper.cpp's server, Speaches, LocalAI, faster-whisper wrappers that emulate the API. **Build this first; it may be the only one needed** |
| `whispercpp.ts` | whisper.cpp server directly | Worth a dedicated adapter for params the OpenAI shape doesn't carry: model hot-swap, int8 quantization flags, language hints |

Config surface per engine: endpoint URL, API key field (leftover habit; blank for local), model name, language hint (auto-detect vs pinned `en`), temperature (default 0 for determinism), initial prompt (vault glossary terms injected later — nice Muninn synergy).

### 3.3 TTS Engines

| Adapter | Target | Notes |
|---|---|---|
| `openai.ts` | any server speaking `/v1/audio/speech` | Kokoro server wrappers (kokoro-fastapi et al.) largely conform. Voice selection passes through naturally |
| `piper.ts` | local Piper HTTP server | Fallback workhorse; the Latitude 5400 profile points here |

`TtsEngine` exposes `supportsStreaming()` — sentence-boundary streaming for backends that accept it, full-text synthesis and queue otherwise.

### 3.4 Text Sanitization (deceptively important)

Huginn replies in Markdown. Kokoro will faithfully read your formatting aloud. The sanitizer runs before any TTS call:

- Wikilinks `[[Note|display]]` → display text; bare `[[Note]]` → Note
- Strip `*emphasis*`, `**bold**`, `` `code` `` markers (keep contents)
- Headings/strikethrough/table pipes → collapse or rephrase pragmatically
- Symbols: `→` → "to", `~` prefix → "approximately", currency/em-dash handling
- Markdown code *blocks* — decision needed: skip entirely? Summarize with "code block omitted"? Open question for Huginn's reply style

### 3.5 Playback & Barge-in

- Ordered queue, playback starts on first chunk without waiting for full synthesis (when streaming supported)
- **Barge-in is the single biggest UX differentiator:** VAD stays armed during playback; speech detected → cancel queue, fire `interrupted` event, resume capture focus. Feels like conversation. Without it, TTS feels like voicemail
- Modest ducking of other app audio if feasible; investigate Electron audio-focus APIs, don't promise it

---

## 4. Public API (Integration Layer)

Sibling plugins reach Heimdall through Obsidian's plugin-instance access (`app.plugins.plugins['heimdall']?.api` — the same pattern Meta Bind & co. use), with a typed export:

```ts
interface HeimdallApi {
  // Subscription model — Huginn listens for text, Muninn could too someday
  onTranscription(cb: (t: TranscriptionResult) => void): Unsubscribe;
  // Request a stretch of speech (PTT mode change or programmatic capture)
  requestCapture(opts?: CaptureOptions): Promise<TranscriptionResult>;
  // Speak text; returns handle supporting cancellation
  speak(request: SpeakRequest): SpeakHandle;
  // State events: idle | capturing | transcribing | speaking
  onStateChange(cb: (s: HeimdallState) => void): Unsubscribe;
  // Capability probe for callers to adapt UX
  capabilities(): { stt: boolean; tts: boolean; streamingTts: boolean };
}
```

Design notes:

- `requestCapture()` exists so Huginn can drive mic grabs without knowing how capture works — for dictating into a specific note/field
- Multiple subscribers allowed; transcription fan-out is cheap
- `SpeakHandle.cancel()` lets Huginn kill TTS on its own volition (e.g., user sends new message mid-playback)
- **Clipboard injection** ships as a settings-off fallback for plugins that don't integrate — bulletproof, dumb, useful for the gap before Huginn adopts the API

---

## 5. Configuration

Two concepts: **engines** and **profiles**.

```yaml
# Conceptual — actual shape TBD in settings.ts
profiles:
  desktop:                     # RTX 4070 machine
    stt: { adapter: openai-compat, endpoint: http://localhost:8080,
           model: distil-large-v3, lang: auto, temp: 0 }
    tts: { adapter: openai-compat, endpoint: http://localhost:8880,
           voice: af_heart, stream: true }
  laptop:                       # Latitude 5400
    stt: { adapter: openai-compat, endpoint: http://localhost:8080,
           model: small-int8, lang: en }
    tts: { adapter: piper, endpoint: http://localhost:5000,
           voice: en_GB-alba-medium, stream: false }
active_profile: desktop
interaction:
  mode: ptt                     # ptt | continuous (later)
  hotkey: Mod+Shift+H
  barge_in: true
  vad_sensitivity: normal
```

- Profiles are per-machine presets, swappable from the ribbon or command palette — practical since the two rigs have very different ceilings
- Model/voice pickers validate availability by probing the configured endpoint (a "test connection" button per engine is mandatory; silent misconfiguration is the #1 support headache for this kind of plugin)
- Settings UI must survive endpoints being down — degrade gracefully to "configured but unreachable," never crash the pane

---

## 6. Hardware & Latency Expectations

Rough targets, to be validated empirically:

- **Desktop (RTX 4070):** faster-whisper with distil-large-v3 via CUDA — comfortably under real-time; PTT round-trip target < 1 s for short utterances. The dominant latency term is chunk length, not model speed, so tune segmentation before shrinking the model
- **Latitude 5400 (CPU):** whisper.cpp `small` int8; expect adequate-not-snappy; pinned `en` buys speed. TTS via Piper, which is light enough to feel instant by comparison
- Streaming TTS with sentence chunking feels ~2× more responsive than wait-then-play even when total synth time is identical. Prioritize the queue design accordingly

---

## 7. Roadmap

**M0 — Skeleton** *(now-ish, alongside Huginn pre-alpha)*  
Plugin scaffold, settings schema, engine interfaces (`SttEngine`, `TtsEngine`), openai-compat adapters, "test connection" wiring.

**M1 — Push-to-talk works**  
AudioWorklet capture, PTT hotkey, VAD trim, single-shot transcription, insert into active note or clipboard (proves the pipeline end-to-end with zero Huginn involvement).

**M2 — TTS + sanitizer**  
Markdown sanitizer, Kokoro via openai-compat, playback queue, speak command ("read selection" / "read note" — independently useful, arguably the killer feature for non-Huginn users too).

**M3 — Public API + barge-in**  
`api.ts` exported, barge-in kill switch, state events, capability probe. Huginn integration becomes possible.

**M4 — Continuous mode** *(deferred deliberately)*  
VAD segmentation loop, partial results, wake word experiment (openWakeWord). Deferred because it's the riskiest surface: privacy foot-guns (always-on mic needs explicit, visible state + tray indicator) and hallucination-on-noise issues compound here.

Sequencing rationale: M1 and M2 each deliver standalone value without Huginn, which is exactly the right property for a dependency of a pre-alpha project. Nothing in Heimdall should block on Huginn; ideally the reverse is eventually true only lightly.

---

## 8. Risks & Open Questions

1. **Electron audio quirks** — mic permission flow differs per OS and package format (Flatpak portals on Garuda could bite). Needs early spike testing on both machines.
2. **Silero/onnxruntime-VAD in-plugin** vs. server-side VAD — in-plugin keeps the dependency tree Node-side; verify feasibility in the Electron main process early.
3. **Microphone state indicator** — continuous mode requires unmistakable UI signal (ribbon icon, status bar, maybe OS-level). Privacy trumps convenience here; design before M4, not during.
4. **OpenAI-compat drift** — the "lingua franca" adapters depend on servers' imperfect conformance; keep adapter tolerant, log mismatched shapes loudly.
5. **Should Muninn care?** — Transcription of dictated notes feeding the indexer is obvious Muninn synergy, but keep it opt-in and far from v1.
6. **Code-block reading policy** in the sanitizer — undecided; revisit with Huginn's reply format in hand.
7. **Naming discipline** — temptation to add transcription *features* (summarize what I heard, store transcripts) exists. Resist; that's Huginn's job. Heimdall listens. That's the contract.

---

## Appendix: Existing Stack Alignment

Already running locally and assumed as the baseline: Kokoro TTS service (primary voice target); Whisper-family STT assumed deployable via whisper.cpp server and/or faster-whisper wrapper, both OpenAI-API-shaped. Heimdall therefore consumes what's already proven on this desk, and adds no new model dependencies beyond optional openWakeWord.
