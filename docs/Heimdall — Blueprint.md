# Heimdall — Blueprint

**Status:** durable build-spec — the working design-detail apparatus (authored 2026-12-11)
**Relationship to the design doc:** the design doc (`Heimdall — Document Conversion Design Doc.md`) is the original, durable canon. This blueprint is durable too, and is the source from which the design doc will be updated — with design details, not only rulings (§0).
**Authority:** executor-authored *proposal*. Nothing here authorizes code, fixtures, commits, pushes, versions, or releases. Rulings remain Dan's verbatim acts. Open choices were marked **GATE §G-n**; all five were ruled 2026-12-11 — record: [`decisions/adr-01.md`](decisions/adr-01.md) (§13).

---

## 0. The two-document law

- **Design doc** = design law: purpose, doctrines, ruled shape decisions, risks. Original; never superseded; never renumbered away.
- **Blueprint** = build detail: contracts, module layout, thresholds, schemas, fixture seams, milestone acceptance. Working spec; grows as legs get ruled and land.
- **Graduation (blueprint → design doc):** when a blueprint detail becomes law — by Dan's ruling or by landing-and-proven code — the design doc receives a dated update carrying that detail (design law at full detail, distilled from the blueprint row named in the update). The blueprint keeps the working form; the design doc keeps the law. Neither restates the other's territory beyond a pointer; the grep test applies to the ruling's distinguishing words, naming the graduation source ("from Blueprint §n").

## 1. Repository shape

Mirrors Bragi's discipline (measured against `Bragi/src/`, 2026-12-11): mythology at plugin-identity level only; descriptively-named modules; blob-URL worker bootstrap (Heimdall is the fourth consumer: pdfjs worker, tesseract worker — same family solution); settings that degrade malformed data per field, never throw; adapters split request-shape from send so seams are fixture-decidable without a server; health probes short-TTL and bounded; `&&`-joined fixture chain in `package.json`.

```
src/
  main.ts            — plugin wiring: commands, menus, ribbon, settings pane
  settings.ts        — defaultSettings / normalizeSettings / serializeSettings
  core/types.ts      — shared contracts (§2)
  core/log.ts        — conversion-log record shape + storage (§9)
  pipeline/triage.ts       — text-layer probe, gibberish verification, image sniff, EXIF
  pipeline/rasterize.ts    — DPI selection + scale math (pure), page-by-page render call
  pipeline/preprocess.ts   — per-engine-class profiles (§6.3)
  pipeline/postprocess.ts  — dehyphenation, ligature cleanup, confidence marking (§6.4)
  dispatch/classify.ts     — content-class classification (pure, on grayscale arrays)
  dispatch/route.ts        — fitness table routing, escalation, VLM sanity (§7)
  engines/pdfjs.ts         — deterministic text-layer path (own bundle, pinned version)
  engines/tesseract.ts     — floor: worker bootstrap, lang resolution, pack validation
  engines/openai-vlm.ts    — /v1/chat/completions + base64 image (request-split seam)
  engines/openai-ocr.ts    — OCR/document-server candidates (§5.4)
  queue/state.ts           — job/checkpoint schema, persistence, resume (§8)
  queue/runner.ts          — serial execution, failover down the ladder, cancel
  assemble/note.ts         — provenance frontmatter, page separators, embed interleaving (§6.5)
  langs/                   — vendored tessdata (§10, not a module)
```

**Standalone:** no `api.ts`, no door, no sibling contracts (design doc §1). Family communication is the vault itself — converted notes are ordinary files Muninn eats.

## 2. Core contracts

