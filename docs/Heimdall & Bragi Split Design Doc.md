# Heimdall & Bragi — Design Notes

**Status:** Early concept / pre-design — split-service architecture  
**Siblings:** Muninn (AI vault indexing — beta-workable), Huginn (AI assistant — pre-alpha)  
**Roles:**
- **Heimdall** — the listener. Speech-to-text for Obsidian. Configurable local Whisper-class backends, exposed to sibling plugins as a service
- **Bragi** — the speaker. Text-to-speech for Obsidian. Configurable local backends (Kokoro-class, Piper fallback), exposed as a service
- Shared core library ("the torso") carries audio plumbing both need

---

## 1. Purpose & Mythology Audit

Heimdall hears the grass grow; he does not speak. Bragi carves runes on his tongue; he does not listen. The names map to mechanics honestly:

- **Heimdall** owns the microphone. Capture, VAD, transcription. Nothing about him plays audio.
- **Bragi** owns the speakers. Sanitization, synthesis, playback queues. Nothing about him captures audio.
- **A shared core** exists because one physical microphone serves two masters: Heimdall captures through it, and Bragi's barge-in (stop speaking when the user talks) needs VAD running on the *same* stream during playback.

Both are local-first, config-driven, and consumable by Huginn — independently. Huginn can exist with only one of the pair.

### Goals

- Two plugins (or one codebase, two faces — see §2) with clean independent contracts
- Heimdall: Whisper-class STT via any OpenAI-`/v1/audio/transcriptions`-compatible server, dedicated whisper.cpp adapter, push-to-talk first, VAD throughout
- Bragi: OpenAI-`/v1/audio/speech`-compatible adapter covering Kokoro servers, plus Piper; streaming and queued playback; Markdown sanitization; barge-in
- Hardware profiles for RTX 4070 desktop and Latitude 5400

### Non-Goals (v1)

- No cloud STT/TTS, full stop
- No LLM logic — Huginn's territory; neither plugin prompts, retrieves, or summarizes
- No wake word in v1 (openWakeWord as a later Heimdall milestone)
- Neither plugin stores transcripts or audio beyond transient buffers — Heimdall listens, he doesn't keep a diary

---

## 2. Architectural Shape: One Codebase, Two Faces

Two *plugins*, one repository, a shared core library. Rationale:

- **Separate plugins** so lifecycles, permissions (mic!), failure domains, and adoption paths are independent. A user wanting "read my notes aloud" installs Bragi alone and never sees a mic permission dialog. A user wanting dictation gets Heimdall without owning TTS at all
- **One codebase** because the hard problems are shared: AudioWorklet capture, Silero VAD, device management, barge-in coordination. Duplicating the audio engine in two plugins is how you get two plugins that fight over the microphone

```
obsidian-norse/                    # monorepo
├── core/                          # "@norse/audio" — the shared torso
│   ├── capture/                   # AudioWorklet, resample 16k mono, ring buffer
│   ├── vad.ts                     # Silero VAD wrapper (single instance per device)
│   ├── devices.ts                 # mic enumeration, exclusive-ish access arbiter
│   ├── hotkeys.ts                 # PTT bindings
│   └── events.ts                  # typed bus: speech-start/stop, interrupt
├── heimdall/                      # plugin: listening
│   ├── stt/
│   │   ├── types.ts               # SttEngine interface
│   │   ├── openai.ts              # /v1/audio/transcriptions compat ← build first
│   │   └── whispercpp.ts          # whisper.cpp server (model swap, params)
│   ├── modes/
│   │   ├── ptt.ts                 # push-to-talk, v1
│   │   └── continuous.ts          # VAD-segmented, later milestone
│   ├── api.ts                     # public API
│   └── settings.ts
├── bragi/                         # plugin: speaking
│   ├── tts/
│   │   ├── types.ts               # TtsEngine interface (+ supportsStreaming())
│   │   ├── openai.ts              # /v1/audio/speech compat ← covers Kokoro
│   │   └── piper.ts               # minimal local Piper HTTP wrapper
│   ├── text/
│   │   └── sanitize.ts            # Markdown → spoken text
│   ├── playback/
│   │   ├── queue.ts               # ordered, sentence-chunked
│   │   └── bargein.ts             # subscribes to core VAD during playback
│   ├── commands/                  # read selection / read note / stop speaking
│   ├── api.ts                     # public API
│   └── settings.ts
└── odin/                          # (future) optional orchestrator — see §8
```

