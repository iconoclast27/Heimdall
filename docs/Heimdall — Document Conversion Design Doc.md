# Heimdall — Document Conversion Design Doc

**Status:** Design consolidation — first coherent edition
**Siblings:** Muninn (AI vault indexing — beta-workable), Huginn (AI assistant — pre-alpha), Bragi (speech services — designed)
**Role:** Document conversion for Obsidian — PDF and image → text, local-first, standalone. The watcher with eyes: he reports what he sees, he never explains it.

---

## 1. Purpose & Mythology Audit

Heimdall sees a hundred leagues by day and night alike, never sleeps, watches the boundary (Bifröst), and reports what he observes. An OCR/document-conversion plugin is precisely this: the watcher at the boundary who converts what he sees into report. Image in, text out, delivered into the vault.

- **Heimdall reports; he does not interpret.** The *task* defines the organ, not the engine: a VLM performing verbatim transcription is still Heimdall at work; a request to summarize or explain is Huginn trespassing through the eyes.
- **The API takes a source and a mode, never a free-form prompt.** Modes: `transcribe` (verbatim text). Nothing else ships. If Huginn ever wants to reason about an image, it calls its own LLM.
- **Standalone by design.** No public API section, no sibling contracts. Heimdall talks to *you*, not to the other gods: output is a note in the vault plus a progress indicator. Family communication happens through the vault itself — converted notes are ordinary files, which is exactly what Muninn eats. No handshake required for the one family synergy that exists.

### The family taxonomy

| Plugin | Faculty | Territory |
|---|---|---|
| **Bragi** | tongue + ears | speech ↔ text |
| **Heimdall** | eyes | image/document → text |
| **Muninn** | memory | vault indexing |
| **Huginn** | thought | assistant, LLM logic |

One organ each, no name reused, no name wasted.

### Goals

- PDF (born-digital, scanned, mixed) and image → Markdown note, via command palette and context menus
- Two engine tiers: external candidates (any OpenAI-compatible local endpoint — Ollama, Strata, OCR/document servers) and an embedded floor (tesseract.js, vendored)
- A per-page dispatcher that routes by content class to the fittest engine — the intelligence lives in routing, not in any single model
- Resumable batch queue, per-page checkpointing, day one
- Fully local-capable: **nothing requires cloud; everything is able to be local**

### Non-Goals (v1)

- No interpretation, summarization, or Q&A over documents — Huginn's territory, permanently
- No public plugin API for siblings
- No HEIC decoding (declared unsupported; error message tells the user to convert) — honest limitation, not a fragile wasm rabbit hole
- No OCR-layout → Markdown inference hand-rolled (headings from OCR text are late polish; dense-columnar layout belongs to Docling-class server candidates)
- No clipboard autonomy: paste/drop OCR is offered, never automatic (toggle defaults off)
- No cloud requirement of any kind; cloud endpoints, where others permit them, are user-configured alternates, never sole implementations

---

## 2. Architectural Shape

Standalone plugin, no inter-plugin surface. Four layers with hard boundaries:

```
┌──────────────────────────────────────────────────┐
│ 4. Interaction — palette verbs, context menus,    │
│    queue view, conversion log                    │
├──────────────────────────────────────────────────┤
│ 3. Queue & orchestration — resumable per-document │
│    jobs, per-page checkpoints, failover          │
├──────────────────────────────────────────────────┤
│ 2. Dispatcher — triage, density classification,  │
│    engine routing, confidence escalation         │
├──────────────────────────────────────────────────┤
│ 1. Engines — pdfjs (deterministic), tesseract.js │
│    floor, external OCR/VLM candidates           │
└──────────────────────────────────────────────────┘
```

In-process and always local: triage, rasterization, preprocessing, dispatch decisions, assembly, provenance. Only OCR/VLM *inference* may cross a wire, and every configured endpoint is behind the user's own door.