```ts
export type SourceKind = "pdf" | "image";
export type ContentClass = "born-digital" | "dense" | "sparse" | "handwritten" | "ambiguous";
export type EngineId = "pdfjs" | "tesseract-fast" | "tesseract-best" | "vlm" | "ocr-server";

export interface PageResult {
    page: number;              // 1-based
    text: string;              // transcribed text, postprocessed
    engine: EngineId;          // engine that produced the final text
    escalations: EngineId[];   // engines tried before final, in order
    medianConf: number | null; // tesseract median word confidence; null for pdfjs/VLM
    words: number;             // word count of final text
}

export interface ConversionError {
    page: number | null;       // null = document-level failure (triage, unpack)
    reason: string;            // e.g. "unsupported-format (HEIC)", "vlm unreachable", "pack-mismatch"
}

export interface Job {
    id: string;                // stable id, used as state filename
    sourcePath: string;        // vault-relative path of the source file
    outPath: string;           // resolved destination note path (conflict policy applied at resolve)
    pagesTotal: number | null; // null for images = 1
    pagesDone: PageResult[];   // checkpoints, append-on-complete — resume skips these
    error: ConversionError | null;
    status: "pending" | "running" | "done" | "failed" | "cancelled";
    startedAt: string;         // ISO
}

export interface Provenance {
    sourcePath: string;
    convertedAt: string;       // ISO
    pages: number;
    enginesPerPage: EngineId[];        // parallel to pages 1..N
    confidence: number | null;         // mean of medianConf where available; null = pdfjs-only note
}
```

`assemble/note.ts` renders `Provenance` into frontmatter (§6.5); provenance is receipts, not opinions — it never carries interpretive fields.

## 3. Settings schema (Bragi b-f01 discipline: per-field degrade, never throw)

```ts
export interface HeimdallSettings {
    candidates: OcrCandidate[];           // ordered ladder — §5.2
    maxConcurrency: number;               // default 1; ceiling 2 (VRAM courtesy, design §3.1)
    dpi: { ocr: number; neural: number; vlmLongEdge: number }; // defaults 300 / 150 / 1536
    confidenceThreshold: number;          // default 60 — escalation + marking share it
    confidenceMarking: boolean;           // on by default
    outputFolder: string;                 // default "Conversions"
    placeAsSibling: boolean;              // default false
    conflictPolicy: "append" | "overwrite"; // default "append"
    folderRecursion: boolean;             // default false ("surprise recursive scans are unfriendly")
    pasteDropOcr: boolean;                // default false — clipboard autonomy off
    langs: string[];                      // installed pack ids, default ["eng-fast", "eng-best"]
    stripMarksHotkey: string;             // default "" (unset)
}
```

Defaults: candidates `[]` (floor covers zero-config), the rest as commented. `normalizeSettings(undefined|{})` = defaults; malformed entries dropped or rejected to default per field, exactly Bragi's shape. Round-trip `serialize → parse → normalize` lands identical.

## 4. Engines

### 4.1 pdfjs (deterministic basement)
- Own bundled `pdfjs-dist`, pinned version, worker via blob-URL pattern; never Obsidian's internal instance (no-piggyback law).
- Text extraction per page: items with `chars`, coordinates, font size, transform — kept, not flattened (needed by triage verification and M4 position-sorting).
- **Gibberish verification (mandatory before trusting a layer):** sample up to 200 words from the page's layer; a word is *plausible* if it matches `/[A-Za-z]/`, length ≤ 14, and contains a vowel; trust the layer iff plausible-ratio ≥ 0.70 (tunable). Below that → page treated as scanned, goes to the OCR ladder.

### 4.2 tesseract floor
- tesseract.js vendored; `workerPath`/`corePath`/`langPath` pinned to local asset paths — zero runtime fetches (Local Capability Directive).
- Packs under `langs/` (§10). `eng-fast` = triage/first-pass probe; `eng-best` = shipped-quality floor. Per-page role chosen by dispatcher (§7), not globally.
- Per-page call config resolved as a pure object before the worker call (fixture seam §11): `{ lang, psm, tessName }`. PSM default `AUTO` (3); `UNIFORM_BLOCK` (6) selectable per invocation hint.
- **Pack compatibility validation at load:** traineddata version vs wasm core checked per pack; stale packs disabled visibly in settings + log, never a mid-conversion crash.
- **Install-time vendor completion:** conform 2026-12-13 — ruling lives in the design doc's dated update 2026-12-13 (working form: `engines/tesseract.ts` `installAssets`). Corrupt/stale refresh path open — docket HD14.
- **Vendor integrity: detect + refresh:** dated act 2026-12-15 lives in the design doc's dated update 2026-12-15 (working form: `engines/tesseract.ts` — `EXPECTED_SIZES` measured receipts, `isAssetIntact`, `installAssets` refresh); docket HD14 carries the status. Folder-guard leg shape RULED 2026-12-15 (adapter family) — ruling: design doc dated design act 2026-12-15 "vendor folder guard: adapter family (docket HD16)"; the item stays OPEN, packet not authored, docket HD16 carries the status.