**The microphone rule:** exactly one component in `core` owns device access. Heimdall requests capture sessions; Bragi never touches the capture path — it *subscribes* to core's VAD events while playing, and fires interrupts upstream. If both plugins are installed, core arbitrates. If only Bragi is installed, core still runs its VAD for barge-in (that's the one case Bragi needs mic access — surfaced transparently in Bragi's settings).

---

## 3. Heimdall — Listening

### 3.1 Capture

- AudioWorklet → 16 kHz mono PCM at source (Whisper-native; never convert downstream)
- **Push-to-talk is v1:** hotkey down records, key-up flushes to STT. Zero false triggers, usable day one
- **Silero VAD runs even in PTT mode** — trims leading/trailing silence, rejects noise-only clips. Whisper hallucinates confidently on silence ("Thank you for watching" is the canonical phantom); VAD is the vaccine
- Continuous mode is a later milestone (see roadmap): VAD-driven 2–5 s segmentation on speech boundaries, partial results. Requires an unmistakable active-mic indicator (ribbon + status bar + optionally OS tray) — designed *before* the milestone, not during it

### 3.2 STT Engines

| Adapter | Target | Notes |
|---|---|---|
| `openai.ts` | any `/v1/audio/transcriptions` server | Covers whisper.cpp's server, Speaches, LocalAI, faster-whisper wrappers. **Build first; may be the only one needed** |
| `whispercpp.ts` | whisper.cpp server directly | For params the OpenAI shape omits: model hot-swap, quantization flags, language hints |

Per-engine config: endpoint URL, API key field (blank for local; future-proofing), model name, language (auto vs pinned `en`), temperature (0 default), initial prompt — vault glossary injection here is a natural Muninn synergy, later.

### 3.3 Heimdall Public API

```ts
interface HeimdallApi {
  onTranscription(cb: (t: TranscriptionResult) => void): Unsubscribe;
  requestCapture(opts?: CaptureOptions): Promise<TranscriptionResult>; // programmic PTT burst
  onSpeechActivity(cb: (a: SpeechActivity) => void): Unsubscribe;     // powers Bragi's barge-in
  onStateChange(cb: (s: HeimdallState) => void): Unsubscribe;         // idle | capturing | transcribing
  capabilities(): { stt: boolean; continuous: boolean };
}
```

Notes: multiple subscribers allowed (fan-out is cheap); `requestCapture()` lets Huginn dictate into a specific field without knowing how capture works; `onSpeechActivity` is the contract Bragi consumes — it's Heimdall's ears made available to the rest of the family.

### 3.4 Heimdall Settings & Profiles

```yaml
profiles:
  desktop:                 # RTX 4070
    stt: { adapter: openai-compat, endpoint: http://localhost:8080,
           model: distil-large-v3, lang: auto, temp: 0 }
  laptop:                  # Latitude 5400
    stt: { adapter: openai-compat, endpoint: http://localhost:8080,
           model: small-int8, lang: en }
interaction:
  mode: ptt                # ptt | continuous (later)
  hotkey: Mod+Shift+H
  vad_sensitivity: normal
fallback_clipboard: true   # if no consumer API present, paste transcription
```

Profiles are per-machine presets, swapped from command palette. Mandatory "test connection" per engine — silent misconfiguration is the #1 support headache for this class of plugin. Settings pane degrades gracefully to "configured but unreachable"; never crashes.

---

## 4. Bragi — Speaking

### 4.1 TTS Engines