**Repository shape:** mirrors Bragi's discipline — mythology at plugin-identity level only; modules are descriptively named (`pipeline/`, `dispatch/`, `engines/`, `queue/`, `assemble/`). The blob-URL worker bootstrap pattern is shared family lore (Bragi's engine worker, VAD worker, pdfjs's worker, tesseract's worker — same solution, fourth consumer).

### Source-material taxonomy

| Source | Path | Difficulty |
|---|---|---|
| Born-digital PDF | pdfjs text extraction — no model | Trivial |
| Scanned PDF | Rasterize pages → OCR ladder | Moderate |
| Image (screenshot, photo) | OCR ladder | Moderate |
| Mixed PDF (text + figures) | pdfjs text layer + image harvesting + in-process assembler | The interesting one |

The first row is the basement: deterministic, zero-model, covers a large fraction of real-world PDFs. **Devil:** some producers graft garbage invisible text layers onto scans — triage verifies sample text isn't gibberish before trusting the layer.

---

## 3. Engine Model: External Candidates, Tesseract Floor

```
Engine resolution (per page):
  content class → fittest engine among healthy candidates
       │ all candidates down / unconfigured
       ▼
  tesseract floor (vendored, always available, zero config)
```

### 3.1 External tier — ordered candidate list

OpenAI-protocol is the *local interop standard* for this family: one adapter shape unifies every local inference host on the desk (Ollama, Strata, Surya/Docling-class servers), differing only in base URL, model name, and optional auth. Others may point the same adapter at real clouds; Dan's configurations never do.

- OCR/document-conversion server candidates (`/v1/chat/completions` or server-native): Surya/Docling class — heavy, layout-aware, first-class when the box is idle
- VLM candidates (Ollama, Strata via `/v1/chat/completions` with base64 image content): specialist engines, dispatched by fitness (§4)
- Health probing, short TTL, mid-request failover down the ladder — same machinery as Bragi
- **Queue concurrency: serial or small-batch.** Local tenants share VRAM; courtesy is the resource, not rate limits.

### 3.2 Embedded tier — tesseract floor