### 4.3 OpenAI-VLM adapter (sparse scenes, handwriting — M5-gated surface)
- Request seam split from send, Bragi `buildTranscriptionRequest` style:
  `buildChatRequest(c, image): { url, body }` — body is `/v1/chat/completions` with one `image_url` base64 part and the verbatim-prompt text part; `max_tokens` set from word-mass estimate (§7.3); temperature 0.
- **Prompt is contract enforcement:** "Transcribe this page verbatim. Preserve reading order. Output text only. Do not summarize, comment, or skip content."
- Send: timeout 30 s (tunable), one retry, then failover down the ladder (§8). Health: bounded 4 s GET `/models`, TTL-cached, same machinery as Bragi.
- No confidence scores exist for chat completions; the log records engine + route decisions instead (design §4 step 5).

### 4.4 OCR/document-server candidate (Surya/Docling class — M3)
- First shape implemented: OpenAI-protocol `/v1/chat/completions` with image part (same request builder, server-specific model name). Server-native endpoints (non-OpenAI wire formats): **ruled 2026-12-11 (adr-01 item 3)** — standard endpoints ship; the native-dialect face stays unopened unless something arises, and no native payload is proposed until a later act names a concrete server.
- Dense-row fitness (§7) applies to healthy server candidates; they outrank tesseract for dense pages when reachable.

## 5. Candidate ladder and failover

### 5.1 Candidate record
```ts
export interface OcrCandidate {
    endpoint: string;   // e.g. "http://127.0.0.1:11434/v1"
    model: string;
    kind: "vlm" | "ocr-server";
    auth?: string;      // optional bearer token; user's own door only
}
```

### 5.2 Routing order (per page)
`ocr-server (healthy) → vlm (healthy, iff fit §7.3) → tesseract-best → tesseract-fast`, where:
- dense class never uses `vlm` (absolute rule; the ladder collapses to server→best→fast);
- sparse/handwritten may start at `vlm` if healthy (M5-gated; until M5 lands, sparse behaves as dense);
- every "down" or "unconfigured" falls to the floor — the floor is always available, zero-config.

### 5.3 Concurrency
Serial default (`maxConcurrency: 1`). Ceiling 2. Local tenants share VRAM; courtesy is the resource, not rate limits.

## 6. Pipeline stages (concrete)

### 6.1 Triage (free, always first)
- PDF: open with pdfjs; per-page text-layer probe + §4.1 verification.
- Image: sniff format from magic bytes (PNG/JPEG/WEBP/TIFF/BMP supported); HEIC rejected with a clear message ("HEIC not supported — convert to PNG/JPEG first"); EXIF orientation applied before anything else.
- Doctrine enforced in code order: triage free, dispatch cheap, engines expensive.

### 6.2 Rasterization (pure math first, render behind the seam)
- `scaleFor(engineClass, dpi): number` = `targetDPI / 72` (pdfjs default 72 is the silent killer).
- DPI per class: OCR 300, neural 150, VLM resized to `vlmLongEdge` (1536) on the long edge before send.
- Render page-by-page; a document-level render call is a defect, not an optimization.

### 6.3 Preprocessing profiles (per engine-class — never shared)
- **tesseract profile:** grayscale → deskew (projection-profile variance over ±4°, tolerance ±2° degrades badly — named devil) → light contrast normalization. v1 ships exactly these three; OSD handles 90° rotation.
- **neural/VLM profile:** EXIF-fix only, otherwise hands off. Hard binarization here is a defect (destroys stroke info).

### 6.4 Postprocess (OCR text → note text)
- **Dehyphenation:** a line ending in `-` followed by a continuation line starting lowercase → join without the hyphen or the line break (`/(\w)-\s*\n\s*(?=[a-z])/g` → `$1`; the lookahead is zero-width), applied before whitespace collapse.
- **Ligature/artifact cleanup:** ﬁ→fi, ﬂ→fl, ﬀ→ff, ﬃ→ffi, ﬄ→ffl; control chars stripped; runs of spaces collapsed to one.
- **Confidence marking:** word runs whose local median conf < `confidenceThreshold` (default 60) wrapped in `==…==` (renders native highlight in reading view; plain source). Only tesseract paths can mark; pdfjs/VLM text never gets marks.
- **Strip command** ("Strip confidence marks from note"): removes `==` wrappers, leaves inner text. User's own highlights are indistinguishable — provenance frontmatter is the declared mitigation (accepted vehicle, design §5).