| Adapter | Target | Notes |
|---|---|---|
| `openai.ts` | any `/v1/audio/speech` server | Kokoro wrappers (kokoro-fastapi et al.) largely conform; voice selection passes through |
| `piper.ts` | local Piper HTTP server | Lean fallback; the laptop profile points here |

`TtsEngine` exposes `supportsStreaming()` — sentence-boundary streaming where the backend allows, full-text synthesis and queue otherwise. Sentence-chunked streaming feels ~2× more responsive even when total synth time is identical; the queue is designed around chunk granularity from day one.

### 4.2 Text Sanitization (deceptively important)

Consumers hand Bragi raw Markdown. Kokoro will faithfully read your asterisks. The sanitizer runs before any synthesis:

- Wikilinks `[[Note|display]]` → display text; bare `[[Note]]` → Note
- Strip emphasis/bold/code markers, keep contents
- Headings, strikethrough, table pipes → collapse pragmatically
- Symbols: `→` → "to", `~` → "approximately", em-dash and currency handling
- **Open question:** code *blocks* — read aloud, skip, or announce "code block omitted"? Depends on Huginn's eventual reply style; parked

### 4.3 Playback & Barge-in

- Ordered playback queue; starts on first chunk (streaming backends), never waits for full synthesis
- **Barge-in is the single biggest UX differentiator:** while playing, Bragi subscribes to core VAD events (`onSpeechActivity` from Heimdall, or core-direct if Heimdall isn't installed). Speech detected → cancel queue, fire `interrupted`, release priority. Without barge-in, TTS feels like voicemail; with it, conversation
- Priority/ownership model: only one voice at a time, last requester wins on conflict, `SpeakHandle.cancel()` lets consumers kill their own utterances

### 4.4 Bragi Public API

```ts
interface BragiApi {
  speak(req: SpeakRequest): SpeakHandle;               // req: { text, voice?, priority? }
  stopAll(): void;
  onStateChange(cb: (s: BragiState) => void): Unsubscribe; // idle | speaking
  capabilities(): { tts: boolean; streaming: boolean; voices: () => Promise<string[]> };
}
```

Standalone commands ship regardless of any sibling plugin: "Read selection aloud", "Read note aloud", "Stop speaking". Arguably Bragi's killer feature for non-Huginn users — it justifies existence on its own.

### 4.5 Bragi Settings & Profiles

```yaml
profiles:
  desktop:  { tts: { adapter: openai-compat, endpoint: http://localhost:8880,
                     voice: af_heart, stream: true } }
  laptop:   { tts: { adapter: piper, endpoint: http://localhost:5000,
                     voice: en_GB-alba-medium, stream: false } }
barge_in: true
sanitize: { level: standard }   # minimal | standard | aggressive
```

Same profile/test-connection/graceful-degradation discipline as Heimdall. Note Bragi needs mic access *only* when barge-in is enabled and Heimdall is absent — stated plainly in settings so the permission request is never a surprise.

---

## 5. Integration Topology

```
        ┌──────────────┐          ┌──────────────┐
        │    Huginn    │          │    Muninn    │
        └──┬────────▲──┘          └──────▲───────┘
   speak()│        │onTranscription     │ (future, opt-in)
           ▼        │                    │
        ┌───────────┴────┐      ┌────────┴───────┐
        │     Bragi      │◄─────┤    Heimdall    │
        │   (speaking)   │ VAD  │   (listening)  │
        └───────▲────────┘ events└───────▲────────┘
                │        ┌───────────────┘
                └────────┴───────────────────
                 ┌──────────────────────┐
                 │   @norse/audio core  │  ← one mic owner, one VAD
                 └──────────────────────┘
```

- Huginn subscribes to Heimdall for ears, calls Bragi for a mouth — and functions with either one alone
- Bragi consumes Heimdall's `onSpeechActivity` when present; falls back to core VAD direct subscription when Heimdall isn't installed (both installed is the happy path)
- The inter-plugin bridge is Obsidian's conventional `app.plugins.plugins['heimdall']?.api` access with typed exports — plus clipboard fallbacks during the transition while Huginn is pre-alpha
- Clipboard fallback setting on Heimdall ("paste transcription into active note") means the whole pipeline is testable end-to-end with zero sibling plugins

---

## 6. Hardware & Latency Expectations

Rough targets, to be validated empirically:

- **Desktop (RTX 4070):** faster-whisper distil-large-v3 via CUDA — comfortably under real-time; PTT round-trip target < 1 s for short utterances. Dominant latency term is chunk length, not model speed — tune segmentation before shrinking the model. Kokoro streaming from the existing server
- **Latitude 5400 (CPU):** whisper.cpp `small` int8, pinned `en`; adequate-not-snappy. Piper TTS, which is light enough to feel instant

---

## 7. Roadmap

Deliberately ordered so **each milestone ships standalone value** — neither plugin blocks on Huginn, which is exactly right for dependencies of a pre-alpha project.

**M0 — Skeletons** *(now)*  
Monorepo scaffold, `@norse/audio` core interfaces, both plugins' settings schemas, openai-compat adapters on both sides, "test connection" wiring.

**M1 — Bragi reads aloud** *(first shippable; easiest win)*  
Sanitizer, Kokoro via openai-compat, playback queue, read-selection/read-note/stop commands. No mic, no capture, no permissions — pure win.

**M2 — Heimdall push-to-talk**  
AudioWorklet capture, PTT hotkey, VAD trim, single-shot transcription → active note or clipboard. End-to-end dictation with zero siblings installed.

**M3 — The family hookup**  
Public APIs stabilized, Huginn subscribes/calls, barge-in via `onSpeechActivity`, state events, capability probes.

**M4 — Heimdall continuous mode** *(deferred deliberately)*  
VAD segmentation loop, partial results, wake-word experiment (openWakeWord). Highest-risk surface: always-on mic demands explicit visible state (ribbon + status bar + tray), and hallucination-on-noise compounds here.

**M5 — Odin (optional, later)**  
A thin orchestrator surface — settings/profiles in one place, cross-plugin routing (dictate-to-Huginn as one gesture). Name reserved; nothing built; the seam already exists in `core`.

Sequencing note: Bragi-before-Heimdall is intentional inversion of the usual "input first" instinct — TTS is lower-risk, needs no permissions, works with the already-running Kokoro server, and produces a demoable result fastest. It also de-risks the playback/queue code before capture complexity arrives.

---

## 8. Risks & Open Questions

1. **Dual-plugin mic arbitration** — the single trickiest bit of this split. If both plugins are installed, `core` must arbitrate capture sessions vs. Bragi's passive VAD listening. Mitigation: mic ownership lives *only* in core, exercised in tests with both plugins simulating contention.
2. **Electron audio quirks** — mic permission flow differs per OS/package format (Flatpak portals on Garuda could bite). Early spike on both machines, ideally during M2 prep.
3. **Silero/onnxruntime-VAD in-plugin vs. server-side** — in-plugin keeps the tree Node-side; verify feasibility in the Electron main process early.
4. **OpenAI-compat drift** — the lingua-franca adapters depend on imperfect server conformance; keep adapters tolerant, log mismatched shapes loudly.
5. **Active-mic indicator for M4** — privacy trumps convenience; design the unmistakable "listening" UI before continuous mode, not during.
6. **Code-block reading policy** in Bragi's sanitizer — undecided; revisit with Huginn's reply format in hand.
7. **Scope discipline** — Heimdall must not summarize or store transcripts; Bragi must not interpret or reply. The moment either grows an opinion, it's leaking into Huginn's job. The mythology is the contract: ears, tongue, memory, thought — four organs, one organism, none of them the brain twice.

---

## Appendix: Existing Stack Alignment

Already running locally, assumed as baseline: **Kokoro TTS server** (primary Bragi voice target, OpenAI-API-shaped wrappers exist). **Whisper-family STT** deployable via whisper.cpp server and/or faster-whisper wrapper — both OpenAI-API-shaped, so Heimdall's first adapter targets what's proven on this desk. No new model dependencies beyond optional openWakeWord (M4).