- **tesseract.js**, vendored: wasm core pinned to local paths (`workerPath`/`corePath`/`langPath`), language packs vendored in `langs/` — no runtime fetches from anywhere
- **Language packs: build tiers matter.** Each language ships as `tessdata_fast` (slim, ~4 MB eng), `tessdata_best` (full-accuracy, ~12 MB eng — the recommended default), and combined/legacy (dead weight for this stack — its legacy half is unusable by tesseract.js; never vendor it)
- **Dual-role eng install:** vendor `eng` in *both* fast and best (~16 MB). Fast is the triage/first-pass probe powering confidence escalation (§4); best is the shipped-quality floor. Sizes are per-language; CJK scales to tens or 100+ MB — vendor only what your archive needs
- **Worked example — Minimal English install (the recommended default for an English-only scanned archive):** `eng-fast` + `eng-best`, ~16 MB total. Missing languages read as "not installed," never "broken"; a monolingual install never nags
- Dispatcher default: single-pack present = unambiguous dispatch; language may be overridden per invocation at queue time (user knowledge beats heuristics — "this document is in Italian" is the user's to say)

### 3.3 The Local Capability Directive (family invariant)

**Nothing must require cloud. Everything has to be able to be local.** Cloud endpoints may exist as alternates; they may never be the only way. A feature failing this test doesn't ship. Hence: no Google STT anywhere in the family (Bragi), no cloud-OCR APIs here — the tesseract floor is Heimdall's proof-of-work, the way embedded whisper/Kokoro is Bragi's. Vendored weights (models, packs, wasm cores) make even the *first run* dark-network capable; the someday-community "download packs" button is acquisition convenience, not a capability dependency.

---

## 4. Engine Fitness & the Dispatcher

Small VLMs blow their top on dense OCR — context, context, context:

- **Input side:** a full-resolution dense page becomes a huge image-token pile; downscaling to fit destroys the small text OCR needs most
- **Output side (sneakier):** output caps (hundreds to ~2K tokens) collide with 500–900-word pages; long decodes drift into summarizing — the same confident-hallucination failure Bragi's VAD doctrine guards against

Therefore **density routing is absolute:**

| Content class | Right engine |
|---|---|
| Dense printed text, tables, multi-column | OCR server if healthy, else tesseract — **never a small VLM** |
| Sparse scenes: forms, receipts, whiteboards, signage | VLM genuinely shines — few tokens, structure in the scene |
| Handwriting | VLM or OCR-server handwriting mode; tesseract waves the white flag; an invocation hint ("this is handwritten") beats detection |
| Born-digital PDF | pdfjs, no model, full stop |

Strata's strong vision models legitimately enrich the dense top row — locally, no privacy cost. Idle-window operation (§6) makes heavy local engines first-class tenants.

**Dispatcher procedure (per page — scanned PDFs mix types surprisingly often):**

1. Verified text layer? → pdfjs path, done
2. Cheap classification: ink density, projection profile, token-mass estimate
3. Route per the fitness table; ambiguous pages run tesseract-fast first
4. **Confidence escalation:** low median word confidence (< ~60, tunable) re-routes the page up the ladder automatically — the cheapest big quality win in the design
5. **VLM sanity check:** VLM responses get a cheap faithfulness measure (reply length vs. ink estimate — a one-paragraph reply from a dense page is a caught lie, re-route). Chat completions return no confidence scores; the log records language and route decisions instead
6. Log every choice per page. The conversion log *is* the dispatcher's accountability, and a user-facing feature ("Show conversion log")

**VLM prompt is contract enforcement, not creativity:** "Transcribe this page verbatim. Preserve reading order. Output text only. Do not summarize, comment, or skip content." Pages estimated > ~400 words should never have reached the VLM anyway.

---

## 5. Conversion Pipeline (stage by stage, devils named)

### 5.1 Triage (free, always first)

- PDF: text-layer probe via pdfjs; sample-verify extracted text against gibberish graft layers
- Image: EXIF orientation first (rotated-phone photos are the classic silent killer); format sniff; HEIC rejected with a clear message
- Ordering doctrine: **triage is free, dispatch is cheap, engines are expensive** — spend accordingly

### 5.2 Rasterization (the DPI devil)

- pdfjs defaults to 72 DPI — unusably blurry. Render at `scale = targetDPI/72`
- **300 DPI** for classical OCR (tesseract's gold standard); ~150 for neural engines; **VLMs pre-scaled to ~1–2K on the long edge** (naive full-res burns the token budget on pixels the model crushes anyway)
- Render **page-by-page, never document-at-once** — 100-page PDFs eat renderer memory otherwise

### 5.3 Preprocessing (per engine-class profile)

Classical preprocessing *hurts* neural engines — hard binarization destroys stroke information they'd have used. Profiles, not a shared stage:

- **tesseract profile:** grayscale → deskew (projection-profile variance, hand-rolled ~50 lines — tolerates ~2° badly) → light contrast normalization → maybe binarize; OSD handles 90° rotations
- **neural profile:** EXIF-fix, dewarp if badly curved, otherwise hands off
- v1 ships grayscale + deskew + EXIF only; exotic dewarp is later polish

### 5.4 Engine execution

- tesseract.js in its own worker (blob-URL pattern); PSM as a real setting — `AUTO` (3) default, `UNIFORM_BLOCK` (6) for clean single-column scans buys speed and accuracy
- External candidates: base64 payloads, timeouts, one retry, then failover down the ladder
- **Checkpoint per page:** result written to queue state as it completes (text, engine used, confidence). Resume skips completed pages; a crashed 60-page job loses *one page* of work, not the hour

### 5.5 Post-processing (OCR text → note text)

- Dehyphenation (fragment-ending hyphen + lowercase continuation joins), ligature/artifact cleanup (ﬁ → fi, control chars, double spaces)
- **Confidence marking:** low-confidence runs (median word conf < threshold, default ~60) wrapped in `==highlights==` — *visible suspicion beats silent garbage*
- Born-digital headings derived honestly from pdfjs font sizes; OCR paths stay flat paragraphs in v1

### 5.6 Assembly & provenance

- Harvested images saved as image files (attachment folder, hash-named), referenced by **embed links** in the note; interleaved with text in reading order via position-sorting (pdfjs item coords vs. image placements — mildly fiddly, fully in-process, Heimdall's own original IP)
- **Multipage bodies separated by `---`** page separators
- **Provenance frontmatter:** source path, date, page count, engines-used-per-page, overall confidence — receipts, not opinions. Heimdall keeps a ledger; he doesn't editorialize

### Confidence marking — user experience

- Reading view / Live Preview: flagged spans render as native yellow highlights, visible while skimming; source mode: plain `==text==`
- Cleanup degrades into ordinary editing: fix by retyping, accept by deleting the markers — an annotation that erases itself into the document
- Settings: toggle (on by default), threshold slider, and a **"Strip all confidence marks" command** for reviewed notes
- Known ambiguity: `==` is also the user's own highlight tool — provenance frontmatter mitigates; accepted as the best of the considered vehicles (HTML comments hide; CriticMarkup doesn't render; callouts are too heavy for three words)

---

## 6. Operating Posture

- **Batch, not interactive.** Latency is Bragi's obsession, not Heimdall's: cancellable background queue, progress indicator, multi-document legit ("convert a folder overnight")
- **Idle-window operation:** runs when other models are idle if not vacant — sole GPU tenant while working, so heavy local engines are first-class, not luxuries. v1 is *manual invocation during idle windows*; any idle-detection automation is a later explicit toggle (same deferral discipline as Bragi's continuous mode)
- **Queue persistence from day one** (ruled: retrofit was already judged brutal)
- Conflict policy on output: version-append (`invoice 1.md`), with a settings override

---

## 7. Interaction Surfaces

**Command palette = discovery layer.** Generic verbs: "Convert PDF to note," "Convert image to note," "Convert folder…," "Resume pending conversions," "Show conversion log," "Strip confidence marks from note." House verb is **Convert** — honest about transformation-without-interpretation.

**Context menus = the everyday driver:**

- **File menu (file explorer):** right-click a PDF/image → "Convert to vault note." Multi-select converts all — the batch queue meets files where they live
- **Folder menu:** "Convert all PDFs in this folder" — recursion depth is a setting (surprise recursive scans are unfriendly)
- **Editor context menu:** right-click an embedded image → "Convert image to text (append to this note)" — inline flow, no new note, likely the highest-frequency single use
- **Paste/drop:** offered, never automatic; clipboard autonomy defaults off

**Output destinations:** `Conversions/` folder default (source filename → `invoice.md`), settings option to place the note as a *sibling* of the source file (scanned PDF and its textual twin, adjacent — tidy for archives). Editor-flow output is inline.

**Progress:** transient Notices for quick jobs; ribbon icon + queue view (running / pending / failed, clickable through to the log) for anything longer. Failed items persist visibly with reason ("failed — Strata unreachable, resume?") rather than evaporating.

---

## 8. Dependencies

**Bundled (frozen into `main.js`):** `pdfjs-dist` (Apache-2.0; bundle your own and pin the version — *never* piggyback on Obsidian's internal instance, same logic as not depending on Huginn's privates), `tesseract.js` (Apache-2.0), standard Obsidian toolchain.

**Vendored assets:** tesseract wasm core (~2–4 MB, engine-variant-independent), language packs (per §3.2). All Apache-2.0, redistributable, legally boring supply chain.

**Host machine: nothing.** No native Node modules, no system tesseract, no ImageMagick, no pip/conda, no fonts, no `child_process`. Drop the folder in `.obsidian/plugins/`, done. Footprint for the worked English-light example: ~30–50 MB total install. No native ABI to break against Electron updates; same portability Bragi earned. The watcher travels lighter than the bard.

**Explicit non-dependencies:** HEIC decode (v1), exotic dewarp, cloud anything.

---

## 9. Roadmap

Ordered by the corpus ruling: **the real scanned records are mostly pure scans** — so single-image and pure-scan conversion are the center of gravity, with the mixed-PDF assembler arriving later.

**M0 — Skeleton**
Repo scaffold, queue with **persistence + per-page checkpointing from day one** (ruled), settings schema, pdfjs integration (own worker via blob-URL pattern), triage.

**M1 — Born-digital reads** *(first shippable)*
pdfjs text extraction → note, font-derived headings, provenance frontmatter, output destinations, conflict policy. Zero models, deterministic, useful immediately.

**M2 — The floor sees** *(the corpus milestone — mostly pure scans means this is the heart)*
Rasterization with per-engine DPI, tesseract profiles (grayscale/deskew/EXIF), eng fast+best vendored dual-role, dispatch v1 (density classification, confidence escalation), dehyphenation/cleanup, `==` confidence marking + strip command, conversion log. End-to-end: right-click scanned PDF → vetted note with highlighted suspicions. Queue resume proven by killing jobs mid-run.

**M3 — External candidates**
Adapter for OpenAI-compatible OCR/VLM endpoints (Ollama, Strata), health/failover, failover-down-the-ladder, per-page engine logging. Surya/Docling-class candidates join the dense row.

**M4 — Mixed-PDF assembly** *(the stated fanciness)*
Image XObject harvesting, hash-named attachment files, embed-link interleaving in reading order. The in-process assembler is original IP; no external service needed for the fanciness itself.

**M5 — VLM dispatch (gated, exploratory)** *(ruled: "might be needed" — encoded honestly as its own gated milestone, not a promise)*
Sparse-scene and handwriting routing to VLM candidates; verbatim-transcription prompt; length-vs-ink sanity check. Highest-variance component; deliberately last of the engine work. If the corpus never demands it, the dispatcher simply never routes there — the fitness table degrades gracefully to M2–M3 capability.

**Later polish shelf:** folder-recursive bulk with idle-window automation, dewarp, OCR-heading inference, script-detection language hints, paste/drop offers.

Sequencing note: unlike Bragi (TTS first, capture later), Heimdall's risk is front-loaded in M2 — the corpus *is* scans, so the floor arrives early and external candidates decorate it rather than carry it.

---

## 10. Risks & Open Questions

1. **Graft text layers** — garbage invisible text on scans fools lazy triage; sample verification is mandatory before trusting a layer
2. **DPI defaults** — 72 DPI rasterization is the silent killer of naive pdfjs OCR; scale must be explicit per engine class
3. **Preprocessing profile bleed** — classical cleanup applied to neural engines destroys information; profiles are per engine-class, not a shared stage
4. **Pack/core version mismatch** — mixing traineddata versions with the wasm core is a real failure mode; settings validate pack compatibility at load, disable stale packs visibly rather than crash mid-conversion
5. **VLM drift** — long decodes summarize; the verbatim prompt + faithfulness check + density routing are three locks on the same door, but M5 stays gated precisely because this is the highest-variance surface
6. **Queue vs. OS interruptions** — per-page checkpointing bounds any crash to one page; still, test resume under hard kill during M2
7. **Scope discipline** — Heimdall reports what he sees; he never explains it. The day the plugin sprouts "summarize this document" is the day Huginn is wearing Heimdall's helmet. The mythology is the contract.

---

## Dated design update 2026-12-11 — details graduated from the Blueprint (rulings: `decisions/adr-01.md`)

Per the two-document law (Blueprint §0): design details graduate from the blueprint into this doc as
dated law. Ruled 2026-12-11 by Dan's act; rulings ride `adr-01`, working form stays in the blueprint:

- **Fixture-chain prefix: `hd-fNN`** (from Blueprint §11). Heimdall's test chain numbers `hd-f01, hd-f02, …`;
  one organ one prefix; the chain of record enters `package.json` as the `&&`-joined `fixtures` script at
  the first fixture's landing.
- **Queue persistence location** (from Blueprint §8): job state rides `.obsidian/plugins/heimdall/queue.json`
  in the plugin's own directory — never a vault note (Muninn must not index machine bookkeeping), never
  plugin `data.json`.
- **External tier protocol** (from Blueprint §4.4): OpenAI-compatible standard endpoints ship; server-native
  dialects stay unopened unless something arises — deferred conditionally, not closed forever.
- **Shipped languages: English only** (from Blueprint §10): `eng-fast` + `eng-best` dual-role is the shipped
  install (~16 MB packs); no other packs vendored; missing languages read "not installed," never "broken."
- **No v1 hotkeys** (from Blueprint §9): the palette and context menus are the complete surface set;
  "Strip confidence marks from note" carries an optional user-bindable slot, default unset.

---

## Dated design update 2026-12-13 — vendor seam conform + life signs (inert `0.1.0-test.1` smoke, docket HD12/HD13)

Two rules landed at test release `0.1.0-test.2` (commit `677312f`) after the inert smoke:

- **Install-time vendor completion (from Blueprint §4.2):** `installed` means the WHOLE vendored set
  — worker + core wasm/js pairs + both traineddata — enumerated, not `exists(worker.min.js)` alone.
  A partial vendor (the smoke left a worker with no `core/` or `langs/`) is incomplete and gets
  completed: only missing assets are fetched, present ones left alone. Folder territory (`core/`,
  `langs/`) is made before any write — the adapter refuses missing folders, and that throw was the
  smoke's root cause. Intactness stays presence-only: the corrupt/stale refresh path stays open (docket HD14).
- **Life-signs trace (HD13 owed):** `src/core/trace.ts` — one terse `[heimdall-trace]` line per beat at
  bounded call sites: load begin, settings normalized + queue count, vendor set complete / incomplete
  `n/11` / install done, vendor-fail reason (capped), convert source, pdfjs verdict (`pages`, text-layer),
  unload queue count. A sign, not a log: no per-page or per-byte output ("no flooding" — Dan's word).

## Dated design update 2026-12-15 — vendor integrity: detect + refresh (docket HD14)

- **Intactness is content, not presence alone.** A present asset is intact only when its content matches a
  pin: measured byte receipts (HEAD against the pinned CDN URLs 2026-12-15 — `tesseract.js@7.0.0`,
  `tesseract.js-core@7.0.0`, `tessdata_fast`/`tessdata_best` master) for all eleven assets, plus the
  wasm format header (`00 61 73 6d 01 00 00 00`) on the four `.wasm` — verified locally same day with
  `WebAssembly.validate`. Size mismatch, missing magic, or an asset outside the declared set reads suspect.
- **Detect → warn → refresh.** The vendor seam reads present assets; a suspect gets a user-facing Notice
  at detect, a bounded `vendor-suspect` trace beat, and is re-fetched and written back. Refresh is
  self-healing: legitimate upstream changes re-fetch cleanly. Pure seam anchored at fixture `hd-f15`
  (chain re-anchored: 15 entries); working form `engines/tesseract.ts` (`EXPECTED_SIZES`, `hasWasmMagic`,
  `isAssetIntact`, `installAssets`).
- **Receipt caution:** byte-level receipts from HTTP Range fetches can be compression slices — observed
  2026-12-15: brotli-sliced prefixes garbled JS text and zeroed the wasm magic. Never pin bytes off
  Range receipts; verify magic locally (the d.ts, `WebAssembly.validate`, files on disk). HEAD sizes on
  the same channel measured clean and stay the receipt.
- **Folder-guard repair (HD16) — status 2026-12-15:** the leg shape is RULED (adapter family), ruling:
  this document's dated design act 2026-12-15, "vendor folder guard: adapter family (docket HD16)".
  The item stays OPEN and nothing is authored; pointer only here.

---

## Dated design act 2026-12-15 — vendor folder guard: adapter family (docket HD16)

- **Dan's word, verbatim (2026-12-15):** "OK this time log my choice b, and make sure the item is
  clearly open." Logged as this act. **HD16 stays OPEN** — the shape is chosen, the packet is not, no
  pins authored.
- **Why this needed an act and not a docket label:** the docket row named two shapes without their
  surfaces beside them, which is not a ruleable question. The measured surfaces are here, once.
- **The fork, measured against the shipped type file** (`node_modules/obsidian/obsidian.d.ts`, the d.ts
  beside the pinned `obsidian: "latest"` in `package.json`):
  - `export class FileSystemAdapter implements DataAdapter` @4492 — `mkdir(normalizedPath)` @4509,
    `exists(normalizedPath, sensitive?)` @4600, `readBinary` @4535, `writeBinary(path, data, options?)`
    @4545. Adapter territory is where vendor territory lives (`.obsidian/plugins/heimdall/…`; the repo
    already writes it: `main.ts:327` mkdirs `${configDir}/plugins/heimdall`).
  - `createFolder(path): Promise<TFolder>` @10337 under the Vault family — d.ts wording "Create a new
    folder inside the vault", `@param path Vault absolute path`, `@throws Error if folder already exists`.
  - `directoryExists`: **zero hits in the shipped d.ts** (grep) — the name is off-type by construction.
  - **(a) Vault family:** the failing expression `tesseract.ts:176` (`app.vault.directoryExists(dir)` →
    `app.vault.createFolder(dir)`) compiles only through the laundered `as unknown as`; the vault-territory
    risk for `.obsidian/` paths stays unmeasured, so the shape trades typing for an unmeasured refusal.
  - **(b) adapter family:** `try { await adapter.mkdir(dir); } catch { /* exists */ }` — both verbs declared,
    one level per call, no cast anywhere, `tsc --noEmit` attests the real surface; and it is the repo's own
    idiom, measured four times at `main.ts:177`/`192`/`251`/`327`.
- **Ruled: (b).** Owed to the packet when it is authorized: the guard at `engines/tesseract.ts:176`
  (HD15's failing-site pin `tesseract.ts:126` has drifted — re-anchor at HEAD), the laundered casts
  stripped at `main.ts:36` and `tesseract.ts:82`/`102` to the real adapter surface, that surface mirrored
  in the fixtures so a fake cannot drift from the real one again, and folder territory made in the order
  the writes need (plugin dir → `core/`, `langs/`). Fixture chain moves only if the mirrored seam moves —
  then re-anchor at its number, never retire in place.
- **Open boundary:** nothing authored in source; no act is presupposed here. The item's own teeth:
  - **Obligation:** the guard at `engines/tesseract.ts:176` speaks adapter `mkdir` in the repo's own idiom
    (`main.ts:177`/`192`/`251`/`327`); the laundered casts at `main.ts:36` and `tesseract.ts:82`/`102`
    go to the real adapter surface; the fixtures mirror that surface so a fake cannot drift from it again.
  - **Observable contract owed at the surface** (fresh install, smoke vault only): the vendor seam reaches
    `install done`, the completion guard reports `11/11 present` with `core/` and `langs/` made before any
    write, the carrier carries zero `directoryExists` TypeErrors, and the convert legs become reachable.
    Absent assets on a fresh install stop reading as the normal state and read as a verdict row.
  - **Gate standing in front:** packet → machine line (`typecheck` exit 0 + chain GREEN with the mirrored
    fixture) → release act awaits Dan's word → smoke consumes that tag and returns PASS/FAIL rows. The
    dependency graph itself lives in Restart Ledger §31, stated once there — pointer only here.
- **Retired wording (2026-12-15):** "smoke rerun consumes the next test release shipping the repair" is
  retired as a pairing artifact, not law. It predicts an act nobody authorized and implies causation the
  release line does not have: the smoke's input is the tag, so an unrepaired tree earns the same stall —
  observed across `0.1.0-test.2` → `0.1.0-test.3`, same throw, zero movement. Dockets name the obligation,
  the contract, and the gate; they never book a future act. Docket HD14/HD15 grew dated addenda pointing here.
- The same verb family is the shape Bragi's `ensureModels` folder beat needs (`Bragi/src` greps zero for
  `mkdir`/`createFolder`) — pointer only: Bragi grows its own leg, in its own ruling home.

---

## Appendix A: Existing Stack Alignment

Local inference hosts already on the desk — Ollama, Strata (local, non-Ollama), Kokoro/whisper servers (Bragi's) — all unified by the OpenAI protocol as the *local interop standard*. Corpus alignment: scanned English records, mostly pure scans — eng fast+best dual-role is the load-bearing floor, the English-light install (~16 MB packs) is the recommended default, and CJK-sized packs exist only for whoever brings that appetite.

## Appendix B: Lineage

This doc consolidates the post-Bragi design discussions: role split (Bragi = speech, Heimdall = eyes, naming settled before either doc), standalone scope (no sibling API), engine fitness and density routing (the context-physics ruling), idle-window operation, local-capability doctrine with protocol-neutral alternates, the seven-stage pipeline with named devils, interaction surfaces, confidence-marking UX (highlight, ruled), harvested-image embeds (ruled), page separators (ruled), queue persistence from day one (ruled), corpus-driven milestone order (ruled: mostly pure scans), and VLM dispatch as a gated exploratory milestone (ruled: might be needed). supersedes nothing — first edition.

---

## Dated design act 2026-12-15 — context-menu-only PDF conversion (docket HD18)

- **Dan's word, verbatim (2026-12-15):** "Let's go with B only for now." Logged as this act.
  **HD18 stays OPEN** — the choice is logged, the packet is not.
- **Measured surface:** `activeFilePath()` (`src/main.ts:132–138`) returns a path only for a
  `MarkdownView` leaf — a PDF open leaf reads `null`, so the palette command
  `convert-pdf-to-note` (`src/main.ts:83–97`) reports "No PDF open — open a PDF to convert."
  even with a PDF live. The PDF conversion path lives in the `file-menu` / `files-menu` events
  (`src/main.ts:98–128`): the PDF file-menu item "Convert to vault note", the folder menu
  "Convert all PDFs in this folder", and the multi-select files-menu "Convert N PDFs to notes".
- **Why an act:** the fork was ruleable only once the surfaces were beside it. Option a
  (active-leaf PDF recognition in `convert-pdf-to-note`) is deferred — not authorized, no pins,
  no fixture re-anchor, no release act. The item's own teeth:
  - **Obligation:** the context-menu shape carries the PDF target; no active-leaf PDF recognition.
  - **Observable contract owed at the surface (fresh install, smoke vault only):** open a PDF,
    right-click it → "Convert to vault note" → note in `Conversions/` with `pdfjs` text layer;
    a folder menu on a PDFs folder → "Convert all PDFs in this folder" → one note per PDF.
  - **Gate standing in front:** packet → machine line → release act awaits Dan's word → smoke
    consumes that tag and returns PASS/FAIL rows. The dependency graph lives in Restart Ledger §31.
- **Retired wording (2026-12-15):** the closing "smoke rerun consumes the next test release"
  pattern stays retired — docket HD18 carries the obligation, the contract, and the gate, not a
  future act.