### 6.5 Assembly
- Multipage bodies separated by `---` between page bodies.
- Frontmatter (YAML, keys namespaced to avoid collision):
```yaml
---
heimdall-source: "scans/invoice.pdf"
heimdall-converted: 2026-12-11T14:02:00Z
heimdall-pages: 12
heimdall-engines: ["pdfjs", "tesseract-fast→tesseract-best", ...]   # per page, escalations arrow-joined
heimdall-confidence: 0.83
---
```
- Output naming: source basename → note name (`invoice.pdf` → `invoice.md`); destination `outputFolder` default `Conversions/`, or sibling placement when `placeAsSibling`.
- Conflict policy "append": existing `invoice.md` → `invoice 1.md`, then `invoice 2.md`, … (numeric suffix, not `(1)` style). "overwrite" replaces.
- M4 image harvest: XObjects saved to attachment folder hash-named (`assets/<sha1>.png` relative to note), referenced by `![[...]]` embeds, interleaved with text by position-sorting pdfjs item coordinates vs image placements — Heimdall's original IP, fully in-process.

## 7. Dispatcher (per page — scanned PDFs mix classes)

### 7.1 Classification (pure functions on grayscale raster, fixture-decidable)
- `inkDensity`: fraction of pixels < 128 after grayscale.
- `columnEstimate`: vertical projection profile → count of separated text bands.
- `wordEstimate`: from the probe pass when available (tesseract-fast returns word count); pre-engine estimate ≈ dark-pixel area / 36 px² per word (rough, tunable).
Classes: text-layer verified → `born-digital`; columns ≥ 3 or ink ≥ 0.22 → `dense`; ink ≤ 0.12 → `sparse`; else `ambiguous`. Handwriting never detected — invocation hint only ("this is handwritten"), user knowledge beats heuristics.

### 7.2 Route (fitness table as law)
| class | route |
|---|---|
| born-digital | pdfjs, no model, full stop |
| dense | ocr-server if healthy, else tesseract-best after fast probe — **never vlm** |
| ambiguous | tesseract-fast first, then §7.4 |
| sparse / handwritten | vlm if healthy (M5-gated), else tesseract |

### 7.3 VLM fitness gate (absolute)
A page may reach a VLM only if: wordEstimate ≤ 400 **and** estimated image tokens ≤ per-model budget, `imageTokens = ceil(w/28) * ceil(h/28)` at the send-size raster (divisor tunable per host). Pages over the gate never route to VLM regardless of health.

### 7.4 Confidence escalation
Probe with tesseract-fast; if `medianConf < confidenceThreshold` → re-run the page one rung up (`fast → best`, `best → ocr-server` if healthy). Recorded in `escalations`. This is the cheapest big quality win — it ships in M2.

### 7.5 VLM sanity check (M5)
Expected chars ≈ wordEstimate × 6. Reply chars < 0.4 × expected → caught lie (summarized instead of transcribed) → re-route to tesseract-best, log the catch.

### 7.6 Log
Every page: page#, class, route, engines tried (with escalations), medianConf, words, elapsed. Stored per job (§8), surfaced by "Show conversion log". The log *is* the dispatcher's accountability.

## 8. Queue & persistence (day one, ruled)

- **State file:** one JSON per job under the plugin's own directory — `.obsidian/plugins/heimdall/queue.json` (array of `Job`). **Location ruled 2026-12-11 (adr-01 item 2):** plugin dir — not `data.json`, not a vault note (vault notes would enter Muninn's index and pollute it).
- **Checkpoint law:** a `PageResult` is appended to `pagesDone` the moment the page completes; a crash mid-run loses exactly the in-flight page. Resume reads state, skips `pagesDone`, continues.
- **Resume:** "Resume pending conversions" re-queues `pending`/`failed`/`cancelled` jobs; failed items persist visibly with reason (design §7). **Dated conform 2026-12-12 (hd-f02 pin):** a persisted `"running"` job is *interrupted* — the plugin is single-process, so no job can be running while the plugin isn't; the resume set is every non-`done` job.
- **Cancel:** user-cancellable; state written before cancel completes so partial work survives.
- **Assembly on completion:** note written only when all pages done; partial jobs never write partial notes (provenance would lie).
- **Prune:** done jobs' state removed after the note is written; errors kept until resolved or dismissed.

## 9. Interaction wiring

- Palette (discovery layer): "Convert PDF to note", "Convert image to note", "Convert folder…", "Resume pending conversions", "Show conversion log", "Strip confidence marks from note".
- File-explorer menu (everyday driver): file → "Convert to vault note" (multi-select queues all); folder → "Convert all PDFs in this folder" (recursion gated by `folderRecursion`, default off).
- Editor menu: embedded image → "Convert image to text (append to this note)" — inline append, no new note (likely highest-frequency use).
- Paste/drop: offered actions only, never automatic (`pasteDropOcr` default false).
- Ribbon icon + queue view (running / pending / failed, clickable through to the log); transient Notices for quick jobs.
- Settings pane renders §3 schema with pack status (§4.2 validation) visible.

## 10. Vendored assets

- `langs/eng-fast.traineddata` (tessdata_fast, ~4 MB) + `langs/eng-best.traineddata` (tessdata_best, ~12 MB) vendored at first fixture that needs them — the recommended English-light install (~16 MB packs, ~30–50 MB total).
- wasm core (~2–4 MB) vendored, pinned to the tesseract.js version in the bundle; pack/core compatibility pair recorded in settings and validated at load (§4.2).
- Only `tessdata_fast` and `tessdata_best` variants ever vendored; combined/legacy is dead weight for tesseract.js (design §3.2 — never vendor it). Additional language packs: **ruled 2026-12-11 (adr-01 item 4)** — the shipped pack set is `eng-fast` + `eng-best` only; missing languages read "not installed," never "broken."

## 11. Fixture chain plan (red-first; pins authored only when a leg is authorized)

- **Prefix ruled 2026-12-11 (adr-01 item 1):** Heimdall's chain is **`hd-fNN`** — one organ one prefix (`H-` stays Huginn's, `b-` stays Bragi's, `M-` stays Muninn's).
- Chain-of-record: when the first fixture lands, `package.json` gains `"fixtures": "tsx src/fixtures/hd-f01.ts && …"` — the chain string is the record, `&&` short-circuits at first RED; `npm run typecheck` stays separate (an earned red is a runtime verdict line + exit 1; a type-level error is not a red).
- Planned seams — **renumbered 2026-12-12 to landing order** (queue moved ahead of triage/naming at M0; re-anchoring law honored, nothing retired):

| planned | seam | milestone |
|---|---|---|
| hd-f01 | settings: defaults, per-field degrade, round-trip | M0 **LANDED** |
| hd-f02 | queue: checkpoint append, resume-skip, cancel-bounds, corrupt-state degrade | M0 **LANDED** |
| hd-f03 | triage: text-layer trust + gibberish verification; format sniff + HEIC named | M0 **LANDED** |
| hd-f04 | output naming, conflict policy, provenance frontmatter shape | M1 **LANDED** |
| hd-f05 | rasterize: `scaleFor` + DPI selection per engine class (pure) | M2 |
| hd-f06 | preprocess: deskew estimate + grayscale on synthetic pixel arrays; neural profile hands-off | M2 |
| hd-f07 | dispatch: classifier classes + fitness-table routing incl. VLM veto >400 words | M2 |
| hd-f08 | escalation: medianConf rung-up + escalation recording | M2 |
| hd-f09 | tesseract adapter: call-config resolution, lang paths, pack validation | M2 |
| hd-f10 | postprocess: dehyphen, ligature, `==` marking, strip | M2 |
| hd-f11 | VLM adapter: `buildChatRequest` shape + verbatim prompt + health probe split | M3 |
| hd-f12 | failover ladder: down-the-ladder on unreachable/deadline | M3 |
| hd-f13 | image harvest position-sort + embed interleaving | M4 |
| hd-f14 | VLM sanity check: length-vs-ink lie catch + re-route | M5 |
| hd-f15 | vendor integrity: measured content pins + wasm magic (detect + refresh) | M2+ **LANDED 2026-12-15** |

Note: pdfjs itself is not fixture-bound at extraction (needs real PDF bytes); the fixture seam for the text path is triage trust (`hd-f03`) + assembly (`hd-f04`). Real-OCR behavior is proven by the installed-plugin smoke, not by fixtures — same posture as Bragi's external tiers.

Status 2026-12-15 (measured): the chain in `package.json:11` carries `hd-f01–hd-f15`, 15×GREEN exit 0; the whole table above landed, plus `hd-f15` — vendor integrity (measured content pins + wasm magic, docket HD14, ruling: design doc dated update 2026-12-15). Chain re-anchored at its number; nothing retired.

## 12. Milestones → legs → acceptance

- **M0 — LANDED 2026-12-12** (Dan's proceed act 2026-12-11): settings (§3, `hd-f01`), queue state + persistence + checkpoint append (§8, `hd-f02` — the day-one ruled form), pdfjs integration (pinned `pdfjs-dist` 6.5.438, blob-URL worker; worker-text plugin proven by scratch bundle, 1.7 MB engine bundle, errors 0) + triage (§4.1/§6.1, `hd-f03`). Red-first: all three earned RED against the committed tree before their legs went green. **Machine line measured 2026-12-12:** `typecheck` exit 0; chain `hd-f01–hd-f03` 3 × GREEN exit 0. Plugin-load + queue-survival acceptance rides smoke HD-S1 (install smoke, owed to a test release).
- **M1 — Born-digital reads** *(first shippable)*: pdfjs path end-to-end, font-derived headings, provenance, destinations + conflict policy (hd-f04). **Acceptance:** real born-digital PDF → note with frontmatter, zero models touched.
- **M2 — The floor sees** *(corpus heart)*: rasterize, tesseract profiles, dual-role eng, dispatch v1 + escalation, postprocess + `==` marking + strip, conversion log, queue resume proven by killing jobs mid-run (hd-f05–hd-f10; queue mechanics already landed at M0). **Acceptance:** right-click scanned PDF → vetted note, highlighted suspicions, log complete, resume loses ≤1 page.
- **M3 — External candidates**: VLM/OCR-server adapter, health/failover, per-page engine logging (hd-f11, hd-f12). **Acceptance:** with a live local endpoint, dense pages route server-first; endpoint down falls to floor without job loss.
- **M4 — Mixed-PDF assembly**: XObject harvest, hash-named attachments, reading-order interleaving (hd-f13). **Acceptance:** mixed PDF → note with embeds in reading order, position-sort receipts in log.
- **M5 — VLM dispatch (gated, exploratory)**: sparse/handwriting routing, verbatim prompt enforcement, sanity check (hd-f14). **Acceptance:** dense pages provably never route to VLM; a caught lie re-routes and logs.
- Later polish shelf stays as designed (idle automation toggle, dewarp, OCR headings, script hints, paste offers) — no blueprint detail until ruled.

## 13. Gates — RULED 2026-12-11

All five gates ruled by Dan's act 2026-12-11; the ruling record is [`decisions/adr-01.md`](decisions/adr-01.md) (Accepted) — its verbatim text lives there only. Ruled state: G-1 prefix `hd-fNN`; G-2 queue state at `.obsidian/plugins/heimdall/queue.json`; G-3 OpenAI-protocol ships, server-native dialects unopened unless something arises (a later act may name a server fresh); G-4 shipped pack set = `eng-fast` + `eng-best` only; G-5 no v1 hotkeys beyond palette, `stripMarksHotkey` optional and unset by default. Implementation legs still await their own acts — the next act owed is "start M0".

## 14. Carried invariants (unchanged law, pointer-only here)

- **Local Capability Directive:** nothing requires cloud; vendored weights make first-run dark-network capable. A feature failing the test doesn't ship.
- **Scope discipline:** transcribe only; "summarize" is the Huginn-helmet test (design §10.7) — the mode enum is the mechanical lock: `transcribe` is the only mode.
- **Vault law:** fixtures/research touch only the smoke vault (`/home/danf/Documents/Test Vault`); Sync Vault untouched.
- **Measurement:** every receipt `git -C Heimdall …` at the named HEAD; nothing remembered.
- **Release line:** family two-tier (test release gated by machine line; promotion waits for merged smoke). Heimdall's `package.json` currently carries `0.1.0-test.1` as scaffold — a release act, not a build default.
